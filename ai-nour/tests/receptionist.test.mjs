import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createDb } from '../src/db/index.js';
import { createCrmService } from '../src/services/crm.js';
import { createEmailService } from '../src/integrations/email/index.js';
import { createCalendarAdapter } from '../src/integrations/google/calendar.js';
import { CONSENT_VERSION } from '../src/privacy/consent.js';
import { createRouter } from '../src/http/router.js';
import { registerCrmRoutes } from '../src/routes/crm.js';
import { registerAdminRoutes } from '../src/routes/admin.js';
import { receptionistIntegrationHealth } from '../src/routes/admin.js';
import { sha256Hex } from '../src/auth/secure.js';
import { DEFAULT_POLICY, candidateStarts, validateSlot, localSlot, validatePolicy, validateNotificationPreferences } from '../src/services/receptionist-policy.js';
import { readFlags } from '../src/controls/flags.js';

const H = 3_600_000;
const start = Date.UTC(2026, 11, 9, 15); // Wednesday, 10 AM in Toronto.
const address = 'visitor@example.invalid';
const inquiry = { fullName: 'Synthetic Visitor', email: address, summary: 'Discuss a portfolio project', inquiryType: 'consulting', consent: { store: true, contact: true, transactional_email: true, followup: false } };
const period = (startUtc) => ({ startUtc, endUtc: startUtc + 20 * 60_000 });
const inputs = (action, details, sessionId = 'session-a', requestKey = crypto.randomUUID()) => ({ action, details, sessionId, requestKey });
const flags = {
  google_writes_enabled: true,
  receptionist_inquiries_enabled: true,
  receptionist_availability_enabled: true,
  receptionist_booking_enabled: true,
  receptionist_changes_enabled: true,
  receptionist_transactional_emails_enabled: true,
  receptionist_reminders_enabled: true,
  receptionist_owner_notifications_enabled: true,
  receptionist_activity_summaries_enabled: true
};

async function fixture(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const dir = new URL('../migrations/', import.meta.url);
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) sqlite.exec(readFileSync(new URL(name, dir), 'utf8'));
  const d1 = {
    prepare(statement) {
      const bind = (...values) => {
        const parameters = /\?\d+/.test(statement) ? [Object.fromEntries(values.map((value, i) => [String(i + 1), value]))] : values;
        return {
          run: () => ({ meta: { changes: Number(sqlite.prepare(statement).run(...parameters).changes) } }),
          first: () => sqlite.prepare(statement).get(...parameters),
          all: () => ({ results: sqlite.prepare(statement).all(...parameters) })
        };
      };
      return { ...bind(), bind };
    },
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try { const results = statements.map((s) => s.run()); sqlite.exec('COMMIT'); return results; }
      catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    }
  };
  const db = createDb(d1);
  for (const [key, value] of Object.entries(flags)) await db.setControl(key, String(value), Date.now());
  await db.setControl('receptionist_notifications', JSON.stringify({
    inquiryImmediate: true, bookingImmediate: true, reschedulingImmediate: true, cancellationImmediate: true,
    remindersEnabled: true, reminderLeadHours: [24, 1], activitySummaryEnabled: true,
    activitySummaryFrequency: 'daily', activitySummaryDay: 1, activitySummaryTime: '10:00', activitySummaryTimezone: 'America/Toronto'
  }), Date.now());
  let now = start - 48 * H;
  const clock = () => now;
  const calls = [];
  const events = new Map();
  const calendar = {
    freeBusy: async () => [],
    createEvent: async ({ id, start: from, end: to }) => { calls.push(['create', id]); const event = { id, status: 'confirmed', start: { dateTime: from }, end: { dateTime: to }, meetLink: 'https://meet.google.com/abc-defg-hij', conferenceStatus: 'success' }; events.set(id, event); return event; },
    getEvent: async (id) => events.get(id) || null,
    findEvent: async (id) => events.has(id) ? { found: true, event: events.get(id) } : { found: false, event: null },
    requestMeet: async (id) => { calls.push(['meet', id]); const event = events.get(id); event.meetLink = 'https://meet.google.com/abc-defg-hij'; event.conferenceStatus = 'success'; return event; },
    reschedule: async (id, from, to) => { calls.push(['reschedule', id]); const event = events.get(id); event.start = { dateTime: from }; event.end = { dateTime: to }; return event; },
    cancel: async (id) => { calls.push(['cancel', id]); events.get(id).status = 'cancelled'; return true; }
  };
  const config = { appEnv: 'development', crmWritesEnabled: true, publicAccess: true, adminEnabled: true, adminToken: 'local-test-admin-token', limits: { rateLimitWindowMs: 600_000 }, email: { provider: 'resend', maxAttempts: 3, sendEnabled: true, approvedVisitors: [address], internalTo: 'operator@example.invalid', resendApiKey: 'synthetic', resendFrom: 'no-reply@example.invalid' } };
  const google = { configured: true, calendar };
  const crm = createCrmService({ db, config, google, clock });
  for (const [id, ownerHash] of [['session-a', 'owner-a'], ['session-a2', 'owner-a'], ['session-b', 'owner-b']]) await db.createSession({ id, ownerHash, now, expiresAt: now + 100 * H, state: { consent: { age18: true, termsVersion: CONSENT_VERSION, privacyVersion: CONSENT_VERSION, acceptedAt: now } } });
  const preview = (body, owner = 'owner-a') => crm.prepare({ owner, body });
  const finish = (body, confirmationToken, owner = 'owner-a') => crm.execute({ owner, body: { ...body, confirmationToken }, flags });
  const act = async (body, owner) => finish(body, (await preview(body, owner)).confirmationToken, owner);
  const add = async (owner = 'owner-a', details = inquiry) => (await act(inputs('inquiry', details, owner === 'owner-a' ? 'session-a' : 'session-b'), owner)).inquiryId;
  const book = async () => (await act(inputs('booking', { inquiryId: await add(), ...period(start) }))).appointmentId;
  return { db, sqlite, calendar, events, google, calls, crm, config, clock, advance: (ms) => { now += ms; }, preview, finish, act, add, book };
}

