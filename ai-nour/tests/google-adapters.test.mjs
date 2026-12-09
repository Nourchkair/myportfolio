import test from 'node:test';
import assert from 'node:assert/strict';
import { createGoogleAuth } from '../src/integrations/google/auth.js';
import { createSheetsAdapter } from '../src/integrations/google/sheets.js';
import { createCalendarAdapter } from '../src/integrations/google/calendar.js';
import { createGmailAdapter } from '../src/integrations/google/gmail.js';
import { createDriveAdapter } from '../src/integrations/google/drive.js';
import { createGoogleServices } from '../src/integrations/google/index.js';

test('Google auth refreshes once and adds the bearer token', async () => {
  let tokenCalls = 0;
  const fetchImpl = async (url, options) => {
    if (url.includes('oauth2')) {
      tokenCalls++;
      return new Response(JSON.stringify({ access_token: `token-${tokenCalls}`, expires_in: 3600, scope: 'scope-a scope-b' }), { status: 200 });
    }
    assert.equal(options.headers.Authorization, 'Bearer token-1');
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const auth = createGoogleAuth({ clientId: 'c', clientSecret: 's', refreshToken: 'r', fetchImpl });
  const first = await auth.json('https://example.test/a');
  const second = await auth.json('https://example.test/b');
  assert.deepEqual(first, { ok: true });
  assert.deepEqual(second, { ok: true });
  assert.equal(tokenCalls, 1);
  const info = await auth.tokenInfo();
  assert.deepEqual(info.scopes, ['scope-a', 'scope-b']);
});

test('Google auth retries once after a 401', async () => {
  let tokenCalls = 0;
  let apiCalls = 0;
  const fetchImpl = async (url, options) => {
    if (url.includes('oauth2')) {
      tokenCalls++;
      return new Response(JSON.stringify({ access_token: `token-${tokenCalls}`, expires_in: 3600, scope: 'scope' }), { status: 200 });
    }
    apiCalls++;
    if (apiCalls === 1) return new Response('{}', { status: 401 });
    assert.equal(options.headers.Authorization, 'Bearer token-2');
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const auth = createGoogleAuth({ clientId: 'c', clientSecret: 's', refreshToken: 'r', fetchImpl });
  const result = await auth.json('https://example.test/a');
  assert.deepEqual(result, { ok: true });
  assert.equal(tokenCalls, 2);
  assert.equal(apiCalls, 2);
});

test('Google token refresh is single-flight and refreshes before cached expiry', async () => {
  let now = 0;
  let tokenCalls = 0;
  const auth = createGoogleAuth({
    clientId: 'c', clientSecret: 's', refreshToken: 'synthetic-only', clock: () => now,
    fetchImpl: async (url) => {
      if (url.includes('oauth2')) { tokenCalls += 1; return Response.json({ access_token: `access-${tokenCalls}`, expires_in: 120, scope: 'scope-a' }); }
      return Response.json({ ok: true });
    }
  });
  await Promise.all([auth.json('https://example.invalid/a'), auth.json('https://example.invalid/b')]);
  assert.equal(tokenCalls, 1);
  now = 61_000;
  await auth.json('https://example.invalid/c');
  assert.equal(tokenCalls, 2);
});

test('revoked/expired OAuth refresh fails closed without returning token endpoint details', async () => {
  const auth = createGoogleAuth({ clientId: 'c', clientSecret: 's', refreshToken: 'synthetic-only', fetchImpl: async () => Response.json({ error: 'invalid_grant', error_description: 'private token metadata' }, { status: 400 }) });
  await assert.rejects(auth.refresh(), (error) => error.code === 'GOOGLE_AUTH_REQUIRED' && error.status === 503 && !error.message.includes('private token metadata') && !JSON.stringify(error.details).includes('private token metadata'));
});

test('Sheets adapter reads metadata and appends a synthetic row', async () => {
  const calls = [];
  const auth = {
    json: async (url, options = {}) => {
      calls.push({ url, options });
      if (url.includes('fields=properties.title')) return { properties: { title: 'AI Nour CRM' }, sheets: [{ properties: { title: 'Contacts', sheetId: 0 } }] };
      return { values: [['A'], ['B']] };
    }
  };
  const sheets = createSheetsAdapter({ auth, spreadsheetId: 'sheet-id' });
  const meta = await sheets.meta();
  assert.equal(meta.title, 'AI Nour CRM');
  assert.equal(meta.tabs[0].title, 'Contacts');
  await sheets.append('Contacts', ['P1', 'New']);
  const append = calls.find((call) => call.url.includes(':append'));
  assert.equal(append.options.method, 'POST');
  assert.deepEqual(JSON.parse(append.options.body).values[0], ['P1', 'New']);
});

test('Calendar adapter creates a no-attendee Meet event with no updates and cancels it', async () => {
  const calls = [];
  const auth = {
    json: async (url, options = {}) => {
      calls.push({ url, options });
      if (url.includes('/events?')) return { id: 'evt-1', hangoutLink: 'https://meet.google.com/abc', start: {}, end: {} };
      return { summary: 'AI Nour - Appointments', timeZone: 'America/Toronto' };
    },
    request: async () => ({ status: 204 })
  };
  const calendar = createCalendarAdapter({ auth, calendarId: 'cal-id' });
  const event = await calendar.createEvent({
    summary: 'test', description: 'synthetic', start: '2026-12-01T15:00:00Z', end: '2026-12-01T15:15:00Z'
  });
  const createCall = calls.find((call) => call.url.includes('/events?'));
  const body = JSON.parse(createCall.options.body);
  assert.equal(body.attendees, undefined);
  assert.equal(body.conferenceData.createRequest.conferenceSolutionKey.type, 'hangoutsMeet');
  assert.equal(event.meetLink, 'https://meet.google.com/abc');
  assert.match(createCall.url, /sendUpdates=none/);
  assert.equal(await calendar.cancel('evt-1'), true);
});

test('Calendar FreeBusy checks every configured calendar and keeps the write target separate', async () => {
  let request;
  const calendar = createCalendarAdapter({
    auth: { json: async (url, options) => {
      request = { url, options };
      return { calendars: {
        'personal-calendar': { busy: [{ start: '2027-01-01T10:00:00Z', end: '2027-01-01T11:00:00Z' }] },
        'work-calendar': { busy: [{ start: '2027-01-01T12:00:00Z', end: '2027-01-01T13:00:00Z', summary: 'private' }] }
      } };
    } },
    calendarId: 'booking-calendar',
    calendarAvailabilityIds: ['personal-calendar', 'work-calendar']
  });
  const blocks = await calendar.freeBusy('2027-01-01T00:00:00Z', '2027-01-02T00:00:00Z');
  assert.equal(request.url, 'https://www.googleapis.com/calendar/v3/freeBusy');
  assert.deepEqual(JSON.parse(request.options.body).items, [{ id: 'personal-calendar' }, { id: 'work-calendar' }]);
  assert.deepEqual(blocks, [
    { start: '2027-01-01T10:00:00Z', end: '2027-01-01T11:00:00Z' },
    { start: '2027-01-01T12:00:00Z', end: '2027-01-01T13:00:00Z' }
  ]);
  assert.equal(JSON.stringify(blocks).includes('private'), false);
});

test('Calendar FreeBusy fails closed if any configured calendar is missing from the response', async () => {
  const calendar = createCalendarAdapter({
    auth: { json: async () => ({ calendars: { 'personal-calendar': { busy: [] } } }) },
    calendarId: 'booking-calendar',
    calendarAvailabilityIds: ['personal-calendar', 'work-calendar']
  });
  await assert.rejects(calendar.freeBusy('2027-01-01T00:00:00Z', '2027-01-02T00:00:00Z'), /incomplete/);
});

test('Calendar uses deterministic event/conference identifiers and projects no private event fields', async () => {
  const calls = [];
  const auth = { json: async (url, options = {}) => {
    calls.push({ url, options });
    if (options.method === 'PATCH') return { id: 'event-id', status: 'confirmed', start: { dateTime: '2027-03-15T13:00:00Z' }, end: { dateTime: '2027-03-15T13:20:00Z' }, hangoutLink: 'https://meet.google.com/test-link', summary: 'private title', attendees: [{ email: 'private@example.invalid' }] };
    if (url.includes('events/event-id?fields')) return { id: 'event-id', status: 'confirmed', start: { dateTime: '2027-03-15T13:00:00Z' }, end: { dateTime: '2027-03-15T13:20:00Z' }, hangoutLink: 'https://meet.google.com/test-link', summary: 'private title', attendees: [{ email: 'private@example.invalid' }] };
    return { id: 'event-id', status: 'confirmed', start: {}, end: {}, conferenceData: { createRequest: { status: { statusCode: 'pending' } } } };
  } };
  const calendar = createCalendarAdapter({ auth, calendarId: 'calendar-id' });
  const event = await calendar.createEvent({ id: 'a'.repeat(32), summary: 'Nupa appointment', start: '2027-03-15T13:00:00Z', end: '2027-03-15T13:20:00Z', timeZone: 'America/Toronto' });
  const insert = calls.find((call) => call.options.method === 'POST');
  assert.equal(JSON.parse(insert.options.body).id, 'a'.repeat(32));
  assert.equal(JSON.parse(insert.options.body).conferenceData.createRequest.requestId, 'a'.repeat(32));
  assert.equal(insert.options.body.includes('attendees'), false);
  assert.equal(event.conferenceStatus, 'pending');
  const meet = await calendar.requestMeet('event-id', 'stable-request-id');
  assert.equal(meet.meetLink, 'https://meet.google.com/test-link');
  assert.equal(JSON.parse(calls.at(-1).options.body).conferenceData.createRequest.requestId, 'stable-request-id');
  const found = await calendar.findEvent('event-id');
  assert.equal(found.found, true);
  assert.equal(JSON.stringify(found).includes('private title'), false);
  assert.equal(JSON.stringify(found).includes('private@example.invalid'), false);
});

test('Calendar lookup distinguishes a definitive not-found response', async () => {
  const calendar = createCalendarAdapter({ calendarId: 'calendar-id', auth: { json: async () => { throw Object.assign(new Error('not found'), { status: 404, details: { providerStatus: 404, error: 'NOT_FOUND' } }); } } });
  assert.deepEqual(await calendar.findEvent('missing-event'), { found: false, event: null });
});

test('Google API errors preserve only provider status metadata needed for safe not-found handling', async () => {
  const auth = createGoogleAuth({ clientId: 'c', clientSecret: 's', refreshToken: 'synthetic-only', fetchImpl: async (url) => url.includes('oauth2')
    ? Response.json({ access_token: 'synthetic-access', expires_in: 3600, scope: 'scope-a' })
    : Response.json({ error: { status: 'NOT_FOUND', message: 'private resource detail' } }, { status: 404 }) });
  await assert.rejects(auth.json('https://example.invalid/private'), (error) => error.status === 404
    && error.details.providerStatus === 404 && error.details.error === 'NOT_FOUND'
    && !JSON.stringify(error.details).includes('private resource detail'));
});

test('Calendar attendee invitations require explicit opt-in and request provider updates only then', async () => {
  const calls = [];
  const auth = {
    json: async (url, options = {}) => {
      calls.push({ url, options });
      if (url.includes('/events?')) return { id: 'evt-2', hangoutLink: 'https://meet.google.com/def', start: {}, end: {} };
      return {};
    },
    request: async (url, options = {}) => {
      calls.push({ url, options });
      assert.match(url, /sendUpdates=all/);
      return { status: 204 };
    }
  };
  const calendar = createCalendarAdapter({ auth, calendarId: 'cal-id' });
  await assert.rejects(calendar.createEvent({
    summary: 'test', start: '2026-12-01T15:00:00Z', end: '2026-12-01T15:15:00Z', attendees: ['synthetic.visitor@example.invalid']
  }), /invitations are disabled/);
  await assert.rejects(calendar.reschedule('evt-2', '2026-12-01T16:00:00Z', '2026-12-01T16:15:00Z', 'America/Toronto', { sendUpdates: 'all' }), /invitations are disabled/);
  const invitedCalendar = createCalendarAdapter({ auth, calendarId: 'cal-id', allowInvites: true });
  await invitedCalendar.createEvent({
    summary: 'test',
    description: 'synthetic',
    start: '2026-12-01T15:00:00Z',
    end: '2026-12-01T15:15:00Z',
    attendees: ['synthetic.visitor@example.invalid', '']
  });
  const createCall = calls.find((call) => call.url.includes('/events?'));
  const body = JSON.parse(createCall.options.body);
  assert.deepEqual(body.attendees, [{ email: 'synthetic.visitor@example.invalid' }]);
  assert.match(createCall.url, /sendUpdates=all/);
  await invitedCalendar.reschedule('evt-2', '2026-12-01T16:00:00Z', '2026-12-01T16:15:00Z', 'America/Toronto', { sendUpdates: 'all' });
  assert.match(calls.at(-1).url, /sendUpdates=all/);
  await assert.rejects(calendar.cancel('evt-2', { sendUpdates: 'all' }), /invitations are disabled/);
  assert.equal(await invitedCalendar.cancel('evt-2', { sendUpdates: 'all' }), true);
});

test('Gmail adapter is disabled and makes no API requests', async () => {
  let requests = 0;
  const gmail = createGmailAdapter({ auth: { json: async () => { requests += 1; }, request: async () => { requests += 1; } } });
  await assert.rejects(gmail.createDraft({ to: 'synthetic@example.invalid', subject: 'test', text: 'hello' }), (error) => error.code === 'GMAIL_DISABLED');
  await assert.rejects(gmail.listDrafts(), (error) => error.code === 'GMAIL_DISABLED');
  assert.equal(requests, 0);
});

test('Drive backup encryption round-trips without network access', async () => {
  const key = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
  const drive = createDriveAdapter({ auth: {}, backupKey: key });
  const plain = new TextEncoder().encode('synthetic backup');
  const encrypted = await drive.encryptBackup(plain);
  const decrypted = await drive.decryptBackup(encrypted);
  assert.equal(new TextDecoder().decode(decrypted), 'synthetic backup');
  assert.notDeepEqual(encrypted, plain);
});

test('Google services report not configured cleanly', async () => {
  const services = createGoogleServices({ google: { configured: false } });
  assert.equal(services.configured, false);
  const status = await services.status();
  assert.equal(status.configured, false);
  assert.equal((await services.statusSnapshot()).checked, false);
  await assert.rejects(() => services.syntheticTest(), /not configured/);
});

test('Google status snapshots never refresh OAuth or call provider services', async () => {
  let requests = 0;
  const services = createGoogleServices({
    google: {
      configured: true, clientId: 'synthetic-client', clientSecret: 'synthetic-secret',
      refreshToken: 'synthetic-refresh', spreadsheetId: 'synthetic-sheet',
      calendarId: 'primary', calendarAvailabilityIds: ['primary'], calendarScopes: [],
      oauthMode: 'external-testing', calendarInvitesEnabled: false
    }
  }, async () => { requests += 1; throw new Error('network must not be used'); });
  assert.deepEqual(await services.statusSnapshot(), {
    configured: true, checked: false, oauthMode: 'external-testing'
  });
  assert.equal(requests, 0);
});

test('synthetic production smoke test round-trips a temporary Sheet and Calendar Meet event without guests', async () => {
  const scopes = [
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/calendar.events.freebusy',
    'https://www.googleapis.com/auth/drive.file'
  ];
  const calls = [];
  let event = null;
  const fetchImpl = async (url, options = {}) => {
    const parsed = new URL(url);
    const method = options.method || 'GET';
    calls.push({ host: parsed.hostname, path: parsed.pathname, method });
    if (parsed.hostname === 'oauth2.googleapis.com') {
      return Response.json({ access_token: 'synthetic-access', expires_in: 3600, scope: scopes.join(' ') });
    }
    if (parsed.hostname === 'sheets.googleapis.com') {
      if (parsed.pathname.endsWith(':batchUpdate')) {
        const requests = JSON.parse(options.body).requests;
        const addSheet = requests.find((request) => request.addSheet);
        return Response.json({ replies: addSheet ? [{ addSheet: { properties: { sheetId: 123 } } }] : [{}] });
      }
      if (parsed.pathname.includes('/values/')) {
        if (method === 'GET') {
          return Response.json({ values: [['record_id', 'status', 'summary'], ['P1-SYNTHETIC-1', 'New', 'Synthetic Phase 1 test']] });
        }
        return Response.json({ updatedRows: 1 });
      }
    }
    if (parsed.hostname === 'www.googleapis.com' && parsed.pathname.endsWith('/freeBusy')) {
      return Response.json({ calendars: { 'synthetic-calendar': { busy: [] } } });
    }
    if (parsed.hostname === 'www.googleapis.com' && parsed.pathname.endsWith('/events') && method === 'POST') {
      const body = JSON.parse(options.body);
      assert.equal(body.attendees, undefined);
      assert.equal(body.conferenceData.createRequest.conferenceSolutionKey.type, 'hangoutsMeet');
      event = {
        id: 'synthetic-calendar-event',
        status: 'confirmed',
        start: body.start,
        end: body.end,
        hangoutLink: 'https://meet.google.com/abc-defg-hij',
        conferenceData: { createRequest: { status: { statusCode: 'success' } } }
      };
      return Response.json(event);
    }
    if (parsed.hostname === 'www.googleapis.com' && parsed.pathname.endsWith('/events/synthetic-calendar-event')) {
      if (method === 'GET') return Response.json(event);
      if (method === 'PATCH') {
        const body = JSON.parse(options.body);
        event = { ...event, start: body.start, end: body.end };
        return Response.json(event);
      }
      if (method === 'DELETE') {
        event = { ...event, status: 'cancelled' };
        return new Response(null, { status: 204 });
      }
    }
    throw new Error(`Unexpected synthetic test request: ${method} ${parsed.hostname}${parsed.pathname}`);
  };
  const services = createGoogleServices({
    google: {
      configured: true,
      clientId: 'synthetic-client',
      clientSecret: 'synthetic-secret',
      refreshToken: 'synthetic-refresh',
      spreadsheetId: 'synthetic-spreadsheet',
      calendarId: 'synthetic-calendar',
      calendarAvailabilityIds: ['synthetic-calendar'],
      calendarScopes: ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.events.freebusy']
    }
  }, fetchImpl);

  const result = await services.syntheticTest();
  assert.equal(result.sheets.ok, true);
  assert.equal(result.sheets.recordPresent, true);
  assert.equal(result.sheets.cleanedUp, true);
  assert.deepEqual(result.calendar, {
    ok: true,
    created: true,
    rescheduled: true,
    cancelled: true,
    attendees: false,
    meetLinkCreated: true
  });
  assert.equal(event.status, 'cancelled');
  assert.equal(calls.some((call) => call.host === 'sheets.googleapis.com' && call.method === 'POST'), true);
  assert.equal(calls.some((call) => call.host === 'www.googleapis.com' && call.method === 'PATCH'), true);
  assert.equal(calls.some((call) => call.host === 'www.googleapis.com' && call.method === 'DELETE'), true);
});

test('operational authorization verifies the minimal Calendar scopes and hides calendar event data', async () => {
  const required = ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.events.freebusy'];
  for (const scopes of [required, [required[0]]]) {
    const services = createGoogleServices({ google: {
      configured: true, clientId: 'synthetic-client', clientSecret: 'not-a-real-secret', refreshToken: 'synthetic-refresh',
      calendarId: 'synthetic-calendar', calendarScopes: required
    } }, async (url, options) => {
      if (url.includes('oauth2')) return Response.json({ access_token: 'synthetic-access-token', expires_in: 3600, scope: scopes.join(' ') });
      if (url.includes('freeBusy')) return Response.json({ calendars: { 'synthetic-calendar': { busy: [] } } });
      throw new Error(`unexpected Google endpoint ${new URL(url).hostname}`);
    });
    assert.equal(services.gmail, undefined);
    const status = await services.status({ force: true });
    assert.equal(status.calendarAuthorization.ok, scopes.length === required.length);
    assert.equal(status.calendar.ok, true);
    assert.equal(JSON.stringify(status).includes('synthetic-access-token'), false);
    assert.equal(JSON.stringify(status).includes('attendees'), false);
    assert.equal(await services.calendarAuthorized(), scopes.length === required.length);
  }
});
