import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createDb } from '../src/db/index.js';
import { createCrmService } from '../src/services/crm.js';
import { createAppointmentRecoveryService } from '../src/services/appointment-recovery.js';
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
const inquiry = { fullName: 'Synthetic Visitor', email: address, summary: 'Discuss a portfolio project', inquiryType: 'consulting', submissionAccepted: true };
const period = (startUtc) => ({ startUtc, endUtc: startUtc + 20 * 60_000 });
const bookingDetails = (startUtc, overrides = {}) => ({ fullName: 'Synthetic Visitor', email: address, organization: null, locale: 'en', ...period(startUtc), ...overrides });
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
      if (d1.failNextBatch) {
        d1.failNextBatch = false;
        throw new Error('synthetic D1 batch failure');
      }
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
  const config = { appEnv: 'development', crmWritesEnabled: true, publicAccess: true, adminEnabled: true, adminToken: 'local-test-admin-token', limits: { rateLimitWindowMs: 600_000 }, email: { provider: 'resend', maxAttempts: 3, sendEnabled: true, internalTo: 'operator@example.invalid', resendApiKey: 'synthetic', resendFrom: 'no-reply@example.invalid' } };
  const google = { configured: true, calendar };
  const crm = createCrmService({ db, config, google, clock });
  for (const [id, ownerHash] of [['session-a', 'owner-a'], ['session-a2', 'owner-a'], ['session-b', 'owner-b']]) await db.createSession({ id, ownerHash, now, expiresAt: now + 100 * H, state: { consent: { age18: true, termsAccepted: true, privacyAccepted: true, acceptedAction: 'lets_explore', termsVersion: CONSENT_VERSION, privacyVersion: CONSENT_VERSION, acceptedAt: now } } });
  const preview = (body, owner = 'owner-a') => crm.prepare({ owner, body });
  const finish = (body, confirmationToken, owner = 'owner-a') => crm.execute({ owner, body: { ...body, confirmationToken }, flags });
  const act = async (body, owner) => finish(body, (await preview(body, owner)).confirmationToken, owner);
  const add = async (owner = 'owner-a', details = inquiry) => (await act(inputs('inquiry', details, owner === 'owner-a' ? 'session-a' : 'session-b'), owner)).inquiryId;
  const book = async (details = bookingDetails(start)) => (await act(inputs('booking', details))).appointmentId;
  return { db, d1, sqlite, calendar, events, google, calls, crm, config, clock, advance: (ms) => { now += ms; }, preview, finish, act, add, book };
}

test('confirmation is owner, session, action, key and detail bound; only one claim succeeds', async (t) => {
  const f = await fixture(t);
  const body = inputs('inquiry', inquiry);
  const token = (await f.preview(body)).confirmationToken;
  await assert.rejects(f.finish(body), { status: 403 });
  for (const changed of [{ sessionId: 'session-a2' }, { requestKey: 'different-key' }, { details: { ...inquiry, summary: 'Changed' } }, { action: 'booking', details: bookingDetails(start) }]) await assert.rejects(f.finish({ ...body, ...changed }, token), (e) => [403, 404].includes(e.status));
  await assert.rejects(f.finish({ ...body, sessionId: 'session-b' }, token, 'owner-b'), { status: 403 });
  const race = await Promise.allSettled([f.finish(body, token), f.finish(body, token)]);
  assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1);
  const created = race.find((r) => r.status === 'fulfilled').value;
  assert.deepEqual(await f.act(body), { ...created, duplicate: true });
  await assert.rejects(f.act({ ...body, details: { ...inquiry, summary: 'Different payload' } }), { status: 409 });
  await assert.rejects(f.act(inputs('inquiry', inquiry)), { status: 409 });
  await assert.rejects(f.crm.status({ owner: 'owner-b', body: { sessionId: 'session-b', requestKey: body.requestKey } }), { status: 404 });
  const late = await f.preview(body);
  assert.equal(late.expiresAt, f.clock() + 5 * 60_000);
  f.advance(300_001);
  await assert.rejects(f.finish(body, late.confirmationToken), { status: 403 });
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM contacts').get().total, 1);
});