test('confirmation is owner, session, action, key and detail bound; only one claim succeeds', async (t) => {
  const f = await fixture(t);
  const body = inputs('inquiry', inquiry);
  const token = (await f.preview(body)).confirmationToken;
  await assert.rejects(f.finish(body), { status: 403 });
  for (const changed of [{ sessionId: 'session-a2' }, { requestKey: 'different-key' }, { details: { ...inquiry, summary: 'Changed' } }, { action: 'booking', details: { inquiryId: 'missing-id', ...period(start) } }]) await assert.rejects(f.finish({ ...body, ...changed }, token), (e) => [403, 404].includes(e.status));
  await assert.rejects(f.finish({ ...body, sessionId: 'session-b' }, token, 'owner-b'), { status: 403 });
  const race = await Promise.allSettled([f.finish(body, token), f.finish(body, token)]);
  assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1);
  const created = race.find((r) => r.status === 'fulfilled').value;
  assert.deepEqual(await f.act(body), { ...created, duplicate: true });
  await assert.rejects(f.act({ ...body, details: { ...inquiry, summary: 'Different payload' } }), { status: 409 });
  await assert.rejects(f.act(inputs('inquiry', inquiry)), { status: 409 });
  await assert.rejects(f.crm.status({ owner: 'owner-b', body: { sessionId: 'session-b', requestKey: body.requestKey } }), { status: 404 });
  const late = await f.preview(body);
  f.advance(120_001);
  await assert.rejects(f.finish(body, late.confirmationToken), { status: 403 });
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM contacts').get().total, 1);
});

test('inquiry stores optional organization and locale while preserving separate consent scopes', async (t) => {
  const f = await fixture(t);
  const body = inputs('inquiry', { ...inquiry, organization: 'Synthetic Studio', locale: 'fr' });
  const prepared = await f.preview(body);
  assert.equal(prepared.details.organization, 'Synthetic Studio');
  assert.equal(prepared.details.locale, 'fr');
  assert.equal((await f.finish(body, prepared.confirmationToken)).status, 'done');
  const contact = f.sqlite.prepare('SELECT organization,locale FROM contacts').get();
  assert.equal(contact.organization, 'Synthetic Studio');
  assert.equal(contact.locale, 'fr');
  assert.equal(f.sqlite.prepare("SELECT COUNT(*) AS total FROM consents WHERE scope='followup' AND status='granted'").get().total, 0);
  await assert.rejects(f.preview(inputs('inquiry', { ...inquiry, consent: { ...inquiry.consent, contact: false } })), { status: 400 });
});

test('material edits replace an unclaimed confirmation and dismissal revokes it', async (t) => {
  const f = await fixture(t);
  const first = inputs('inquiry', inquiry, 'session-a', 'same-request-key');
  const old = await f.preview(first);
  const edited = { ...first, details: { ...inquiry, summary: 'Corrected project description' } };
  const replacement = await f.preview(edited);
  await assert.rejects(f.finish(first, old.confirmationToken), { status: 403 });
  assert.equal((await f.finish(edited, replacement.confirmationToken)).status, 'done');

  const appointmentId = await f.book();
  const cancel = inputs('cancel', { appointmentId, revision: 1 });
  const confirmation = await f.preview(cancel);
  assert.deepEqual(await f.crm.revoke({ owner: 'owner-a', body: { sessionId: cancel.sessionId, action: 'cancel', requestKey: cancel.requestKey, confirmationToken: confirmation.confirmationToken } }), { revoked: true });
  await assert.rejects(f.finish(cancel, confirmation.confirmationToken), { status: 403 });
});

test('different overlapping and buffered slots contend atomically across owners', async (t) => {
  const f = await fixture(t);
  const a = await f.add();
  const b = await f.add('owner-b');
  const result = await Promise.allSettled([f.act(inputs('booking', { inquiryId: a, ...period(start) })), f.act(inputs('booking', { inquiryId: b, ...period(start + 20 * 60_000) }, 'session-b'), 'owner-b')]);
  assert.equal(result.filter((r) => r.status === 'fulfilled' && r.value.status === 'done').length, 1);
  assert.deepEqual(f.calls.map(([name]) => name), ['create']);
  const owner = result[0].status === 'fulfilled' ? 'owner-b' : 'owner-a';
  const losingInquiry = owner === 'owner-b' ? b : a;
  const session = owner === 'owner-b' ? 'session-b' : 'session-a';
  await assert.rejects(f.act(inputs('booking', { inquiryId: losingInquiry, ...period(start + 20 * 60_000) }, session), owner), { status: 409 });
  await assert.rejects(f.preview(inputs('booking', { inquiryId: a, ...period(start) }, 'session-b'), 'owner-b'), { status: 404 });
});

