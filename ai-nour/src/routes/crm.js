import { json, readJson } from '../http/json.js';
import { requireOwnerHash, requirePrototypeKey, sha256Hex } from '../auth/secure.js';
import { requireAssistant } from '../controls/flags.js';
import { tooMany } from '../http/errors.js';
import { object } from '../services/receptionist-policy.js';

export function registerCrmRoutes(router, { db, config, crm, clientKey, email, recovery, privacy }) {
  function route(group, handler) {
    return async ({ request, ctx }) => {
      await requirePrototypeKey(request, config, db);
      const owner = await requireOwnerHash(request);
      const client = await sha256Hex(clientKey(request));
      const limit = group === 'action' ? 12 : 30;
      const now = Date.now();
      for (const [key, max] of [[`global`, limit * 10], [`client:${client}`, limit * 2], [`owner:${owner}`, limit]]) {
        const rate = await db.checkRateLimit({ bucket: `receptionist:${group}:${key}`, limit: max, windowMs: config.limits.rateLimitWindowMs, now });
        if (!rate.allowed) throw tooMany('Too many receptionist requests');
      }
      const flags = group === 'privacy' ? {} : await requireAssistant(db);
      const body = request.method === 'POST' ? await readJson(request, 8192) : null;
      const result = await handler({ owner, body, flags });
      if (handler === crm.execute && result.status === 'done' && !result.duplicate && ctx?.waitUntil && email && config.appEnv !== 'production') {
        ctx.waitUntil(email.processQueued({ db }).catch(() => {}));
      }
      return json(result, result.status === 'pending' ? 202 : 200);
    };
  }
  // Not exposed to the chat or voice tool registry. A first-party client must
  // present the preview and submit execution only after an explicit user action.
  router.post('/api/crm/confirmations', route('action', crm.prepare));
  router.post('/api/crm/confirmations/revoke', route('action', crm.revoke));
  router.post('/api/crm/actions', route('action', crm.execute));
  router.post('/api/crm/actions/status', route('read', crm.status));
  router.post('/api/crm/consent/withdraw', route('privacy', crm.withdraw));
  router.post('/api/crm/privacy/deletion-request', route('privacy', ({ owner, body }) => privacy.requestDeletion({ owner, ...object(body, ['sessionId', 'contactId', 'requestKey']) })));
  router.post('/api/crm/availability', route('read', ({ body }) => crm.availability(object(body, ['fromUtc', 'toUtc']))));
  router.get('/api/crm/inquiries', route('read', async ({ owner }) => ({ inquiries: await crm.listInquiries(owner) })));
  router.get('/api/crm/appointments', route('read', async ({ owner }) => ({ appointments: await crm.listAppointments(owner) })));

  async function recoveryRoute({ request, ctx }, handler) {
    await requirePrototypeKey(request, config, db);
    await requireAssistant(db);
    const client = clientKey(request);
    const clientHash = await sha256Hex(client);
    const now = Date.now();
    for (const [key, max] of [['global', 200], [`client:${clientHash}`, 30]]) {
      const rate = await db.checkRateLimit({ bucket: `recovery:route:${key}`, limit: max, windowMs: config.limits.rateLimitWindowMs, now });
      if (!rate.allowed) throw tooMany('Too many recovery requests');
    }
    const body = request.method === 'POST' ? await readJson(request, 8192) : null;
    const result = await handler({ body, request, client, ctx });
    if (ctx?.waitUntil && config.appEnv !== 'production' && email && result?._queued) {
      ctx.waitUntil(email.processQueued({ db }).catch(() => {}));
    }
    if (result && Object.hasOwn(result, '_queued')) delete result._queued;
    return json(result, result?.status === 'pending' ? 202 : 200);
  }

  router.post('/api/crm/recovery/request', (context) => recoveryRoute(context, ({ body, client }) => recovery.requestCode({ body, client })));
  router.post('/api/crm/recovery/verify', (context) => recoveryRoute(context, ({ body, client }) => recovery.verify({ body, client })));
  router.post('/api/crm/recovery/appointment', (context) => recoveryRoute(context, ({ body }) => crm.recoveredAppointment({ capability: body?.capability })));
  router.post('/api/crm/recovery/confirmations', (context) => recoveryRoute(context, ({ body }) => crm.prepareRecovered({
    capability: body?.capability, action: body?.action, requestKey: body?.requestKey, details: body?.details
  })));
  router.post('/api/crm/recovery/confirmations/revoke', (context) => recoveryRoute(context, ({ body }) => crm.revokeRecovered({
    capability: body?.capability, action: body?.action, requestKey: body?.requestKey, confirmationToken: body?.confirmationToken
  })));
  router.post('/api/crm/recovery/actions', (context) => recoveryRoute(context, ({ body }) => crm.executeRecovered({
    capability: body?.capability, action: body?.action, requestKey: body?.requestKey,
    details: body?.details, confirmationToken: body?.confirmationToken
  })));
  router.post('/api/crm/recovery/actions/status', (context) => recoveryRoute(context, ({ body }) => crm.recoveredStatus({
    capability: body?.capability, requestKey: body?.requestKey
  })));
}
