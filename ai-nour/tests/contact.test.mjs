import test from 'node:test';
import assert from 'node:assert/strict';
import { createRouter } from '../src/http/router.js';
import { registerContactRoutes } from '../src/routes/contact.js';
import { sha256Hex } from '../src/auth/secure.js';
import { CONSENT_VERSION } from '../src/privacy/consent.js';

const origin = 'https://nourchkair.com';

function fixture({ enabled = true, originAllowed = true } = {}) {
  const sessions = new Map();
  const calls = [];
  const db = {
    checkRateLimit: async () => ({ allowed: true }),
    createSession: async (session) => {
      const value = { ...session, summary: '', turnCount: 0, createdAt: session.now, updatedAt: session.now };
      sessions.set(session.id, value);
      return value;
    },
    updateSession: async ({ id, state, now, ...rest }) => {
      const current = sessions.get(id);
      const value = { ...current, ...rest, state, updatedAt: now };
      sessions.set(id, value);
      return value;
    },
    getSessionForOwner: async (id, ownerHash, now) => {
      const session = sessions.get(id);
      return session?.ownerHash === ownerHash && session.expiresAt > now ? session : null;
    }
  };
  const crm = {
    availability: async (input) => { calls.push(['availability', input]); return { slots: [] }; },
    listAppointments: async (owner) => { calls.push(['appointments', owner]); return []; },
    prepare: async ({ owner, body }) => { calls.push(['prepare', owner, body]); return { confirmationToken: 'a'.repeat(64) }; },
    revoke: async ({ owner, body }) => { calls.push(['revoke', owner, body]); return { revoked: true }; },
    execute: async ({ owner, body }) => { calls.push(['execute', owner, body]); return { status: 'done', inquiryId: 'inquiry-1' }; },
    status: async ({ owner, body }) => { calls.push(['status', owner, body]); return { status: 'done' }; }
  };
  const config = {
    publicContactEnabled: enabled,
    appEnv: 'test',
    limits: {
      ownerRateLimit: 8,
      globalOwnerRateLimit: 60,
      rateLimitWindowMs: 600_000,
      sessionTtlMs: 7 * 86_400_000
    }
  };
  const router = createRouter();
  registerContactRoutes(router, { db, config, crm, clientKey: () => 'test-client' }, {
    isAllowedOrigin: (value) => originAllowed && value === origin
  });

  async function call(path, { body, ownerToken = 'owner-token-contact-test-00000000', requestOrigin = origin } = {}) {
    const route = router.match('POST', path);
    assert.ok(route, `Missing route ${path}`);
    const request = new Request(`https://api.nourchkair.com${path}`, {
      method: 'POST',
      headers: {
        ...(requestOrigin ? { origin: requestOrigin } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(ownerToken ? { 'x-owner-token': ownerToken } : {})
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    return route.handler({ request, ctx: null });
  }

  return { call, db, sessions, calls, config, crm };
}

test('standalone Contact endpoints are disabled by default and reject unapproved origins', async () => {
  const disabled = fixture({ enabled: false });
  await assert.rejects(disabled.call('/api/contact/session', { body: { locale: 'en' } }), { status: 503 });

  const blockedOrigin = fixture({ originAllowed: false });
  await assert.rejects(blockedOrigin.call('/api/contact/session', { body: { locale: 'en' } }), { status: 403 });
  await assert.rejects(fixture().call('/api/contact/session', {
    body: { locale: 'en' }, requestOrigin: ''
  }), { status: 403 });
});

test('public Contact sessions are purpose-scoped and allow non-personal availability before submission', async () => {
  const f = fixture();

  const response = await f.call('/api/contact/session', { body: { locale: 'fr' }, ownerToken: '' });
  assert.equal(response.status, 201);
  const created = await response.json();
  assert.equal(typeof created.ownerToken, 'string');
  const session = f.sessions.get(created.session.id);
  assert.equal(session.ownerHash, await sha256Hex(created.ownerToken));
  assert.equal(session.locale, 'fr');
  assert.equal(session.state.contactFlow, true);
  assert.equal(session.state.contactConsent, undefined);

  const availability = await f.call('/api/contact/availability', {
    ownerToken: created.ownerToken,
    body: { sessionId: created.session.id, fromUtc: Date.now(), toUtc: Date.now() + 86_400_000 }
  });
  assert.equal(availability.status, 200);

  await assert.rejects(f.call('/api/contact/availability', {
    body: { sessionId: created.session.id, fromUtc: Date.now(), toUtc: Date.now() + 86_400_000 },
    ownerToken: 'different-owner-token-000000000000'
  }), { status: 403 });
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0][0], 'availability');
});

test('Contact availability and message writes delegate to the existing CRM service', async () => {
  const f = fixture();
  const sessionResponse = await f.call('/api/contact/session', { body: { locale: 'en' }, ownerToken: '' });
  const created = await sessionResponse.json();
  const ownerToken = created.ownerToken;
  const common = { sessionId: created.session.id };
  const availability = await f.call('/api/contact/availability', {
    ownerToken, body: { ...common, fromUtc: 1000, toUtc: 2000 }
  });
  assert.deepEqual(await availability.json(), { slots: [] });
  assert.deepEqual(f.calls[0], ['availability', { fromUtc: 1000, toUtc: 2000 }]);

  const details = { fullName: 'Visitor', email: 'visitor@example.com', summary: 'A project idea', inquiryType: 'general', locale: 'en' };
  const unacceptedBody = { ...common, action: 'inquiry', requestKey: 'request-contact-001', details };
  await assert.rejects(f.call('/api/contact/confirmations', { ownerToken, body: unacceptedBody }), { code: 'CONTACT_AUTHORIZATION_REQUIRED' });

  const submissionDetails = { ...details, submissionAccepted: true };
  const prepareBody = { ...common, action: 'inquiry', requestKey: 'request-contact-001', details: submissionDetails };
  const prepared = await f.call('/api/contact/confirmations', { ownerToken, body: prepareBody });
  assert.equal((await prepared.json()).confirmationToken, 'a'.repeat(64));
  assert.deepEqual(f.sessions.get(created.session.id).state.contactConsent, {
    contactProcessingAccepted: true,
    acceptedAction: 'contact',
    privacyVersion: CONSENT_VERSION,
    acceptedAt: f.sessions.get(created.session.id).state.contactConsent.acceptedAt
  });
  assert.equal(f.calls[1][2].details.submissionAccepted, undefined);
  const actionBody = { ...prepareBody, details: { ...details, submissionAccepted: true }, confirmationToken: 'a'.repeat(64) };
  const executed = await f.call('/api/contact/actions', { ownerToken, body: actionBody });
  assert.deepEqual(await executed.json(), { status: 'done', inquiryId: 'inquiry-1' });
  assert.equal(f.calls[1][0], 'prepare');
  assert.equal(f.calls[2][0], 'execute');
  assert.equal(f.calls[1][1], await sha256Hex(ownerToken));
  assert.equal(f.calls[2][2].sessionId, created.session.id);

  const appointments = await f.call('/api/contact/appointments', { ownerToken, body: common });
  assert.deepEqual(await appointments.json(), { appointments: [] });
  assert.equal(f.calls[3][0], 'appointments');
});
