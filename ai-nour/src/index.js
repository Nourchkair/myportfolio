import { createApp } from './app.js';
import { SECURITY_HEADERS } from './http/json.js';
export { VoiceGateway } from './live/gateway.js';

function isAllowedOrigin(origin, env) {
  if (!origin) return false;
  const configured = String(env.ALLOWED_ORIGINS || '').split(',').map((value) => value.trim()).filter(Boolean);
  if (configured.includes(origin)) return true;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'https:' && /^[a-z0-9-]+\.nourchkair\.pages\.dev$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

// A startup/configuration failure happens before the normal router can attach
// CORS headers. Without this wrapper the browser reports a misleading CORS
// error instead of the real local setup problem.
function startupError(request, env, error) {
  const origin = request.headers.get('origin');
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    ...SECURITY_HEADERS,
    'x-request-id': crypto.randomUUID()
  };
  if (isAllowedOrigin(origin, env)) {
    headers['access-control-allow-origin'] = origin;
    headers['access-control-allow-methods'] = 'GET,POST,PATCH,OPTIONS';
    headers['access-control-allow-headers'] = 'content-type,x-prototype-key,x-owner-token,authorization';
    headers['access-control-max-age'] = '600';
    headers.vary = 'Origin';
  }
  const message = String(env.APP_ENV || '') === 'development'
    ? `Nupa local Worker could not start: ${String(error?.message || error).slice(0, 240)}`
    : 'Nupa is temporarily unavailable.';
  return new Response(JSON.stringify({ error: { code: 'STARTUP_ERROR', message } }), { status: 503, headers });
}

export default {
  async fetch(request, env, ctx) {
    let app;
    try {
      app = createApp(env);
    } catch (error) {
      return startupError(request, env, error);
    }
    return app.fetch(request, ctx);
  },
  async scheduled(event, env, ctx) {
    const app = createApp(env);
    return app.scheduled(event, ctx);
  }
};
