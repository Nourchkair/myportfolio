import { timingSafeEqual } from '../auth/secure.js';
import { json } from '../http/json.js';
import { forbidden, notFound, unauthorized, unavailable } from '../http/errors.js';

function requireWorkerAdmin(request, config) {
  if (!config.adminEnabled) throw notFound();
  const expected = config.adminToken ? `Bearer ${config.adminToken}` : '';
  if (!expected || !timingSafeEqual(request.headers.get('authorization') || '', expected)) throw unauthorized();
  const operatorToken = config.google.oauthOperatorToken || '';
  if (!operatorToken || !timingSafeEqual(request.headers.get('x-google-oauth-operator') || '', operatorToken)) throw unauthorized();
}

export function registerGoogleOAuthRoutes(router, { config, flow }) {
  router.post('/api/admin/google/oauth/start', async ({ request, now }) => {
    requireWorkerAdmin(request, config);
    if (request.headers.has('origin')) throw forbidden('OAuth authorization must be started by the private local operator tool');
    if (config.appEnv !== 'production') throw notFound();
    try {
      return json(await flow.start({ now }), 201);
    } catch (error) {
      if (error?.code === 'GOOGLE_OAUTH_NOT_CONFIGURED') throw unavailable('Production Google OAuth is not configured');
      throw error;
    }
  });

  router.get('/api/admin/google/oauth/handoff', async ({ request, now }) => {
    requireWorkerAdmin(request, config);
    if (request.headers.has('origin')) throw forbidden('OAuth credentials may only be retrieved by the private local operator tool');
    if (config.appEnv !== 'production') throw notFound();
    const handoff = await flow.consumeHandoff({ now });
    if (!handoff) throw notFound('No unclaimed Google OAuth credential handoff is available');
    return json(handoff);
  });

  router.get('/oauth/google/callback', async ({ request, url, now }) => {
    const expected = config.google.oauthRedirectUri;
    if (!expected || url.href.split('?')[0] !== expected) throw notFound();
    return flow.callback({ url: request.url, now });
  });
}
