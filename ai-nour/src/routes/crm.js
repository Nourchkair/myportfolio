import { json, readJson } from '../http/json.js';
import { requireOwnerHash, requirePrototypeKey, sha256Hex } from '../auth/secure.js';
import { requireAssistant } from '../controls/flags.js';
import { tooMany } from '../http/errors.js';
import { object } from '../services/receptionist-policy.js';

export function registerCrmRoutes(router, { db, config, crm, clientKey, email }) {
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
  router.post('/api/crm/availability', route('read', ({ body }) => crm.availability(object(body, ['fromUtc', 'toUtc']))));
  router.get('/api/crm/inquiries', route('read', async ({ owner }) => ({ inquiries: await crm.listInquiries(owner) })));
  router.get('/api/crm/appointments', route('read', async ({ owner }) => ({ appointments: await crm.listAppointments(owner) })));
}