test('expired pre-write holds release interval and cannot perform provider writes', async (t) => {
  const f = await fixture(t);
  const a = await f.add();
  const b = await f.add('owner-b');
  let unblock, entered;
  const enteredBusy = new Promise((resolve) => { entered = resolve; });
  f.calendar.freeBusy = () => { entered(); return new Promise((resolve) => { unblock = resolve; }); };
  const slow = f.act(inputs('booking', { inquiryId: a, ...period(start) }));
  await enteredBusy;
  f.advance(120_001);
  await f.crm.cleanup();
  f.calendar.freeBusy = async () => [];
  assert.equal((await f.act(inputs('booking', { inquiryId: b, ...period(start) }, 'session-b'), 'owner-b')).status, 'done');
  unblock([]);
  await assert.rejects(slow, { status: 409 });
  assert.deepEqual(f.calls.map(([name]) => name), ['create']);
});

test('Calendar fails closed; ambiguous create blocks interval without booking or notification', async (t) => {
  const f = await fixture(t);
  const a = await f.add();
  const body = inputs('booking', { inquiryId: a, ...period(start) });
  f.calendar.freeBusy = async () => { throw new Error('synthetic outage'); };
  await assert.rejects(f.act(body), { status: 503 });
  await assert.rejects(f.crm.availability({ fromUtc: start, toUtc: start + H }), { status: 503 });
  assert.deepEqual(f.calls, []);
  f.calendar.freeBusy = async () => [];
  f.calendar.createEvent = async () => ({ id: 'invalid-result' });
  const uncertain = inputs('booking', body.details);
  assert.deepEqual(await f.act(uncertain), { status: 'pending', confirmed: false });
  f.advance(121_000);
  await f.crm.cleanup();
  assert.deepEqual(await f.act(uncertain), { status: 'pending', confirmed: false, duplicate: true });
  await assert.rejects(f.act(inputs('booking', uncertain.details)), { status: 409 });
  assert.equal((await f.crm.listAppointments('owner-a')).length, 0);
  assert.equal(f.sqlite.prepare("SELECT COUNT(*) AS total FROM email_jobs WHERE kind LIKE 'booking%' OR kind LIKE 'appointment%'").get().total, 0);
});

test('reschedule and cancellation check ownership, revisions, Calendar and durable status', async (t) => {
  const f = await fixture(t);
  const appointmentId = await f.book();
  const reschedule = inputs('reschedule', { appointmentId, revision: 1, ...period(start + H) });
  const stale = inputs('cancel', { appointmentId, revision: 1 });
  const staleToken = (await f.preview(stale)).confirmationToken;
  await assert.rejects(f.preview({ ...stale, sessionId: 'session-b' }, 'owner-b'), { status: 404 });
  f.calendar.freeBusy = async () => [{ start: new Date(start + H).toISOString(), end: new Date(start + 2 * H).toISOString() }];
  await assert.rejects(f.act(reschedule), { status: 409 });
  f.calendar.freeBusy = async () => [];
  assert.equal((await f.act({ ...reschedule, requestKey: 'reschedule-retry' })).status, 'done');
  await assert.rejects(f.finish(stale, staleToken), { status: 409 });
  const cancel = inputs('cancel', { appointmentId, revision: 2 });
  assert.equal((await f.act(cancel)).status, 'done');
  assert.equal((await f.crm.status({ owner: 'owner-a', body: { sessionId: cancel.sessionId, requestKey: cancel.requestKey } })).appointmentId, appointmentId);
  assert.equal((await f.crm.listAppointments('owner-a'))[0].status, 'cancelled');
  assert.deepEqual(f.calls.map(([name]) => name), ['create', 'reschedule', 'cancel']);
});

test('ambiguous reschedule locks both times and blocks a conflicting cancellation', async (t) => {
  const f = await fixture(t);
  const appointmentId = await f.book();
  const b = await f.add('owner-b');
  const change = inputs('reschedule', { appointmentId, revision: 1, ...period(start + H) });
  f.calendar.reschedule = async () => { throw new Error('synthetic timeout'); };
  assert.deepEqual(await f.act(change), { status: 'pending', confirmed: false });
  assert.equal((await f.crm.listAppointments('owner-a'))[0].status, 'change_pending');
  for (const time of [start, start + H]) await assert.rejects(f.act(inputs('booking', { inquiryId: b, ...period(time) }, 'session-b'), 'owner-b'), { status: 409 });
  await assert.rejects(f.act(inputs('cancel', { appointmentId, revision: 1 })), { status: 409 });
  assert.deepEqual(f.calls.map(([name]) => name), ['create']);
});

test('withdrawal blocks queued and stale recipient delivery; approved internal messages contain no visitor data', async (t) => {
  const f = await fixture(t);
  await f.book();
  const [row] = await f.crm.listInquiries('owner-a');
  const delivered = [];
  const email = createEmailService({ config: f.config, clock: f.clock, fetchImpl: async (_, opts) => { delivered.push(JSON.parse(opts.body)); return Response.json({ id: 'synthetic-message' }); } });
  f.advance(24 * H);
  assert.equal((await email.scheduleReminders({ db: f.db, now: f.clock() })).length, 1);
  assert.equal((await email.scheduleReminders({ db: f.db, now: f.clock() })).length, 0);
  await assert.rejects(f.crm.withdraw({ owner: 'owner-b', body: { sessionId: 'session-b', contactId: row.contactId, scopes: ['store'] } }), { status: 404 });
  await f.crm.withdraw({ owner: 'owner-a', body: { sessionId: 'session-a', contactId: row.contactId, scopes: ['transactional_email'] } });
  assert.equal((await email.scheduleReminders({ db: f.db, now: f.clock() })).length, 0);
  // Simulate a stale job that escaped bulk cancellation: delivery still checks live consent.
  f.sqlite.exec("UPDATE email_jobs SET status='queued' WHERE kind='appointment_confirmation'");
  await email.queueDaily({ db: f.db, now: f.clock() });
  await email.queueDaily({ db: f.db, now: f.clock() });
  await email.processQueued({ db: f.db, now: f.clock() });
  assert.equal(delivered.length, 3);
  assert.ok(delivered.every((mail) => mail.to[0] === f.config.email.internalTo && !JSON.stringify(mail).includes(inquiry.summary)));
  assert.equal(delivered.filter((mail) => mail.subject.includes('daily')).length, 1);
});

