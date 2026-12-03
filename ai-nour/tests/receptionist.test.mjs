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
import { sha256Hex } from '../src/auth/secure.js';

const H = 3_600_000;
const start = Date.UTC(2026, 11, 9, 15); // Wednesday, 10 AM in Toronto.
const address = 'visitor@example.invalid';
const inquiry = { fullName: 'Synthetic Visitor', email: address, summary: 'Discuss a portfolio project', inquiryType: 'consulting', consent: { store: true, contact: true, transactional_email: true, followup: false } };
const period = (startUtc) => ({ startUtc, endUtc: startUtc + 20 * 60_000 });
const inputs = (action, details, sessionId = 'session-a', requestKey = crypto.randomUUID()) => ({ action, details, sessionId, requestKey });
const flags = { google_writes_enabled: true };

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
  let now = start - 48 * H;
  const clock = () => now;
  const calls = [];
  const calendar = {
    freeBusy: async () => [],
    createEvent: async ({ id, start: from, end: to }) => { calls.push('create'); return { id, start: { dateTime: from }, end: { dateTime: to }, meetLink: 'https://meet.google.com/abc-defg-hij' }; },
    reschedule: async (id, from, to) => { calls.push('reschedule'); return { id, start: { dateTime: from }, end: { dateTime: to } }; },
    cancel: async () => { calls.push('cancel'); return true; }
  };
  const config = { appEnv: 'development', crmWritesEnabled: true, publicAccess: true, adminEnabled: true, adminToken: 'local-test-admin-token', limits: { rateLimitWindowMs: 600_000 }, email: { provider: 'resend', maxAttempts: 3, sendEnabled: true, approvedVisitors: [address], internalTo: 'operator@example.invalid', resendApiKey: 'synthetic', resendFrom: 'no-reply@example.invalid' } };
  const google = { configured: true, calendar };
  const crm = createCrmService({ db, config, google, clock });
  for (const [id, ownerHash] of [['session-a', 'owner-a'], ['session-a2', 'owner-a'], ['session-b', 'owner-b']]) await db.createSession({ id, ownerHash, now, expiresAt: now + 100 * H, state: { consent: { age18: true, termsVersion: CONSENT_VERSION, privacyVersion: CONSENT_VERSION, acceptedAt: now } } });
  const preview = (body, owner = 'owner-a') => crm.prepare({ owner, body });
  const finish = (body, confirmationToken, owner = 'owner-a') => crm.execute({ owner, body: { ...body, confirmationToken }, flags });
  const act = async (body, owner) => finish(body, (await preview(body, owner)).confirmationToken, owner);
  const add = async (owner = 'owner-a') => (await act(inputs('inquiry', inquiry, owner === 'owner-a' ? 'session-a' : 'session-b'), owner)).inquiryId;
  const book = async () => (await act(inputs('booking', { inquiryId: await add(), ...period(start) }))).appointmentId;
  return { db, sqlite, calendar, google, calls, crm, config, clock, advance: (ms) => { now += ms; }, preview, finish, act, add, book };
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

test('different overlapping and buffered slots contend atomically across owners', async (t) => {
  const f = await fixture(t);
  const a = await f.add();
  const b = await f.add('owner-b');
  const result = await Promise.allSettled([f.act(inputs('booking', { inquiryId: a, ...period(start) })), f.act(inputs('booking', { inquiryId: b, ...period(start + 10 * 60_000) }, 'session-b'), 'owner-b')]);
  assert.equal(result.filter((r) => r.status === 'fulfilled' && r.value.status === 'done').length, 1);
  assert.deepEqual(f.calls, ['create']);
  const owner = result[0].status === 'fulfilled' ? 'owner-b' : 'owner-a';
  const losingInquiry = owner === 'owner-b' ? b : a;
  const session = owner === 'owner-b' ? 'session-b' : 'session-a';
  await assert.rejects(f.act(inputs('booking', { inquiryId: losingInquiry, ...period(start + 30 * 60_000) }, session), owner), { status: 409 });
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
  assert.deepEqual(f.calls, ['create']);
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
  assert.deepEqual(f.calls, ['create', 'reschedule', 'cancel']);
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
  assert.deepEqual(f.calls, ['create']);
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
