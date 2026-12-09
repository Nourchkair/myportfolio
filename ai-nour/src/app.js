import { loadConfig } from './config.js';
import { createDb } from './db/index.js';
import { createCostService } from './cost/service.js';
import { createTextProvider, createLiveProvider } from './providers/index.js';
import * as retrieval from './knowledge/retrieval.js';
import { createRouter } from './http/router.js';
import { json, clientKey, requestId as makeRequestId, SECURITY_HEADERS } from './http/json.js';
import { sha256Hex } from './auth/secure.js';
import { AppError } from './http/errors.js';
import { ProviderError } from './providers/errors.js';
import { IntegrationError } from './integrations/errors.js';
import { createGoogleServices } from './integrations/google/index.js';
import { createGoogleOAuthFlow } from './integrations/google/oauth-flow.js';
import { createEmailService } from './integrations/email/index.js';
import { createCrmService } from './services/crm.js';
import { createAppointmentRecoveryService } from './services/appointment-recovery.js';
import { createCrmSheetsService } from './services/crm-sheets.js';
import { createPrivacyErasureService } from './privacy/erasure.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerSessionRoutes } from './routes/session.js';
import { registerAdminRoutes } from './routes/admin.js';
import { registerCrmRoutes } from './routes/crm.js';
import { registerContactRoutes } from './routes/contact.js';
import { registerEmailRoutes } from './routes/email.js';
import { registerGoogleOAuthRoutes } from './routes/google-oauth.js';
import { createGatewayLedger } from './live/gateway-ledger.js';