test('partial Google FreeBusy response is never treated as an empty calendar', async () => {
  for (const data of [{}, { calendars: { primary: { busy: [], errors: [{ reason: 'internalError' }] } } }]) {
    const calendar = createCalendarAdapter({ calendarId: 'primary', auth: { json: async () => data } });
    await assert.rejects(calendar.freeBusy(new Date(start).toISOString(), new Date(start + H).toISOString()), /incomplete/);
  }
});

test('available slots contain no event details and subtract external, reserved and buffered intervals', async (t) => {
  const f = await fixture(t);
  const from = Date.UTC(2026, 11, 9, 14); // Wednesday, 9 AM Toronto.
  const to = from + 8 * H;
  f.calendar.freeBusy = async () => [{ start: new Date(Date.UTC(2026, 11, 9, 15, 20)).toISOString(), end: new Date(Date.UTC(2026, 11, 9, 15, 40)).toISOString(), summary: 'PRIVATE TITLE', attendees: ['private@example.invalid'] }];
  const availability = await f.crm.availability({ fromUtc: from, toUtc: to });
  const slots = availability.slots;
  assert.equal(availability.timezone, 'America/Toronto');
  assert.equal(availability.durationMinutes, 20);
  assert.equal(availability.meet, true);
  assert.ok(slots.length > 0);
  assert.ok(slots.every((slot) => slot.timezone === 'America/Toronto' && slot.startUtc >= f.clock() + 24 * H));
  assert.ok(slots.every((slot) => slot.endUtc <= to));
  assert.equal(JSON.stringify(slots).includes('PRIVATE TITLE'), false);
  assert.equal(JSON.stringify(slots).includes('private@example.invalid'), false);
  assert.equal(slots.some((slot) => slot.startUtc === Date.UTC(2026, 11, 9, 15, 0)), false); // 10:00, 15m + 20m block
  assert.equal(slots.some((slot) => slot.startUtc === Date.UTC(2026, 11, 9, 16, 0)), true);
});

test('Toronto spring-forward and fall-back slots resolve to correct UTC offsets', () => {
  const policy = DEFAULT_POLICY;
  const springFrom = Date.UTC(2027, 2, 15, 12);
  const springTo = springFrom + 24 * H;
  const spring = candidateStarts(springFrom, springTo, policy);
  assert.ok(spring.includes(Date.UTC(2027, 2, 15, 13))); // 09:00 EDT
  const fallFrom = Date.UTC(2027, 10, 8, 12);
  const fall = candidateStarts(fallFrom, fallFrom + 24 * H, policy);
  assert.ok(fall.includes(Date.UTC(2027, 10, 8, 14))); // 09:00 EST
  assert.throws(() => validateSlot(Date.UTC(2027, 2, 15, 14, 10), Date.UTC(2027, 2, 15, 14, 30), policy, Date.UTC(2027, 2, 14)), { status: 400 });
  const transitionPolicy = { ...DEFAULT_POLICY, weekdays: [0], opens: '01:00', closes: '04:00' };
  const springSunday = candidateStarts(Date.UTC(2027, 2, 14, 4), Date.UTC(2027, 2, 14, 9), transitionPolicy).map((slot) => localSlot(slot, 'America/Toronto'));
  assert.equal(springSunday.some((slot) => slot.time.startsWith('02:')), false);
  const fallSunday = candidateStarts(Date.UTC(2027, 10, 7, 4), Date.UTC(2027, 10, 7, 8), transitionPolicy).map((slot) => localSlot(slot, 'America/Toronto'));
  const repeated = fallSunday.filter((slot) => slot.time === '01:00');
  assert.equal(repeated.length, 2);
  assert.notEqual(repeated[0].offset, repeated[1].offset);
});

test('custom local opening times anchor duration alignment to opening time', () => {
  const custom = { ...DEFAULT_POLICY, opens: '09:15', closes: '17:15' };
  const start = Date.UTC(2027, 2, 15, 13, 15); // 09:15 EDT
  assert.doesNotThrow(() => validateSlot(start, start + 20 * 60_000, custom, Date.UTC(2027, 2, 14)));
});

test('operator reconciliation finds a created event after timeout without duplicating it', async (t) => {
  const f = await fixture(t);
  const inquiryId = await f.add();
  const originalCreate = f.calendar.createEvent;
  f.calendar.createEvent = async (args) => { await originalCreate(args); throw new Error('response lost after provider commit'); };
  const request = inputs('booking', { inquiryId, ...period(start) });
  assert.deepEqual(await f.act(request), { status: 'pending', confirmed: false });
  const before = f.sqlite.prepare("SELECT id,calendar_event_id FROM crm_operations WHERE action='booking'").get();
  assert.equal(before.calendar_event_id, before.id.replaceAll('-', ''));
  await f.db.setControl('google_writes_enabled', 'false', f.clock());
  await assert.rejects(f.crm.reconcileOperation({ operationId: before.id }), { status: 503 });
  assert.equal(f.events.size, 1);
  await f.db.setControl('google_writes_enabled', 'true', f.clock());
  const reconciled = await f.crm.reconcileOperation({ operationId: before.id });
  assert.equal(reconciled.result.status, 'done');
  assert.equal((await f.crm.listAppointments('owner-a')).length, 1);
  assert.equal(f.events.size, 1);
  await f.crm.reconcileOperation({ operationId: before.id });
  assert.equal(f.events.size, 1);
  assert.equal((await f.crm.uncertainOperations()).length, 0);
});