test('inquiry submission records only its disclosed purposes with versioned evidence', async (t) => {
  const f = await fixture(t);
  const body = inputs('inquiry', { ...inquiry, organization: 'Synthetic Studio', locale: 'fr' });
  const prepared = await f.preview(body);
  assert.equal(prepared.details.organization, 'Synthetic Studio');
  assert.equal(prepared.details.locale, 'fr');
  assert.equal((await f.finish(body, prepared.confirmationToken)).status, 'done');
  const contact = f.sqlite.prepare('SELECT organization,locale FROM contacts').get();
  assert.equal(contact.organization, 'Synthetic Studio');
  assert.equal(contact.locale, 'fr');
  const consents = f.sqlite.prepare('SELECT scope,status,captured_at,source,evidence FROM consents ORDER BY scope').all();
  assert.deepEqual(consents.map((row) => [row.scope, row.status]), [
    ['contact', 'granted'], ['store', 'granted'], ['transactional_email', 'granted']
  ]);
  assert.ok(consents.every((row) => row.source === 'receptionist-v1.7'));
  assert.ok(consents.every((row) => {
    const evidence = JSON.parse(row.evidence);
    return evidence.version === CONSENT_VERSION && evidence.action === 'submit_inquiry'
      && evidence.locale === 'fr' && evidence.acceptedAt === row.captured_at;
  }));
  const visitorJobs = f.sqlite.prepare("SELECT kind FROM email_jobs WHERE kind NOT LIKE '%_internal'").all().map((row) => row.kind);
  assert.deepEqual(visitorJobs, ['inquiry_acknowledgement']);
  assert.equal(f.sqlite.prepare("SELECT COUNT(*) AS total FROM consents WHERE scope='followup' AND status='granted'").get().total, 0);
  const declined = { ...body, details: { ...body.details, submissionAccepted: false }, requestKey: crypto.randomUUID() };
  const declinedPreview = await f.preview(declined);
  await assert.rejects(f.finish(declined, declinedPreview.confirmationToken), { status: 400 });
  await assert.rejects(f.preview(inputs('inquiry', { ...inquiry, consent: { store: true, contact: true, followup: true } })), { status: 400 });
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

test('availability and an abandoned booking confirmation create no contact, inquiry, appointment or operation', async (t) => {
  const f = await fixture(t);
  await f.crm.availability({ fromUtc: start, toUtc: start + 8 * H });
  const request = inputs('booking', bookingDetails(start));
  await f.preview(request);
  for (const table of ['contacts', 'inquiries', 'bookings', 'crm_operations']) {
    assert.equal(f.sqlite.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get().total, 0, `${table} should remain empty before explicit booking confirmation`);
  }
});

test('confirmed bookings atomically create linked records and retries cannot duplicate them', async (t) => {
  const f = await fixture(t);
  const request = inputs('booking', bookingDetails(start, { organization: 'Synthetic Studio', locale: 'fr' }));
  const prepared = await f.preview(request);
  assert.deepEqual(prepared.details, bookingDetails(start, { organization: 'Synthetic Studio', locale: 'fr' }));
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM contacts').get().total, 0);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM inquiries').get().total, 0);

  const result = await f.finish(request, prepared.confirmationToken);
  assert.equal(result.status, 'done');
  const booking = f.sqlite.prepare('SELECT * FROM bookings WHERE id=?').get(result.appointmentId);
  const inquiryRow = f.sqlite.prepare('SELECT * FROM inquiries WHERE id=?').get(booking.inquiry_id);
  const contact = f.sqlite.prepare('SELECT * FROM contacts WHERE id=?').get(booking.contact_id);
  assert.equal(inquiryRow.contact_id, contact.id);
  assert.equal(inquiryRow.owner_hash, 'owner-a');
  assert.equal(contact.full_name, 'Synthetic Visitor');
  assert.equal(contact.email, address);
  assert.equal(contact.organization, 'Synthetic Studio');
  assert.equal(contact.locale, 'fr');
  const consent = f.sqlite.prepare("SELECT scope,source,evidence FROM consents WHERE contact_id=? ORDER BY scope").all(contact.id);
  assert.deepEqual(consent.map((row) => row.scope), ['contact', 'store', 'transactional_email']);
  assert.ok(consent.every((row) => row.source === 'receptionist-v1.7'));
  assert.ok(consent.every((row) => {
    const evidence = JSON.parse(row.evidence);
    return evidence.version === CONSENT_VERSION && evidence.action === 'confirm_booking' && evidence.locale === 'fr';
  }));
  assert.equal(f.sqlite.prepare("SELECT COUNT(*) AS total FROM crm_operations WHERE id=? AND booking_details IS NULL").get(f.sqlite.prepare("SELECT id FROM crm_operations WHERE action='booking'").get().id).total, 1);
  await assert.rejects(f.finish(request, prepared.confirmationToken), { status: 403 });
  const duplicate = await f.act(request);
  assert.deepEqual(duplicate, { ...result, duplicate: true });
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM contacts').get().total, 1);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM inquiries').get().total, 1);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM bookings').get().total, 1);
  assert.deepEqual(f.calls.map(([name]) => name), ['create']);
});

test('booking calendar event is named for the visitor, carries the company note and invites the guest', async (t) => {
  const f = await fixture(t);
  f.config.google = { calendarInvitesEnabled: true };
  const seen = [];
  const original = f.calendar.createEvent;
  f.calendar.createEvent = async (args) => { seen.push(args); return original(args); };
  await f.book(bookingDetails(start, { fullName: 'Jane Visitor', organization: 'Acme Studio' }));
  assert.equal(seen.length, 1);
  assert.equal(seen[0].summary, 'Meeting with Jane Visitor');
  assert.equal(seen[0].description, 'Company or organization: Acme Studio');
  assert.deepEqual(seen[0].attendees, [address]);
  const booking = f.sqlite.prepare('SELECT id FROM bookings').get();
  const cancelled = [];
  const cancel = f.calendar.cancel;
  f.calendar.cancel = async (id, options) => { cancelled.push(options); return cancel(id, options); };
  await f.act(inputs('cancel', { appointmentId: booking.id, revision: 1 }));
  assert.equal(cancelled[0].sendUpdates, 'all');
});

test('owner inquiry email carries the visitor details and a reply-to address', async (t) => {
  const f = await fixture(t);
  await f.add();
  const sent = [];
  const email = createEmailService({
    config: f.config,
    clock: f.clock,
    fetchImpl: async (_url, options) => { sent.push(JSON.parse(options.body)); return Response.json({ id: 'mock-resend-owner' }); }
  });
  await email.processQueued({ db: f.db, now: f.clock() });
  const owner = sent.find((message) => message.to[0] === f.config.email.internalTo);
  assert.ok(owner, 'the owner notification should be queued and sent');
  assert.match(owner.subject, /Synthetic Visitor/);
  assert.match(owner.text, /Synthetic Visitor/);
  assert.match(owner.text, /visitor@example\.invalid/);
  assert.match(owner.text, /Discuss a portfolio project/);
  assert.deepEqual(owner.reply_to, ['visitor@example.invalid']);
  assert.match(owner.from, /Synthetic Visitor via Nupa/);
});