function isAllowedOrigin(origin, config) {
  if (!origin) return false;
  if (config.allowedOrigins.includes(origin)) return true;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'https:' && /^[a-z0-9-]+\.nourchkair\.pages\.dev$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

function corsHeaders(request, config) {
  const origin = request.headers.get('origin');
  if (!isAllowedOrigin(origin, config)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS',
    'access-control-allow-headers': 'content-type,x-prototype-key,x-owner-token,authorization',
    'access-control-max-age': '600',
    vary: 'Origin'
  };
}

function withRequestId(response, requestId, extra = {}) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(extra)) headers.set(key, value);
  headers.set('x-request-id', requestId);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (key !== 'cache-control' && !headers.has(key)) headers.set(key, value);
  }
  if (headers.get('content-type')?.toLowerCase().includes('text/html')
      && !headers.has('content-security-policy')) {
    headers.set('content-security-policy',
      "default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; worker-src 'self' blob:; connect-src 'self' https://api.nourchkair.com wss://api.nourchkair.com https://generativelanguage.googleapis.com wss://generativelanguage.googleapis.com; form-action 'self'; frame-ancestors 'none'");
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export function createApp(env) {
  const config = loadConfig(env);
  const db = createDb(env.DB);
  const google = createGoogleServices(config);
  const googleOAuth = createGoogleOAuthFlow({ config, db });
  const emailService = createEmailService({ config });
  const crmService = createCrmService({ db, config, google });
  const recoveryService = createAppointmentRecoveryService({ db, config, email: emailService, crm: crmService, clientKey });
  const crmSheets = createCrmSheetsService({ db, config, google });
  const privacy = createPrivacyErasureService({ db, config, google, crmSheets });
  const services = {
    config,
    db,
    textProvider: createTextProvider(config),
    liveProvider: createLiveProvider(config),
    cost: createCostService({ db, config }),
    retrieval,
    google,
    googleOAuth,
    email: emailService,
    crm: crmService,
    recovery: recoveryService,
    crmSheets,
    privacy,
    clientKey
  };
  const router = createRouter();
  registerHealthRoutes(router, services);
  registerSessionRoutes(router, services, { isAllowedOrigin: (origin) => isAllowedOrigin(origin, config) });
  registerAdminRoutes(router, services);
  registerCrmRoutes(router, services);
  registerContactRoutes(router, services, { isAllowedOrigin: (origin) => isAllowedOrigin(origin, config) });
  registerEmailRoutes(router, services);
  if (config.google.oauthHandoffEnabled) registerGoogleOAuthRoutes(router, { config, flow: googleOAuth });

  async function fetch(request, ctx) {
    const requestId = makeRequestId();
    const url = new URL(request.url);
    const started = Date.now();

    if (url.pathname === '/oauth/google/callback') {
      const matched = router.match(request.method, url.pathname);
      if (!matched) {
        return withRequestId(new Response('Method not allowed', { status: 405, headers: { allow: 'GET', 'cache-control': 'no-store' } }), requestId);
      }
      try {
        const response = await matched.handler({ request, url, params: matched.params, env, services, requestId, now: started, ctx });
        return withRequestId(response, requestId);
      } catch {
        return withRequestId(new Response('Google authorization could not be completed. Return to the private local setup and start a new authorization attempt.', {
          status: 503,
          headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY' }
        }), requestId);
      }
    }

    if (url.pathname.startsWith('/api/')) {
      const cors = corsHeaders(request, config);
      if (request.method === 'OPTIONS') {
        return withRequestId(new Response(null, { status: 204 }), requestId, cors);
      }
      if (!url.pathname.startsWith('/api/health') && !url.pathname.startsWith('/api/admin/')) {
        const clientHash = await sha256Hex(clientKey(request));
        const rate = await db.checkRateLimit({
          bucket: `api:${clientHash}`,
          limit: config.limits.apiRateLimit,
          windowMs: config.limits.rateLimitWindowMs,
          now: started
        });
        if (!rate.allowed) {
          const retryAfterMs = Math.max(0, rate.resetAt - started);
          return withRequestId(json({ error: {
            code: 'RATE_LIMITED', message: 'Too many requests. Please wait before trying again.',
            details: { scope: 'client', retryAfterMs, resetsAt: rate.resetAt }
          } }, 429, { 'retry-after': String(Math.max(1, Math.ceil(retryAfterMs / 1000))) }), requestId, cors);
        }
        const globalRate = await db.checkRateLimit({
          bucket: 'api:global',
          limit: config.limits.globalApiRateLimit,
          windowMs: config.limits.rateLimitWindowMs,
          now: started
        });
        if (!globalRate.allowed) {
          const retryAfterMs = Math.max(0, globalRate.resetAt - started);
          return withRequestId(json({ error: {
            code: 'RATE_LIMITED', message: 'Nupa is receiving too many requests right now. Please try again shortly.',
            details: { scope: 'global', retryAfterMs, resetsAt: globalRate.resetAt }
          } }, 429, { 'retry-after': String(Math.max(1, Math.ceil(retryAfterMs / 1000))) }), requestId, cors);
        }
      }
      const matched = router.match(request.method, url.pathname);
      if (!matched) return withRequestId(json({ error: { code: 'NOT_FOUND', message: 'API route not found' } }, 404), requestId, cors);
      try {
        const response = await matched.handler({
          request,
          url,
          params: matched.params,
          env,
          services,
          requestId,
          now: started,
          ctx
        });
        return response.status === 101 ? response : withRequestId(response, requestId, cors);
      } catch (error) {
        if (error instanceof AppError) {
          return withRequestId(json({ error: { code: error.code, message: error.message, details: error.details } }, error.status), requestId, cors);
        }
        if (error instanceof ProviderError) {
          try {
            await db.logEvent({
              level: 'error',
              event: 'provider.error',
              detail: { code: error.code, status: error.status, requestId },
              now: started
            });
          } catch {}
          return withRequestId(json({ error: { code: error.code, message: error.message } }, error.status), requestId, cors);
        }
        if (error instanceof IntegrationError) {
          return withRequestId(json({ error: { code: error.code, message: error.message, details: error.details } }, error.status || 502), requestId, cors);
        }
        try {
          await db.logEvent({
            level: 'error',
            event: 'api.error',
            detail: url.pathname.startsWith('/api/crm') ? { requestId, area: 'receptionist' } : { message: String(error?.message || error).slice(0, 240), requestId, path: url.pathname },
            now: started
          });
        } catch {}
        return withRequestId(json({ error: { code: 'INTERNAL', message: 'Internal server error' } }, 500), requestId, cors);
      }
    }

    if (env.ASSETS) {
      const response = await env.ASSETS.fetch(request);
      return withRequestId(response, requestId);
    }
    return withRequestId(new Response('Nupa portfolio assistant API', { status: 200, headers: { 'content-type': 'text/plain' } }), requestId);
  }

  async function scheduled(event, ctx) {
    const now = Date.now();
    try {
      if (env.VOICE_GATEWAY) await createGatewayLedger(env.DB, config).cleanup(now);
      const retentionPolicy = await services.privacy.retentionPolicy();
      const emailMetadataDays = config.privacyDeletionEnabled && retentionPolicy.approved
        ? retentionPolicy.schedule.emailMetadataDays
        : 30;
      const result = await db.cleanup({ now, rateWindowMs: config.limits.rateLimitWindowMs, emailMetadataDays });
      const googleOAuthHandoffs = config.google.oauthHandoffEnabled && config.google.oauthHandoffSecret && config.google.oauthOperatorToken
        ? await services.googleOAuth.cleanup(now)
        : 0;
      const liveSettlement = await services.cost.settleExpiredLiveTokens({ now });
      const textSettlement = await services.cost.settleExpiredTextReservations({ now });
      let reminders = [], emails = [];
      let retention = { enabled: false, reason: 'not_configured', scope: 'nupa_database_only' };
      try {
        retention = await services.privacy.runAutomaticRetention({ now });
      } catch (error) {
        retention = { enabled: false, reason: 'cleanup_failed', error: String(error?.message || error).slice(0, 120), scope: 'nupa_database_only' };
      }
      if (config.crmWritesEnabled) await services.crm.cleanup();
      if (config.email.sendEnabled) {
        await emailService.queueDaily({ db, now });
        reminders = await emailService.scheduleReminders({ db, now });
        emails = await emailService.processQueued({ db, limit: 20, now });
      }
      await db.logEvent({
        level: 'info',
        event: 'scheduled.cleanup',
        detail: { ...result, retention, reminders: reminders.length, emails: emails.length, liveSettlement, textSettlement, googleOAuthHandoffs },
        now
      });
    } catch (error) {
      try {
        await db.logEvent({
          level: 'error',
          event: 'scheduled.error',
          detail: { message: String(error?.message || error).slice(0, 240) },
          now
        });
      } catch {}
    }
  }

  return { fetch, scheduled, services };
}