test('missing-after-timeout create retries the same deterministic ID, while Meet provisioning stays pending', async (t) => {
  const f = await fixture(t);
  const inquiryId = await f.add();
  const originalCreate = f.calendar.createEvent;
  let first = true;
  f.calendar.createEvent = async (args) => { if (first) { first = false; f.calls.push(['create', args.id]); throw new Error('request timed out before provider commit'); } return originalCreate(args); };
  const request = inputs('booking', { inquiryId, ...period(start) });
  assert.equal((await f.act(request)).status, 'pending');
  const operation = f.sqlite.prepare("SELECT id FROM crm_operations WHERE action='booking'").get();
  const retried = await f.crm.reconcileOperation({ operationId: operation.id });
  assert.equal(retried.result.status, 'done');
  assert.equal(f.events.size, 1);
  assert.deepEqual(f.calls.filter(([name]) => name === 'create').map(([, id]) => id), [operation.id.replaceAll('-', ''), operation.id.replaceAll('-', '')]);

  const otherInquiry = await f.add('owner-a', { ...inquiry, summary: 'A separate synthetic meeting request.' });
  f.calendar.createEvent = async ({ id, start: from, end: to }) => {
    f.calls.push(['create', id]);
    f.events.set(id, { id, status: 'confirmed', start: { dateTime: from }, end: { dateTime: to }, meetLink: null, conferenceStatus: 'pending' });
    throw new Error('Meet is still provisioning');
  };
  const delayed = inputs('booking', { inquiryId: otherInquiry, ...period(start + 2 * H) });
  assert.equal((await f.act(delayed)).status, 'pending');
  const delayedOp = f.sqlite.prepare("SELECT id FROM crm_operations WHERE action='booking' AND state='uncertain' ORDER BY created_at DESC LIMIT 1").get();
  const pending = await f.crm.reconcileOperation({ operationId: delayedOp.id });
  assert.deepEqual(pending.result, { status: 'pending', reason: 'meet_provisioning' });
  assert.equal(f.calls.filter(([name]) => name === 'create').length, 3);
  f.events.get(delayedOp.id.replaceAll('-', '')).meetLink = 'https://meet.google.com/abc-defg-hij';
  assert.equal((await f.crm.reconcileOperation({ operationId: delayedOp.id })).result.status, 'done');
  assert.equal(f.events.size, 2);
});

test('operator verifies ambiguous reschedule and cancel before releasing reservations', async (t) => {
  const f = await fixture(t);
  const appointmentId = await f.book();
  const booking = (await f.crm.listAppointments('owner-a'))[0];
  const providerEventId = [...f.events.keys()][0];
  const originalReschedule = f.calendar.reschedule;
  f.calendar.reschedule = async (...args) => { await originalReschedule(...args); throw new Error('response lost'); };
  const move = inputs('reschedule', { appointmentId, revision: booking.revision, ...period(start + H) });
  assert.equal((await f.act(move)).status, 'pending');
  assert.equal((await f.crm.listAppointments('owner-a'))[0].status, 'change_pending');
  const operation = f.sqlite.prepare("SELECT id FROM crm_operations WHERE action='reschedule' AND state='uncertain'").get();
  assert.equal((await f.crm.reconcileOperation({ operationId: operation.id })).result.status, 'done');
  assert.equal((await f.crm.listAppointments('owner-a'))[0].startUtc, start + H);

  const originalCancel = f.calendar.cancel;
  f.calendar.cancel = async (...args) => { await originalCancel(...args); throw new Error('response lost'); };
  const cancel = inputs('cancel', { appointmentId, revision: 2 });
  assert.equal((await f.act(cancel)).status, 'pending');
  const cancelOp = f.sqlite.prepare("SELECT id,calendar_event_id FROM crm_operations WHERE action='cancel' AND state='uncertain'").get();
  assert.equal(cancelOp.calendar_event_id, providerEventId);
  assert.equal((await f.crm.reconcileOperation({ operationId: cancelOp.id })).result.status, 'done');
  assert.equal((await f.crm.listAppointments('owner-a'))[0].status, 'cancelled');
  assert.equal(f.events.get(cancelOp.calendar_event_id).status, 'cancelled');
});

