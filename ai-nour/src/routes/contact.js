import { generateOwnerToken, requireOwnerHash, sha256Hex } from '../auth/secure.js';
import { badRequest, forbidden, tooMany, unavailable } from '../http/errors.js';
import { json, readJson } from '../http/json.js';
import { createSessionForOwner, sessionView } from '../sessions/manager.js';
import { CONSENT_VERSION, normalizeContactConsent, sessionHasCurrentContactConsent } from '../privacy/consent.js';
import { object } from '../services/receptionist-policy.js';

export function registerContactRoutes(router, { db, config, crm, clientKey, email }, { isAllowedOrigin }) {
  function requirePublicContact(request) {
    if (!config.publicContactEnabled) throw unavailable('Direct contact workflows are disabled');
    if (!isAllowedOrigin?.(request.headers.get('origin'))) throw forbidden('This contact origin is not allowed');
  }

  async function rateLimit(request, group, owner = null) {
    const client = await sha256Hex(clientKey(request));
    const limit = group === 'session'
      ? (config.limits.ownerRateLimit || 8)
      : group === 'action' ? 12 : 30;
    const globalLimit = group === 'session'
      ? (config.limits.globalOwnerRateLimit || 60)
      : limit * 10;
    const buckets = [
      [`global`, globalLimit],
      [`client:${client}`, group === 'session' ? limit : limit * 2],
      ...(owner ? [[`owner:${owner}`, limit]] : [])
    ];
    for (const [key, maximum] of buckets) {
      const result = await db.checkRateLimit({
        bucket: `public-contact:${group}:${key}`,
        limit: maximum,
        windowMs: config.limits.rateLimitWindowMs,
        now: Date.now()
      });
      if (!result.allowed) throw tooMany('Too many contact requests');
    }
  }

  async function requireContactSession(owner, sessionId, { requiresConsent = false } = {}) {
    if (typeof sessionId !== 'string' || sessionId.length < 8 || sessionId.length > 80) {
      throw badRequest('A contact session is required');
    }
    const session = await db.getSessionForOwner(sessionId, owner, Date.now());
    if (!session || session.state?.contactFlow !== true
      || (requiresConsent && !sessionHasCurrentContactConsent(session))) {
      throw forbidden('A current, authorized contact session is required');
    }
    return session;
  }

  async function recordContactSubmission(session, body) {
    object(body, ['sessionId', 'action', 'requestKey', 'details']);
    if (!['inquiry', 'booking'].includes(body.action) || body.details?.submissionAccepted !== true) {
      throw badRequest('Sending the form authorizes use of these details to handle this request', 'CONTACT_AUTHORIZATION_REQUIRED');
    }
    const now = Date.now();
    const contactConsent = normalizeContactConsent({
      contactProcessingAccepted: true,
      acceptedAction: 'contact',
      privacyVersion: CONSENT_VERSION,
      acceptedAt: now
    }, now);
    const state = { ...(session.state || {}), contactConsent };
    await db.updateSession({
      id: session.id,
      summary: session.summary,
      state,
      turnCount: session.turnCount,
      now,
      expiresAt: session.expiresAt
    });
    return state;
  }

  router.post('/api/contact/session', async ({ request }) => {
    requirePublicContact(request);
    await rateLimit(request, 'session');
    const body = object(await readJson(request, 4096), ['locale']);
    const now = Date.now();
    const ownerToken = generateOwnerToken(32);
    const ownerHash = await sha256Hex(ownerToken);
    const session = await createSessionForOwner({
      db,
      ownerHash,
      locale: body.locale === 'fr' || body.locale === 'en' ? body.locale : 'auto',
      state: { contactFlow: true },
      now,
      ttlMs: config.limits.sessionTtlMs
    });
    return json({ ownerToken, session: sessionView(session, []) }, 201);
  });

  function contactRoute(group, handler, { queueEmail = false, requiresConsent = group === 'action', recordSubmission = false } = {}) {
    return async ({ request, ctx }) => {
      requirePublicContact(request);
      const owner = await requireOwnerHash(request);
      await rateLimit(request, group, owner);
      const body = await readJson(request, 8192);
      const session = await requireContactSession(owner, body?.sessionId, { requiresConsent });
      let crmBody = body;
      if (recordSubmission) {
        const state = await recordContactSubmission(session, body);
        session.state = state;
        crmBody = { ...body, details: { ...body.details } };
        delete crmBody.details.submissionAccepted;
      }
      const result = await handler({ owner, body: crmBody });
      if (queueEmail && result.status === 'done' && !result.duplicate
        && ctx?.waitUntil && email && config.appEnv !== 'production') {
        ctx.waitUntil(email.processQueued({ db }).catch(() => {}));
      }
      return json(result, result.status === 'pending' ? 202 : 200);
    };
  }

  router.post('/api/contact/availability', contactRoute('read', async ({ body }) => {
    const input = object(body, ['sessionId', 'fromUtc', 'toUtc']);
    return crm.availability({ fromUtc: input.fromUtc, toUtc: input.toUtc });
  }));
  router.post('/api/contact/appointments', contactRoute('read', async ({ owner, body }) => {
    object(body, ['sessionId']);
    return { appointments: await crm.listAppointments(owner) };
  }, { requiresConsent: true }));
  router.post('/api/contact/confirmations', contactRoute('action', ({ owner, body }) => crm.prepare({ owner, body }), {
    requiresConsent: false,
    recordSubmission: true
  }));
  router.post('/api/contact/confirmations/revoke', contactRoute('action', ({ owner, body }) => crm.revoke({ owner, body })));
  router.post('/api/contact/actions', contactRoute('action', ({ owner, body }) => crm.execute({ owner, body }), { queueEmail: true }));
  router.post('/api/contact/actions/status', contactRoute('read', ({ owner, body }) => crm.status({ owner, body }), { requiresConsent: true }));
}