test('different overlapping and buffered slots contend atomically across owners', async (t) => {
  const f = await fixture(t);
  const result = await Promise.allSettled([f.act(inputs('booking', bookingDetails(start))), f.act(inputs('booking', bookingDetails(start + 20 * 60_000), 'session-b'), 'owner-b')]);
  assert.equal(result.filter((r) => r.status === 'fulfilled' && r.value.status === 'done').length, 1);
  assert.deepEqual(f.calls.map(([name]) => name), ['create']);
  const losingOwner = result[0].status === 'fulfilled' ? 'owner-b' : 'owner-a';
  const session = losingOwner === 'owner-b' ? 'session-b' : 'session-a';
  await assert.rejects(f.act(inputs('booking', bookingDetails(start + 20 * 60_000), session), losingOwner), { status: 409 });
  await assert.rejects(f.preview(inputs('booking', bookingDetails(start), 'session-a'), 'owner-b'), { status: 403 });
});

test('expired pre-write holds release interval and cannot perform provider writes', async (t) => {
  const f = await fixture(t);
  let unblock, entered;
  const enteredBusy = new Promise((resolve) => { entered = resolve; });
  f.calendar.freeBusy = () => { entered(); return new Promise((resolve) => { unblock = resolve; }); };
  const slow = f.act(inputs('booking', bookingDetails(start)));
  await enteredBusy;
  f.advance(120_001);
  await f.crm.cleanup();
  f.calendar.freeBusy = async () => [];
  assert.equal((await f.act(inputs('booking', bookingDetails(start), 'session-b'), 'owner-b')).status, 'done');
  unblock([]);
  await assert.rejects(slow, { status: 409 });
  assert.deepEqual(f.calls.map(([name]) => name), ['create']);
});

test('Calendar fails closed; ambiguous create blocks interval without booking or notification', async (t) => {
  const f = await fixture(t);
  const body = inputs('booking', bookingDetails(start));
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
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM contacts').get().total, 0);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM inquiries').get().total, 0);
  const unresolved = f.sqlite.prepare("SELECT booking_details FROM crm_operations WHERE action='booking' AND state='uncertain'").get();
  assert.equal(JSON.parse(unresolved.booking_details).email, address);
  assert.equal(f.sqlite.prepare("SELECT COUNT(*) AS total FROM email_jobs WHERE kind LIKE 'booking%' OR kind LIKE 'appointment%'").get().total, 0);
});

test('Calendar success with a failed CRM batch is visible and reconciles exactly once', async (t) => {
  const f = await fixture(t);
  const request = inputs('booking', bookingDetails(start));
  const createEvent = f.calendar.createEvent;
  f.calendar.createEvent = async (args) => {
    const event = await createEvent(args);
    f.d1.failNextBatch = true;
    return event;
  };

  assert.deepEqual(await f.act(request), { status: 'pending', confirmed: false });
  const op = f.sqlite.prepare("SELECT * FROM crm_operations WHERE action='booking'").get();
  assert.equal(op.state, 'uncertain');
  assert.ok(op.calendar_event_id);
  assert.equal(JSON.parse(op.booking_details).email, address);
  for (const table of ['contacts', 'inquiries', 'bookings']) {
    assert.equal(f.sqlite.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get().total, 0);
  }

  const listed = await f.crm.uncertainOperations();
  assert.equal(listed.some((item) => item.operationId === op.id && item.status === 'uncertain'), true);
  const recovered = await f.crm.reconcileOperation({ operationId: op.id });
  assert.equal(recovered.result.status, 'done');
  assert.equal(recovered.operation.status, 'done');
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM contacts').get().total, 1);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM inquiries').get().total, 1);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM bookings').get().total, 1);
  assert.equal((await f.crm.reconcileOperation({ operationId: op.id })).result.status, 'done');
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM contacts').get().total, 1);
  assert.deepEqual(f.calls.map(([name]) => name), ['create']);
});

test('stale applying Calendar operations become reconcilable without a late worker commit', async (t) => {
  const f = await fixture(t);
  const request = inputs('booking', bookingDetails(start));
  let entered;
  let release;
  const providerEntered = new Promise((resolve) => { entered = resolve; });
  const providerWait = new Promise((resolve) => { release = resolve; });
  const createEvent = f.calendar.createEvent;
  f.calendar.createEvent = async (args) => {
    entered();
    await providerWait;
    return createEvent(args);
  };

  const running = f.act(request);
  await providerEntered;
  const op = f.sqlite.prepare("SELECT * FROM crm_operations WHERE action='booking'").get();
  assert.equal(op.state, 'applying');
  // Model an interruption before the Calendar event identifier was saved.
  f.sqlite.prepare('UPDATE crm_operations SET calendar_event_id=NULL WHERE id=?').run(op.id);
  f.advance(6 * 60_000);
  await f.crm.cleanup();
  assert.equal(f.sqlite.prepare('SELECT state FROM crm_operations WHERE id=?').get(op.id).state, 'uncertain');
  assert.equal((await f.crm.uncertainOperations()).some((item) => item.operationId === op.id), true);

  release();
  assert.deepEqual(await running, { status: 'pending', confirmed: false });
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM bookings').get().total, 0);
  const recovered = await f.crm.reconcileOperation({ operationId: op.id });
  assert.equal(recovered.result.status, 'done');
  assert.ok(f.sqlite.prepare('SELECT calendar_event_id FROM bookings WHERE id=?').get(op.booking_id).calendar_event_id);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM contacts').get().total, 1);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM inquiries').get().total, 1);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM bookings').get().total, 1);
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
  await f.add('owner-b');
  const change = inputs('reschedule', { appointmentId, revision: 1, ...period(start + H) });
  f.calendar.reschedule = async () => { throw new Error('synthetic timeout'); };
  assert.deepEqual(await f.act(change), { status: 'pending', confirmed: false });
  assert.equal((await f.crm.listAppointments('owner-a'))[0].status, 'change_pending');
  for (const time of [start, start + H]) await assert.rejects(f.act(inputs('booking', bookingDetails(time), 'session-b'), 'owner-b'), { status: 409 });
  await assert.rejects(f.act(inputs('cancel', { appointmentId, revision: 1 })), { status: 409 });
  assert.deepEqual(f.calls.map(([name]) => name), ['create']);
});