test('routes enforce private settings, production action gate, legacy route removal and receptionist throttling', async (t) => {
  const f = await fixture(t);
  const router = createRouter();
  const config = { ...f.config, appEnv: 'production' };
  const crm = createCrmService({ db: f.db, config, google: f.google, clock: f.clock });
  registerCrmRoutes(router, { db: f.db, config, crm, clientKey: () => 'local' });
  registerAdminRoutes(router, { db: f.db, config });
  const ownerToken = 'synthetic-owner-token-00000000000';
  const ownerHash = await sha256Hex(ownerToken);
  const sessionId = 'session-router';
  await f.db.createSession({ id: sessionId, now: f.clock(), expiresAt: f.clock() + H, ownerHash, state: { consent: { age18: true, termsVersion: CONSENT_VERSION, privacyVersion: CONSENT_VERSION } } });
  const request = (method, path, body, headers = {}) => router.match(method, path).handler({ request: new Request(`http://localhost${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }) });
  await assert.rejects(request('PATCH', '/api/admin/receptionist', { durationMinutes: 25 }), { status: 401 });
  const adminHeaders = { authorization: `Bearer ${config.adminToken}` };
  const updated = await request('PATCH', '/api/admin/receptionist', { durationMinutes: 25 }, adminHeaders);
  assert.equal((await updated.json()).policy.durationMinutes, 25);
  assert.equal(router.match('POST', '/api/crm/appointments/any/reconcile'), null);
  const headers = { 'x-owner-token': ownerToken };
  const body = inputs('inquiry', inquiry, sessionId);
  for (let i = 0; i < 12; i++) await assert.rejects(request('POST', '/api/crm/confirmations', body, headers), { status: 403 });
  await assert.rejects(request('POST', '/api/crm/confirmations', body, headers), { status: 429 });
});

test('admin reconciliation endpoints require admin auth, expose minimal metadata and audit verification', async (t) => {
  const f = await fixture(t);
  const router = createRouter();
  const config = { ...f.config, appEnv: 'test' };
  const summary = { operationId: 'op-synthetic-1234', action: 'booking', status: 'uncertain', createdAt: f.clock(), lastCheckedAt: null, attempts: 0, hasCalendarEvent: true, startUtc: null, endUtc: null };
  const crm = {
    ...f.crm,
    uncertainOperations: async () => [summary],
    reconcileOperation: async ({ operationId }) => ({ operation: { ...summary, operationId }, result: { status: 'pending', reason: 'calendar_unavailable' } })
  };
  registerAdminRoutes(router, { db: f.db, config, crm });
  const adminHeaders = { authorization: `Bearer ${config.adminToken}` };
  const invoke = async (method, path, headers = {}) => {
    const match = router.match(method, path);
    return match.handler({
      request: new Request(`http://localhost${path}`, { method, headers, body: method === 'POST' ? '{}' : undefined }),
      params: match.params,
      url: new URL(`http://localhost${path}`)
    });
  };
  await assert.rejects(invoke('GET', '/api/admin/receptionist/operations'), { status: 401 });
  const listed = await invoke('GET', '/api/admin/receptionist/operations', adminHeaders);
  const data = await listed.json();
  assert.equal(data.operations.length, 1);
  assert.equal(data.reconciliationEnabled, true);
  assert.equal(data.operations[0].operationId, summary.operationId);
  assert.equal(JSON.stringify(data).includes('private@example'), false);
  await f.db.setControl('google_writes_enabled', 'false', f.clock());
  const readOnly = await invoke('GET', '/api/admin/receptionist/operations', adminHeaders);
  assert.equal((await readOnly.json()).reconciliationEnabled, false);
  await f.db.setControl('google_writes_enabled', 'true', f.clock());
  const checked = await invoke('POST', `/api/admin/receptionist/operations/${summary.operationId}/reconcile`, adminHeaders);
  assert.equal((await checked.json()).result.status, 'pending');
  const audit = await f.db.listAudit(5);
  assert.ok(audit.some((item) => item.action === 'receptionist.operation.reconcile' && JSON.parse(item.detail).operationId === summary.operationId));

  const productionCrm = createCrmService({ db: f.db, config: { ...f.config, appEnv: 'production' }, google: f.google, clock: f.clock });
  await assert.rejects(productionCrm.reconcileOperation({ operationId: summary.operationId }), { status: 403 });
});

test('schedule exceptions, closures, unavailable dates and vacations are validated and applied', () => {
  const exceptionPolicy = validatePolicy({
    ...DEFAULT_POLICY,
    scheduleExceptions: [{ date: '2026-12-09', closed: false, opens: '11:00', closes: '15:00' }],
    unavailableDates: ['2026-12-10'],
    vacationPeriods: [{ startDate: '2026-12-11', endDate: '2026-12-12' }]
  });
  assert.throws(() => validateSlot(start, start + 20 * 60_000, exceptionPolicy, start - 48 * H), { status: 400 });
  assert.doesNotThrow(() => validateSlot(Date.UTC(2026, 11, 9, 16), Date.UTC(2026, 11, 9, 16, 20), exceptionPolicy, start - 48 * H));
  assert.throws(() => validateSlot(Date.UTC(2026, 11, 10, 15), Date.UTC(2026, 11, 10, 15, 20), exceptionPolicy, start - 48 * H), { status: 400 });
  assert.throws(() => validatePolicy({ ...DEFAULT_POLICY, unavailableDates: ['2026-02-30'] }), { status: 400 });
  assert.throws(() => validatePolicy({ ...DEFAULT_POLICY, scheduleExceptions: [{ date: '2026-12-11', closed: true }], vacationPeriods: [{ startDate: '2026-12-10', endDate: '2026-12-12' }] }), { status: 400 });
  assert.throws(() => validateSlot(start, start + 20 * 60_000, { ...DEFAULT_POLICY, bookingSuspended: true }, start - 48 * H), { status: 400 });
});

test('receptionist capability flags are independent and cannot bypass Calendar or production gates', async (t) => {
  const f = await fixture(t);
  const inquiryId = await f.add();
  const booking = await f.act(inputs('booking', { inquiryId, ...period(start) }));
  assert.equal(booking.status, 'done');
  await f.db.setControl('receptionist_availability_enabled', 'false', f.clock());
  await assert.rejects(f.crm.availability({ fromUtc: start, toUtc: start + H }), { status: 503 });
  const secondInquiry = await f.add('owner-a', { ...inquiry, summary: 'A second synthetic inquiry.' });
  await assert.rejects(f.preview(inputs('booking', { inquiryId: secondInquiry, ...period(start + 2 * H) })), { status: 503 });
  const cancel = inputs('cancel', { appointmentId: booking.appointmentId, revision: 1 });
  assert.equal((await f.act(cancel)).status, 'done');

  await f.db.setControl('receptionist_availability_enabled', 'true', f.clock());
  await f.db.setControl('receptionist_booking_enabled', 'false', f.clock());
  await assert.rejects(f.preview(inputs('booking', { inquiryId: secondInquiry, ...period(start + 2 * H) })), { status: 503 });
  await f.db.setControl('receptionist_booking_enabled', 'true', f.clock());
  await f.db.setControl('receptionist_changes_enabled', 'false', f.clock());
  await assert.rejects(f.preview(inputs('cancel', { appointmentId: booking.appointmentId, revision: 2 })), { status: 503 });

  await f.db.setControl('receptionist_changes_enabled', 'true', f.clock());
  await f.db.setControl('google_writes_enabled', 'false', f.clock());
  const guarded = inputs('booking', { inquiryId: secondInquiry, ...period(start + 2 * H) });
  const token = (await f.preview(guarded)).confirmationToken;
  await assert.rejects(f.finish(guarded, token), { status: 503 });
  assert.equal(f.calls.filter(([action]) => action === 'create').length, 1); // no second Calendar event was created.
});

