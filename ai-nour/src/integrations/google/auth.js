import { IntegrationError } from '../errors.js';

export function createGoogleAuth({ clientId, clientSecret, refreshToken, fetchImpl = fetch, clock = Date.now }) {
  if (!clientId || !clientSecret || !refreshToken) {
    throw new IntegrationError('GOOGLE_NOT_CONFIGURED', 'Google OAuth credentials are incomplete');
  }
  let cache = null;
  let refreshInFlight = null;

  async function refresh(force = false) {
    if (!force && cache && cache.expiresAt > clock() + 60_000) return cache;
    if (refreshInFlight) return refreshInFlight;
    refreshInFlight = (async () => {
      let response;
      try {
        response = await fetchImpl('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            refresh_token: refreshToken,
            grant_type: 'refresh_token'
          })
        });
      } catch {
        throw new IntegrationError('GOOGLE_TOKEN_UNAVAILABLE', 'Google authorization is temporarily unavailable', { status: 503 });
      }
      const text = await response.text();
      let json = {};
      try { json = text ? JSON.parse(text) : {}; } catch {}
      if (!response.ok || !json.access_token) {
        if (json.error === 'invalid_grant') throw new IntegrationError('GOOGLE_AUTH_REQUIRED', 'Google authorization must be renewed by an operator', { status: 503 });
        if (json.error === 'invalid_client') throw new IntegrationError('GOOGLE_CONFIGURATION_ERROR', 'Google authorization configuration is invalid', { status: 503 });
        throw new IntegrationError('GOOGLE_TOKEN_REFRESH_FAILED', 'Google authorization could not be refreshed', { status: response.status === 429 ? 503 : 502 });
      }
      if (json.refresh_token && json.refresh_token !== refreshToken) {
        throw new IntegrationError('GOOGLE_REFRESH_TOKEN_ROTATED', 'Google returned a new refresh credential; an operator must update the secret store', { status: 503 });
      }
      const expiresIn = Number(json.expires_in);
      if (!Number.isFinite(expiresIn) || expiresIn <= 0) throw new IntegrationError('GOOGLE_TOKEN_INVALID', 'Google returned invalid authorization metadata', { status: 503 });
      cache = {
        accessToken: json.access_token,
        expiresAt: clock() + expiresIn * 1000,
        scopes: String(json.scope || '').split(' ').filter(Boolean)
      };
      return cache;
    })();
    try {
      return await refreshInFlight;
    } finally {
      refreshInFlight = null;
    }
  }

  async function request(url, options = {}, retry = true) {
    const token = await refresh();
    const response = await fetchImpl(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${token.accessToken}`,
        ...(options.headers || {})
      }
    });
    if (response.status === 401 && retry) {
      await refresh(true);
      return request(url, options, false);
    }
    return response;
  }

  async function json(url, options = {}) {
    const response = await request(url, options);
    const text = await response.text();
    let body = {};
    try { body = text ? JSON.parse(text) : {}; } catch {}
    if (!response.ok) {
      throw new IntegrationError('GOOGLE_API_ERROR', `Google API request failed with HTTP ${response.status}`, {
        status: response.status,
        details: { providerStatus: response.status, error: body.error?.status || null }
      });
    }
    return body;
  }

  async function tokenInfo() {
    const token = await refresh();
    return {
      ok: true,
      expiresAt: token.expiresAt,
      scopes: token.scopes
    };
  }

  function clearCache() {
    cache = null;
  }

  return { refresh, request, json, tokenInfo, clearCache };
}