test('visitor delivery needs current consent but no recipient allowlist; internal messages contain no visitor data', async (t) => {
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
  assert.equal(delivered.length, 2);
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
  const selected = await f.crm.selectAvailabilitySlot(Date.UTC(2026, 11, 9, 16, 0));
  assert.equal(selected.startUtc, Date.UTC(2026, 11, 9, 16, 0));
  assert.equal(selected.durationMinutes, 20);
  assert.equal(selected.meet, true);
  assert.equal(await f.crm.selectAvailabilitySlot(Date.UTC(2026, 11, 9, 15, 0)), null);
});

test('local-date availability resolves the admin timezone and returns only verified slots on that date', async (t) => {
  const f = await fixture(t);
  const found = await f.crm.availabilityForLocalDate('2026-12-09');
  assert.equal(found.timezone, 'America/Toronto');
  assert.ok(found.slots.length > 0);
  assert.ok(found.slots.every((slot) => slot.localTime.startsWith('2026-12-09 ')));
  await assert.rejects(f.crm.availabilityForLocalDate('2026-02-31'), { status: 400 });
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
  const originalCreate = f.calendar.createEvent;
  f.calendar.createEvent = async (args) => { await originalCreate(args); throw new Error('response lost after provider commit'); };
  const request = inputs('booking', bookingDetails(start));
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
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM contacts').get().total, 1);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM inquiries').get().total, 1);
  assert.equal(f.sqlite.prepare('SELECT booking_details FROM crm_operations WHERE id=?').get(before.id).booking_details, null);
  assert.equal(f.events.size, 1);
  await f.crm.reconcileOperation({ operationId: before.id });
  assert.equal(f.events.size, 1);
  assert.equal((await f.crm.uncertainOperations()).length, 0);
});

test('missing-after-timeout create retries the same deterministic ID, while Meet provisioning stays pending', async (t) => {
  const f = await fixture(t);
  const originalCreate = f.calendar.createEvent;
  let first = true;
  f.calendar.createEvent = async (args) => { if (first) { first = false; f.calls.push(['create', args.id]); throw new Error('request timed out before provider commit'); } return originalCreate(args); };
  const request = inputs('booking', bookingDetails(start));
  assert.equal((await f.act(request)).status, 'pending');
  const operation = f.sqlite.prepare("SELECT id FROM crm_operations WHERE action='booking'").get();
  const retried = await f.crm.reconcileOperation({ operationId: operation.id });
  assert.equal(retried.result.status, 'done');
  assert.equal(f.events.size, 1);
  assert.deepEqual(f.calls.filter(([name]) => name === 'create').map(([, id]) => id), [operation.id.replaceAll('-', ''), operation.id.replaceAll('-', '')]);

  f.calendar.createEvent = async ({ id, start: from, end: to }) => {
    f.calls.push(['create', id]);
    f.events.set(id, { id, status: 'confirmed', start: { dateTime: from }, end: { dateTime: to }, meetLink: null, conferenceStatus: 'pending' });
    throw new Error('Meet is still provisioning');
  };
  const delayed = inputs('booking', bookingDetails(start + 2 * H, { email: 'second@example.invalid' }));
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
  await f.db.createSession({ id: sessionId, now: f.clock(), expiresAt: f.clock() + H, ownerHash, state: { consent: { age18: true, termsAccepted: true, privacyAccepted: true, acceptedAction: 'lets_explore', termsVersion: CONSENT_VERSION, privacyVersion: CONSENT_VERSION } } });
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
  const booking = await f.act(inputs('booking', bookingDetails(start)));
  assert.equal(booking.status, 'done');
  await f.db.setControl('receptionist_availability_enabled', 'false', f.clock());
  await assert.rejects(f.crm.availability({ fromUtc: start, toUtc: start + H }), { status: 503 });
  const secondBooking = inputs('booking', bookingDetails(start + 2 * H, { email: 'second@example.invalid' }));
  await assert.rejects(f.preview(secondBooking), { status: 503 });
  const cancel = inputs('cancel', { appointmentId: booking.appointmentId, revision: 1 });
  assert.equal((await f.act(cancel)).status, 'done');

  await f.db.setControl('receptionist_availability_enabled', 'true', f.clock());
  await f.db.setControl('receptionist_booking_enabled', 'false', f.clock());
  await assert.rejects(f.preview(secondBooking), { status: 503 });
  await f.db.setControl('receptionist_booking_enabled', 'true', f.clock());
  await f.db.setControl('receptionist_changes_enabled', 'false', f.clock());
  await assert.rejects(f.preview(inputs('cancel', { appointmentId: booking.appointmentId, revision: 2 })), { status: 503 });

  await f.db.setControl('receptionist_changes_enabled', 'true', f.clock());
  await f.db.setControl('google_writes_enabled', 'false', f.clock());
  const guarded = secondBooking;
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
  assert.match(delivered[0].text, /Visitor sessions: \d+/);
  assert.match(delivered[0].text, /Text interactions: \d+/);
  assert.match(delivered[0].text, /Voice sessions: \d+/);
  assert.match(delivered[0].text, /Estimated internal AI cost: \$\d+\.\d{4} USD/);
  assert.equal(delivered[0].text.includes(inquiry.summary), false);
});