test('receptionist capabilities default off and owner notification shutdown does not disable activity summaries', async (t) => {
  const f = await fixture(t);
  f.sqlite.exec("DELETE FROM controls WHERE key LIKE 'receptionist_%_enabled'");
  const defaults = await readFlags(f.db);
  for (const key of Object.keys(flags).filter((key) => key.startsWith('receptionist_'))) assert.equal(defaults[key], false, `${key} should default off`);
  await assert.rejects(f.crm.prepare({ owner: 'owner-a', body: inputs('inquiry', inquiry) }), { status: 503 });

  const enabled = { ...flags, receptionist_owner_notifications_enabled: false, receptionist_transactional_emails_enabled: false, receptionist_reminders_enabled: false, receptionist_activity_summaries_enabled: true };
  for (const [key, value] of Object.entries(enabled)) await f.db.setControl(key, String(value), f.clock());
  await f.book();
  const delivered = [];
  const email = createEmailService({ config: f.config, clock: f.clock, fetchImpl: async (_, options) => { delivered.push(JSON.parse(options.body)); return Response.json({ id: 'mock-resend-id' }); } });
  assert.deepEqual(await email.scheduleReminders({ db: f.db, now: f.clock() }), []);
  await email.queueDaily({ db: f.db, now: f.clock() });
  await email.processQueued({ db: f.db, now: f.clock() });
  assert.equal(delivered.length, 1);
  assert.match(delivered[0].subject, /daily activity totals/i);
  assert.equal(delivered[0].to[0], f.config.email.internalTo);
});