test('appointment recovery is generic, stored-email-only, one-use, expiring and appointment-scoped', async (t) => {
  const f = await fixture(t);
  const appointmentId = await f.book();
  await f.db.setControl('receptionist_appointment_recovery_enabled', 'true', f.clock());
  f.config.email.recoverySecret = 'synthetic-recovery-secret-at-least-32-bytes';
  const sent = [];
  const email = createEmailService({
    config: f.config,
    clock: f.clock,
    fetchImpl: async (_url, options) => { sent.push(JSON.parse(options.body)); return Response.json({ id: `mock-${sent.length}` }); }
  });
  const recovery = createAppointmentRecoveryService({ db: f.db, config: f.config, email, crm: f.crm, clientKey: () => 'unused', clock: f.clock });
  assert.equal(await recovery.eligibleToIssue(), true);
  await f.db.setControl('receptionist_appointment_recovery_enabled', 'false', f.clock());
  assert.equal(await recovery.eligibleToIssue(), false);
  await f.db.setControl('receptionist_appointment_recovery_enabled', 'true', f.clock());
  const client = '198.51.100.23';
  const notMatched = await recovery.requestCode({ body: { reference: appointmentId, email: 'other@example.invalid', locale: 'en' }, client });
  const requested = await recovery.requestCode({ body: { reference: appointmentId, email: address, locale: 'en' }, client });
  assert.deepEqual(notMatched.message, requested.message);
  assert.equal(notMatched.ok, true);
  assert.equal(typeof notMatched.challengeId, 'string');
  assert.notEqual(notMatched.challengeId, requested.challengeId);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM appointment_recovery_challenges').get().total, 1);

  const pendingChallenge = f.sqlite.prepare('SELECT code_hash,encrypted_code FROM appointment_recovery_challenges WHERE id=?').get(requested.challengeId);
  assert.ok(pendingChallenge.encrypted_code);
  await email.processQueued({ db: f.db, now: f.clock() });
  const verificationMail = sent.find((message) => /verification code/i.test(message.subject));
  assert.ok(verificationMail);
  assert.deepEqual(verificationMail.to, [address]);
  const firstCode = verificationMail.text.match(/(?:code is:|verification code:?)\s*(\d{6})/i)?.[1];
  assert.match(firstCode || '', /^\d{6}$/);
  const storedJob = f.sqlite.prepare("SELECT body,to_email FROM email_jobs WHERE recovery_challenge_id=?").get(requested.challengeId);
  assert.equal(storedJob.body, '');
  assert.equal(storedJob.to_email, address);
  const challenge = f.sqlite.prepare('SELECT code_hash,encrypted_code,attempts FROM appointment_recovery_challenges WHERE id=?').get(requested.challengeId);
  assert.doesNotMatch(JSON.stringify(challenge), new RegExp(firstCode));
  assert.equal(challenge.encrypted_code, null);

  const wrongCode = firstCode === '000000' ? '000001' : '000000';
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const wrong = await recovery.verify({ body: { reference: appointmentId, challengeId: requested.challengeId, code: wrongCode }, client });
    assert.deepEqual(wrong, { ok: true, verified: false });
  }
  const locked = f.sqlite.prepare('SELECT attempts,encrypted_code FROM appointment_recovery_challenges WHERE id=?').get(requested.challengeId);
  assert.equal(locked.attempts, 5);
  assert.equal(locked.encrypted_code, null);
  assert.deepEqual(await recovery.verify({ body: { reference: appointmentId, challengeId: requested.challengeId, code: firstCode }, client }), { ok: true, verified: false });

  const secondRequest = await recovery.requestCode({ body: { reference: appointmentId, email: address, locale: 'en' }, client });
  await email.processQueued({ db: f.db, now: f.clock() });
  const secondMail = sent.filter((message) => /verification code/i.test(message.subject)).at(-1);
  assert.ok(secondMail);
  assert.deepEqual(secondMail.to, [address]);
  const secondCode = secondMail.text.match(/(?:code is:|verification code:?)\s*(\d{6})/i)?.[1];
  assert.match(secondCode || '', /^\d{6}$/);
  const verified = await recovery.verify({ body: { reference: appointmentId, challengeId: secondRequest.challengeId, code: secondCode }, client });
  assert.equal(verified.verified, true);
  assert.equal(verified.appointment.id, appointmentId);
  assert.equal(Object.hasOwn(verified.appointment, 'inquiryId'), false);
  assert.ok(verified.expiresAt > f.clock() && verified.expiresAt <= f.clock() + 15 * 60_000);
  assert.deepEqual(await recovery.verify({ body: { reference: appointmentId, challengeId: secondRequest.challengeId, code: secondCode }, client }), { ok: true, verified: false });

  const expiring = await recovery.requestCode({ body: { reference: appointmentId, email: address }, client });
  f.advance(10 * 60_000 + 1);
  assert.deepEqual(await recovery.verify({ body: { reference: appointmentId, challengeId: expiring.challengeId, code: '123456' }, client }), { ok: true, verified: false });

  await assert.rejects(f.crm.prepareRecovered({ capability: verified.capability, action: 'cancel', requestKey: 'recovery-other-target', details: { appointmentId: '00000000-0000-0000-0000-000000000000', revision: 1 } }), { status: 403 });
  const details = { appointmentId, revision: 1 };
  const requestKey = 'recovery-cancel-1';
  const prepared = await f.crm.prepareRecovered({ capability: verified.capability, action: 'cancel', requestKey, details });
  assert.equal(prepared.action, 'cancel');
  assert.equal(f.calls.filter(([action]) => action === 'cancel').length, 0);
  await assert.rejects(f.crm.executeRecovered({ capability: verified.capability, action: 'cancel', requestKey, details }), { status: 403 });
  const cancelled = await f.crm.executeRecovered({ capability: verified.capability, action: 'cancel', requestKey, details, confirmationToken: prepared.confirmationToken });
  assert.equal(cancelled.status, 'done');
  assert.equal(f.calls.filter(([action]) => action === 'cancel').length, 1);
  assert.equal((await f.crm.recoveredAppointment({ capability: verified.capability })).status, 'cancelled');
  const bookingRow = await f.db.getBookingForOwner(appointmentId, 'owner-a');
  await f.crm.withdraw({ owner: 'owner-a', body: { sessionId: 'session-a', contactId: bookingRow.contact_id, scopes: ['transactional_email'] } });
  assert.ok(f.sqlite.prepare('SELECT expires_at FROM appointment_recovery_capabilities WHERE token_hash=?').get(await sha256Hex(verified.capability)).expires_at > f.clock());
  await assert.rejects(f.crm.recoveredAppointment({ capability: verified.capability }), { status: 403 });
  f.advance(15 * 60_000 + 1);
  await assert.rejects(f.crm.recoveredAppointment({ capability: verified.capability }), { status: 403 });
  await f.db.cleanup({ now: f.clock(), rateWindowMs: 600_000 });
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM appointment_recovery_capabilities').get().total, 0);
  assert.equal(f.sqlite.prepare('SELECT encrypted_code FROM appointment_recovery_challenges WHERE id=?').get(secondRequest.challengeId).encrypted_code, null);

});

test('any consenting visitor can receive the sequenced Resend calendar-invitation channel without an allowlist', async (t) => {
  const f = await fixture(t);
  const appointmentId = await f.book();
  const payloads = [];
  let earlyWebhook = null;
  let email;
  email = createEmailService({
    config: f.config,
    clock: f.clock,
    fetchImpl: async (_url, options) => {
      const payload = JSON.parse(options.body);
      payloads.push(payload);
      const providerId = `provider-${payloads.length}`;
      if (payload.attachments?.length && !earlyWebhook) {
        earlyWebhook = await email.recordEvent({
          db: f.db,
          event: { type: 'email.delivered', data: { email_id: providerId } },
          svixId: 'svix-delivered-early', now: f.clock()
        });
      }
      return Response.json({ id: providerId });
    }
  });
  const initial = await email.processQueued({ db: f.db, now: f.clock() });
  assert.equal(initial.every((item) => item.status === 'accepted'), true);
  let invitation = payloads.find((item) => item.to[0] === address && item.attachments?.[0]);
  assert.ok(invitation.attachments?.[0]);
  assert.deepEqual(earlyWebhook, { applied: true, duplicate: false, type: 'email.delivered', emailId: `provider-${payloads.indexOf(invitation) + 1}` });
  let calendar = atob(invitation.attachments[0].content);
  assert.match(calendar, /METHOD:REQUEST/);
  assert.match(calendar, /SEQUENCE:0/);
  const uid = calendar.match(/UID:[^\r\n]+/)[0];
  const visitorProviderId = `provider-${payloads.indexOf(invitation) + 1}`;
  const accepted = f.sqlite.prepare("SELECT status,accepted_at,delivered_at,provider_message_id FROM email_jobs WHERE kind='appointment_confirmation'").get();
  assert.equal(accepted.status, 'delivered');
  assert.ok(accepted.accepted_at);
  assert.ok(accepted.delivered_at);
  assert.equal(accepted.provider_message_id, visitorProviderId);
  const webhook = { type: 'email.delivered', data: { email_id: accepted.provider_message_id } };
  assert.deepEqual(await email.recordEvent({ db: f.db, event: webhook, svixId: 'svix-delivered-early', now: f.clock() }), { applied: false, duplicate: true, type: 'email.delivered', emailId: visitorProviderId });
  assert.deepEqual(await email.recordEvent({ db: f.db, event: webhook, svixId: 'svix-delivered-repeat', now: f.clock() }), { applied: true, duplicate: false, type: 'email.delivered', emailId: visitorProviderId });
  assert.equal(f.sqlite.prepare("SELECT status FROM email_jobs WHERE kind='appointment_confirmation'").get().status, 'delivered');

  await f.act(inputs('reschedule', { appointmentId, revision: 1, ...period(start + H) }));
  await email.processQueued({ db: f.db, now: f.clock() });
  invitation = payloads.filter((item) => item.to[0] === address && item.attachments?.[0]).at(-1);
  calendar = atob(invitation.attachments[0].content);
  assert.match(calendar, /METHOD:REQUEST/);
  assert.match(calendar, /SEQUENCE:1/);
  assert.equal(calendar.match(/UID:[^\r\n]+/)[0], uid);
  assert.match(calendar, /DTSTART:20261209T160000Z/);

  await f.act(inputs('cancel', { appointmentId, revision: 2 }));
  await email.processQueued({ db: f.db, now: f.clock() });
  invitation = payloads.filter((item) => item.to[0] === address && item.attachments?.[0]).at(-1);
  calendar = atob(invitation.attachments[0].content);
  assert.match(calendar, /METHOD:CANCEL/);
  assert.match(calendar, /STATUS:CANCELLED/);
  assert.match(calendar, /SEQUENCE:2/);
  assert.equal(calendar.match(/UID:[^\r\n]+/)[0], uid);
  assert.equal(invitation.to[0], address);
  assert.match(invitation.text, new RegExp(appointmentId));
  assert.equal(JSON.stringify(payloads.filter((item) => item.to[0] === f.config.email.internalTo)).includes(inquiry.summary), false);
});