test('admin receptionist APIs protect inquiry data and support filters, preferences, health and preview-only privacy', async (t) => {
  const f = await fixture(t);
  const inquiryId = await f.add();
  const appointmentId = (await f.act(inputs('booking', { inquiryId, ...period(start) }))).appointmentId;
  const move = inputs('reschedule', { appointmentId, revision: 1, ...period(start + H) });
  assert.equal((await f.act(move)).status, 'done');

  const router = createRouter();
  const config = {
    ...f.config,
    google: { clientId: 'synthetic-client', clientSecret: 'not-a-real-secret', refreshToken: 'synthetic-token', calendarId: 'primary', calendarScopes: ['https://www.googleapis.com/auth/calendar.events'], oauthMode: 'external-testing', spreadsheetId: '', crmSheetsSyncEnabled: false }
  };
  const google = {
    ...f.google,
    status: async () => ({
      token: { ok: true, scopes: config.google.calendarScopes },
      calendarAuthorization: { ok: true, requiredScopes: config.google.calendarScopes, missingScopes: [] },
      calendar: { ok: true, availabilityCheck: 'passed' },
      sheets: { ok: false, error: 'SHEETS_NOT_CONFIGURED' }
    })
  };
  registerAdminRoutes(router, { db: f.db, config, google, crm: f.crm });
  const headers = { authorization: `Bearer ${config.adminToken}` };
  const invoke = async (method, path, body, requestHeaders = headers) => {
    const url = new URL(path, 'http://localhost');
    const match = router.match(method, url.pathname);
    return match.handler({
      request: new Request(url, { method, headers: requestHeaders, body: body === undefined ? undefined : JSON.stringify(body) }),
      params: match.params, url
    });
  };

  await assert.rejects(invoke('GET', '/api/admin/receptionist/overview', undefined, {}), { status: 401 });
  const overview = await (await invoke('GET', '/api/admin/receptionist/overview')).json();
  assert.equal(overview.counts.new_inquiries, 1);
  assert.equal(overview.counts.rescheduled_appointments, 1);
  assert.equal(overview.source, 'D1 records');

  const inquiryList = await (await invoke('GET', '/api/admin/inquiries?status=new')).json();
  assert.equal(inquiryList.inquiries.some((item) => item.id === inquiryId), true);
  const record = inquiryList.inquiries.find((item) => item.id === inquiryId);
  assert.equal(record.email, address);
  assert.equal(record.consent_contact, 1);
  const updated = await (await invoke('PATCH', `/api/admin/inquiries/${inquiryId}`, { followUpStatus: 'reviewed', internalNotes: 'Synthetic note for operator follow-up.' })).json();
  assert.equal(updated.inquiry.follow_up_status, 'reviewed');
  assert.equal(updated.inquiry.internal_notes, 'Synthetic note for operator follow-up.');
  await assert.rejects(invoke('PATCH', `/api/admin/inquiries/${inquiryId}`, { followUpStatus: 'deleted' }), { status: 400 });
  const inquiryAudit = (await f.db.listAudit(20)).find((item) => item.action === 'receptionist.inquiry.update');
  assert.equal(inquiryAudit.detail.includes(address), false);
  assert.equal(inquiryAudit.detail.includes('Synthetic Visitor'), false);

  const appointments = await (await invoke('GET', '/api/admin/appointments?period=all&status=rescheduled')).json();
  assert.equal(appointments.appointments.length, 1);
  assert.equal(appointments.appointments[0].revision, 2);
  assert.equal(appointments.appointments[0].calendar_sync_state, 'linked_not_reverified');
  assert.equal(JSON.stringify(appointments).includes('owner_hash'), false);
  assert.equal(JSON.stringify(appointments).includes('meet.google.com'), false);
  assert.equal(JSON.stringify(appointments).includes('calendar_event_id'), false);

  const policy = {
    ...DEFAULT_POLICY,
    scheduleExceptions: [{ date: '2026-12-09', closed: true }],
    unavailableDates: ['2026-12-10'],
    vacationPeriods: [{ startDate: '2026-12-11', endDate: '2026-12-12' }]
  };
  assert.equal((await (await invoke('PATCH', '/api/admin/receptionist', policy)).json()).policy.unavailableDates[0], '2026-12-10');
  await assert.rejects(invoke('PATCH', '/api/admin/receptionist', { ...DEFAULT_POLICY, unavailableDates: ['not-a-date'] }), { status: 400 });

  const notifications = await (await invoke('GET', '/api/admin/receptionist/notifications')).json();
  assert.equal(notifications.delivery.enabled, true);
  await assert.rejects(invoke('PATCH', '/api/admin/receptionist/notifications', { remindersEnabled: false, activitySummaryFrequency: 'monthly' }), { status: 400 });
  const validPrefs = validateNotificationPreferences({ remindersEnabled: false, activitySummaryFrequency: 'weekly', activitySummaryDay: 2, activitySummaryTime: '09:10' });
  const saved = await (await invoke('PATCH', '/api/admin/receptionist/notifications', validPrefs)).json();
  assert.equal(saved.preferences.activitySummaryFrequency, 'weekly');
  assert.equal(saved.deliveryEnabled, true); // still only a config report; no message was sent.

  const health = await (await invoke('GET', '/api/admin/receptionist/health')).json();
  assert.equal(health.integrations.googleOAuth.state, 'operational');
  assert.equal(health.integrations.calendar.state, 'operational');
  assert.equal(health.integrations.resend.deliveryEnabled, true);
  assert.equal(JSON.stringify(health).includes('not-a-real-secret'), false);
  const preview = await (await invoke('POST', '/api/admin/receptionist/privacy/retention-preview', { retentionDays: 30 })).json();
  assert.equal(preview.deletionPerformed, false);
  assert.equal(preview.retentionPolicyChanged, false);
  assert.equal(preview.ownerApprovalRequired, true);
  assert.equal(typeof preview.recordsOlderThanCutoff.session_messages, 'number');
  assert.equal(typeof preview.recordsOlderThanCutoff.email_delivery_events, 'number');
  assert.equal(typeof preview.recordsOlderThanCutoff.receptionist_operations, 'number');
  const inventory = await (await invoke('GET', '/api/admin/receptionist/privacy')).json();
  assert.equal(typeof inventory.inventory.session_messages, 'number');
  assert.equal(typeof inventory.inventory.email_delivery_events, 'number');
  assert.equal(typeof inventory.inventory.receptionist_operations, 'number');
  assert.ok((await f.db.listAudit(50)).some((item) => item.action === 'receptionist.retention.preview'));
});

test('integration health distinguishes disabled, expired, missing permission and unverified states without provider writes', () => {
  const config = { google: { clientId: 'id', clientSecret: 'secret', refreshToken: 'refresh', calendarId: 'primary', calendarScopes: ['calendar.events'], oauthMode: 'external-testing', spreadsheetId: '', crmSheetsSyncEnabled: false }, email: { provider: 'resend', resendApiKey: '', resendFrom: '', internalTo: '', sendEnabled: false } };
  const flags = { receptionist_availability_enabled: true, receptionist_booking_enabled: true, receptionist_transactional_emails_enabled: false, receptionist_owner_notifications_enabled: false, receptionist_reminders_enabled: false, receptionist_activity_summaries_enabled: false };
  const unavailable = receptionistIntegrationHealth({ config, flags, googleStatus: { token: { ok: false, error: 'GOOGLE_AUTH_REQUIRED' }, calendarAuthorization: { ok: false }, calendar: { ok: false } }, d1Operational: true });
  assert.equal(unavailable.googleOAuth.state, 'authorization_expired');
  assert.equal(unavailable.calendar.state, 'authorization_expired');
  assert.equal(unavailable.resend.state, 'disabled');
  const missing = receptionistIntegrationHealth({ config, flags, googleStatus: { token: { ok: true, scopes: [] }, calendarAuthorization: { ok: false, requiredScopes: ['calendar.events'], missingScopes: ['calendar.events'] }, calendar: { ok: false } }, d1Operational: false });
  assert.equal(missing.calendar.state, 'missing_permission');
  assert.equal(missing.d1.state, 'unavailable');
  const disabled = receptionistIntegrationHealth({ config, flags: { ...flags, receptionist_availability_enabled: false }, googleStatus: null, d1Operational: true });
  assert.equal(disabled.calendar.state, 'disabled');
  const unverified = receptionistIntegrationHealth({ config, flags, googleStatus: { token: { ok: false, error: 'TOKEN_ERROR' }, calendarAuthorization: { ok: false }, calendar: { ok: false } }, d1Operational: true });
  assert.equal(unverified.googleOAuth.state, 'unavailable');
  assert.equal(unverified.googleOAuth.refreshTokenHealth, 'unverified');
});