test('uncertain or stale email sends are never automatically retried; 429 responses use bounded backoff', async (t) => {
  const uncertain = await fixture(t);
  await uncertain.book();
  let networkCalls = 0;
  const timeoutEmail = createEmailService({ config: uncertain.config, clock: uncertain.clock, fetchImpl: async () => { networkCalls += 1; throw new Error('synthetic timeout'); } });
  const timeoutResult = await timeoutEmail.processQueued({ db: uncertain.db, now: uncertain.clock() });
  assert.ok(timeoutResult.length > 0);
  assert.equal(timeoutResult.every((row) => row.status === 'uncertain'), true);
  const callsAfterTimeout = networkCalls;
  assert.deepEqual(await timeoutEmail.processQueued({ db: uncertain.db, now: uncertain.clock() }), []);
  assert.equal(networkCalls, callsAfterTimeout);
  const stale = await uncertain.db.addEmailJob({ id: 'stale-job-00000001', kind: 'inquiry_acknowledgement', toEmail: address, subject: '', body: '', dedupeKey: 'stale-job-key', maxAttempts: 3, now: uncertain.clock() });
  await uncertain.db.claimEmailJob({ id: stale.id, now: uncertain.clock() });
  await uncertain.db.resetStaleEmailJobs({ before: uncertain.clock() + 1, now: uncertain.clock() + 1 });
  assert.equal((await uncertain.db.getEmailJob(stale.id)).status, 'uncertain');
  assert.equal((await uncertain.db.listDueEmailJobs({ now: uncertain.clock() + 100_000 })).some((job) => job.id === stale.id), false);

  const retry = await fixture(t);
  await retry.book();
  retry.config.email.retryBaseMs = 1000;
  retry.sqlite.exec("UPDATE email_jobs SET status='cancelled' WHERE kind!='appointment_confirmation'");
  let retryCalls = 0;
  const retryEmail = createEmailService({ config: retry.config, clock: retry.clock, fetchImpl: async () => { retryCalls += 1; return Response.json({ name: 'daily_quota_exceeded' }, { status: 429 }); } });
  assert.equal((await retryEmail.processQueued({ db: retry.db, now: retry.clock() }))[0].status, 'queued');
  retry.advance(1000);
  assert.equal((await retryEmail.processQueued({ db: retry.db, now: retry.clock() }))[0].status, 'queued');
  retry.advance(2000);
  assert.equal((await retryEmail.processQueued({ db: retry.db, now: retry.clock() }))[0].status, 'dead_letter');
  assert.equal(retryCalls, 3);
  assert.equal(retry.sqlite.prepare("SELECT status FROM email_jobs WHERE kind='appointment_confirmation'").get().status, 'dead_letter');
  assert.deepEqual(await retryEmail.processQueued({ db: retry.db, now: retry.clock() }), []);
});

test('controlled Worker queue test is owner-only, one-job, idempotent and independent of scheduled sending', async (t) => {
  const f = await fixture(t);
  f.config.email.sendEnabled = false;
  f.config.email.queueTestEnabled = true;
  f.config.email.queueTestToken = 'synthetic-one-time-test-token';
  const sent = [];
  const email = createEmailService({
    config: f.config,
    clock: f.clock,
    fetchImpl: async (_url, options) => {
      sent.push({ payload: JSON.parse(options.body), idempotencyKey: options.headers['Idempotency-Key'] });
      return Response.json({ id: 'worker-queue-test-provider-id' });
    }
  });
  const router = createRouter();
  registerAdminRoutes(router, { db: f.db, config: f.config, email });
  const invoke = async (method, path, body, authorization = '') => {
    const url = new URL(path, 'http://localhost');
    const match = router.match(method, url.pathname);
    return match.handler({
      request: new Request(url, {
        method,
        headers: authorization ? { authorization, 'content-type': 'application/json' } : {},
        body: body === undefined ? undefined : JSON.stringify(body)
      }),
      params: match.params,
      url
    });
  };

  await assert.rejects(invoke('POST', '/api/admin/email/queue-test', { confirm: 'send-one-test' }), { status: 403 });
  await assert.rejects(invoke('POST', '/api/admin/email/queue-test', { confirm: 'send-one-test' }, 'Bearer wrong-token'), { status: 403 });
  await assert.rejects(invoke('POST', '/api/admin/email/queue-test', { confirm: 'wrong' }, `Bearer ${f.config.email.queueTestToken}`), { status: 400 });
  assert.equal(sent.length, 0);

  const result = await (await invoke(
    'POST',
    '/api/admin/email/queue-test',
    { confirm: 'send-one-test' },
    `Bearer ${f.config.email.queueTestToken}`
  )).json();
  assert.equal(result.test.status, 'accepted');
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].payload.to, [f.config.email.internalTo]);
  assert.equal(sent[0].payload.subject, 'Nupa Worker queue delivery test');
  assert.match(sent[0].payload.text, /one-time message verifies/i);
  assert.equal(sent[0].idempotencyKey, 'owner-worker-queue-test-v1');

  const repeated = await email.processQueueTest({ db: f.db, now: f.clock() });
  assert.equal(repeated.status, 'accepted');
  assert.equal(sent.length, 1);
  const stored = f.sqlite.prepare("SELECT kind,to_email,subject,body,status,attempts,max_attempts FROM email_jobs WHERE kind='worker_queue_test'").get();
  assert.equal(stored.kind, 'worker_queue_test');
  assert.equal(stored.to_email, f.config.email.internalTo);
  assert.equal(stored.subject, '');
  assert.equal(stored.body, '');
  assert.equal(stored.status, 'accepted');
  assert.equal(stored.attempts, 1);
  assert.equal(stored.max_attempts, 1);

  await email.recordEvent({
    db: f.db,
    event: { type: 'email.delivered', data: { email_id: 'worker-queue-test-provider-id' } },
    svixId: 'worker-queue-test-delivered',
    now: f.clock()
  });
  const status = await (await invoke(
    'GET',
    '/api/admin/email/queue-test',
    undefined,
    `Bearer ${f.config.email.queueTestToken}`
  )).json();
  assert.deepEqual(status.test, { status: 'delivered', attempts: 1, accepted: true, delivered: true });
  assert.ok((await f.db.listAudit(20)).some((item) => item.action === 'email.queue_test'));
});

test('admin receptionist APIs protect inquiry data and support filters, preferences, health and preview-only privacy', async (t) => {
  const f = await fixture(t);
  const appointmentId = await f.book();
  const inquiryId = f.sqlite.prepare('SELECT inquiry_id FROM bookings WHERE id=?').get(appointmentId).inquiry_id;
  const move = inputs('reschedule', { appointmentId, revision: 1, ...period(start + H) });
  assert.equal((await f.act(move)).status, 'done');

  const router = createRouter();
  const config = {
    ...f.config,
    google: { clientId: 'synthetic-client', clientSecret: 'not-a-real-secret', refreshToken: 'synthetic-token', calendarId: 'primary', calendarScopes: ['https://www.googleapis.com/auth/calendar.events'], oauthMode: 'external-testing', spreadsheetId: '', crmSheetsSyncEnabled: false }
  };
  let googleHealthProbes = 0;
  const google = {
    ...f.google,
    status: async () => { googleHealthProbes += 1; throw new Error('active Google probing is not allowed in this health test'); },
    statusSnapshot: async () => ({
      checked: true,
      checkedAt: Date.now(),
      ageMs: 0,
      token: { ok: true, scopes: config.google.calendarScopes },
      calendarAuthorization: { ok: true, requiredScopes: config.google.calendarScopes, missingScopes: [] },
      calendar: { ok: true, availabilityCheck: 'passed' },
      sheets: { ok: false, error: 'SHEETS_NOT_CONFIGURED' }
    })
  };
  const adminEmail = createEmailService({ config, clock: f.clock, fetchImpl: async () => Response.json({ id: 'admin-preview-only' }) });
  const recoveryStats = { statistics: async () => ({ challenges_24h: 1, consumed_24h: 1, locked_24h: 0, active_challenges: 0, active_capabilities: 1 }) };
  registerAdminRoutes(router, { db: f.db, config, google, crm: f.crm, email: adminEmail, recovery: recoveryStats });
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
  assert.equal(overview.source, 'D1 aggregate records');
  assert.equal(typeof overview.operations.email.queued, 'number');
  assert.equal(typeof overview.operations.calendar.uncertain, 'number');
  assert.doesNotMatch(JSON.stringify(overview), /visitor@example\.invalid|Synthetic Visitor|Discuss a portfolio project/);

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
  assert.match(notifications.templatePreviews['en:appointment_confirmation'].text, /appointment with Nour is confirmed/i);
  assert.match(notifications.templatePreviews['fr:appointment_confirmation'].text, /rendez-vous/i);
  assert.equal(notifications.templates.some((item) => item.id === 'appointment_recovery_verification'), true);
  await assert.rejects(invoke('PATCH', '/api/admin/receptionist/notifications', { remindersEnabled: false, activitySummaryFrequency: 'monthly' }), { status: 400 });
  const validPrefs = validateNotificationPreferences({ remindersEnabled: false, activitySummaryFrequency: 'weekly', activitySummaryDay: 2, activitySummaryTime: '09:10' });
  const saved = await (await invoke('PATCH', '/api/admin/receptionist/notifications', validPrefs)).json();
  assert.equal(saved.preferences.activitySummaryFrequency, 'weekly');
  assert.equal(saved.deliveryEnabled, true); // still only a config report; no message was sent.
  const recoveryView = await (await invoke('GET', '/api/admin/receptionist/recovery')).json();
  assert.equal(recoveryView.statistics.active_capabilities, 1);
  const emailLog = await (await invoke('GET', '/api/admin/email')).json();
  assert.equal(JSON.stringify(emailLog.jobs).includes(address), false);
  assert.equal(emailLog.jobs.some((job) => Object.hasOwn(job, 'provider_accepted')), true);

  const health = await (await invoke('GET', '/api/admin/receptionist/health')).json();
  assert.equal(health.integrations.googleOAuth.state, 'operational');
  assert.equal(health.integrations.calendar.state, 'operational');
  assert.equal(health.integrations.resend.deliveryEnabled, true);
  assert.equal(googleHealthProbes, 0);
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
  const unavailable = receptionistIntegrationHealth({ config, flags, googleStatus: { checked: true, checkedAt: Date.now(), ageMs: 0, token: { ok: false, error: 'GOOGLE_AUTH_REQUIRED' }, calendarAuthorization: { ok: false }, calendar: { ok: false } }, d1Operational: true });
  assert.equal(unavailable.googleOAuth.state, 'authorization_expired');
  assert.equal(unavailable.calendar.state, 'authorization_expired');
  assert.equal(unavailable.resend.state, 'disabled');
  const missing = receptionistIntegrationHealth({ config, flags, googleStatus: { checked: true, checkedAt: Date.now(), ageMs: 0, token: { ok: true, scopes: [] }, calendarAuthorization: { ok: false, requiredScopes: ['calendar.events'], missingScopes: ['calendar.events'] }, calendar: { ok: false } }, d1Operational: false });
  assert.equal(missing.calendar.state, 'missing_permission');
  assert.equal(missing.d1.state, 'unavailable');
  const disabled = receptionistIntegrationHealth({ config, flags: { ...flags, receptionist_availability_enabled: false }, googleStatus: null, d1Operational: true });
  assert.equal(disabled.calendar.state, 'disabled');
  const unverified = receptionistIntegrationHealth({ config, flags, googleStatus: { checked: true, checkedAt: Date.now(), ageMs: 0, token: { ok: false, error: 'TOKEN_ERROR' }, calendarAuthorization: { ok: false }, calendar: { ok: false } }, d1Operational: true });
  assert.equal(unverified.googleOAuth.state, 'unavailable');
  assert.equal(unverified.googleOAuth.refreshTokenHealth, 'unverified');
  const stale = receptionistIntegrationHealth({
    config: { ...config, google: { ...config.google, spreadsheetId: 'synthetic-sheet', crmSheetsSyncEnabled: true } },
    flags,
    googleStatus: {
      checked: true, ageMs: 60_001, checkedAt: Date.now() - 60_001,
      token: { ok: true, scopes: ['calendar.events'] },
      calendarAuthorization: { ok: true, requiredScopes: ['calendar.events'], missingScopes: [] },
      calendar: { ok: true, availabilityCheck: 'passed' },
      sheets: { ok: true }
    },
    d1Operational: true
  });
  assert.equal(stale.googleOAuth.state, 'unverified');
  assert.equal(stale.googleOAuth.authorized, 'unverified');
  assert.deepEqual(stale.googleOAuth.grantedScopes, []);
  assert.equal(stale.calendar.state, 'unverified');
  assert.equal(stale.calendar.availabilityCheck, 'not run');
  assert.equal(stale.googleSheets.state, 'unverified');
});
