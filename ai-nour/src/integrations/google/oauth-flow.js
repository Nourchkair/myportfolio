import { IntegrationError } from '../errors.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const FLOW_TTL_MS = 10 * 60_000;
const HANDOFF_TTL_MS = 24 * 60 * 60_000;

function base64url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64url(value) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function randomToken(bytes = 32) {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function sha256(value) {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))));
}

async function encryptionKey(secret) {
  if (typeof secret !== 'string' || encoder.encode(secret).length < 32) {
    throw new IntegrationError('GOOGLE_OAUTH_NOT_CONFIGURED', 'Google OAuth handoff encryption is not configured');
  }
  const material = await crypto.subtle.importKey('raw', encoder.encode(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({
    name: 'HKDF',
    hash: 'SHA-256',
    salt: encoder.encode('nupa-google-oauth-handoff-v1'),
    info: encoder.encode('short-lived-refresh-token-handoff')
  }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function encrypt(secret, id, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await encryptionKey(secret);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(id) }, key, encoder.encode(value)));
  return `${base64url(iv)}.${base64url(ciphertext)}`;
}

async function decrypt(secret, id, value) {
  const [ivText, ciphertextText] = String(value || '').split('.');
  if (!ivText || !ciphertextText) throw new Error('Encrypted OAuth handoff is malformed');
  const key = await encryptionKey(secret);
  const plaintext = await crypto.subtle.decrypt({
    name: 'AES-GCM',
    iv: fromBase64url(ivText),
    additionalData: encoder.encode(id)
  }, key, fromBase64url(ciphertextText));
  return decoder.decode(plaintext);
}

function callbackPage(ok) {
  const title = ok ? 'Google authorization received' : 'Google authorization not completed';
  const message = ok
    ? 'Authorization is complete. Return to the private local setup and finish the one-time credential handoff there. No credential is displayed in this page.'
    : 'Authorization could not be completed. Return to the private local setup and start a new authorization attempt.';
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><main><h1>${title}</h1><p>${message}</p></main></html>`, {
    status: ok ? 200 : 400,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'no-referrer',
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      'cross-origin-resource-policy': 'same-origin'
    }
  });
}

function configured(config) {
  const google = config.google;
  if (!google.clientId || !google.clientSecret || !google.oauthRedirectUri || !Array.isArray(google.oauthScopes) || !google.oauthScopes.length
      || !google.oauthHandoffSecret || encoder.encode(google.oauthHandoffSecret).length < 32) {
    throw new IntegrationError('GOOGLE_OAUTH_NOT_CONFIGURED', 'Google OAuth client, handoff encryption, scopes, or callback URI are not configured', { status: 503 });
  }
  if (config.appEnv !== 'production') throw new IntegrationError('GOOGLE_OAUTH_PRODUCTION_ONLY', 'Operational OAuth handoff is production-only', { status: 404 });
  if (google.oauthRedirectUri !== 'https://api.nourchkair.com/oauth/google/callback') {
    throw new IntegrationError('GOOGLE_OAUTH_REDIRECT_INVALID', 'The configured production OAuth callback URI is not approved', { status: 503 });
  }
  if (!google.oauthOperatorToken || encoder.encode(google.oauthOperatorToken).length < 32) {
    throw new IntegrationError('GOOGLE_OAUTH_NOT_CONFIGURED', 'The private OAuth operator credential is not configured', { status: 503 });
  }
  const normalizedScopes = google.oauthScopes.filter((scope) => typeof scope === 'string' && scope.startsWith('https://www.googleapis.com/auth/'));
  if (normalizedScopes.length !== google.oauthScopes.length || new Set(normalizedScopes).size !== normalizedScopes.length) {
    throw new IntegrationError('GOOGLE_OAUTH_SCOPES_INVALID', 'The configured Google OAuth scope set is invalid', { status: 503 });
  }
  return google;
}

export function createGoogleOAuthFlow({ config, db, fetchImpl = fetch }) {
  const raw = db.raw || db;

  async function start({ now = Date.now() } = {}) {
    const google = configured(config);
    if (!config.adminToken) throw new IntegrationError('GOOGLE_OAUTH_NOT_CONFIGURED', 'The private administrator credential is not configured', { status: 503 });
    await raw.prepare('DELETE FROM google_oauth_handoffs WHERE expires_at<=?').bind(now).run();

    const id = crypto.randomUUID();
    const state = randomToken(32);
    const verifier = randomToken(48);
    const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(verifier))));
    const stateHash = await sha256(state);
    const verifierCipher = await encrypt(google.oauthHandoffSecret, id, verifier);
    const expiresAt = now + FLOW_TTL_MS;
    await raw.prepare(`
      INSERT INTO google_oauth_handoffs(id,state_hash,verifier_cipher,scopes_json,status,created_at,expires_at)
      VALUES(?,?,?,?,?,?,?)
    `).bind(id, stateHash, verifierCipher, JSON.stringify(google.oauthScopes), 'pending', now, expiresAt).run();

    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', google.clientId);
    url.searchParams.set('redirect_uri', google.oauthRedirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', google.oauthScopes.join(' '));
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('prompt', 'consent select_account');
    url.searchParams.set('include_granted_scopes', 'false');
    url.searchParams.set('state', state);
    url.searchParams.set('code_challenge', challenge);
    url.searchParams.set('code_challenge_method', 'S256');
    if (google.oauthOwnerEmail) url.searchParams.set('login_hint', google.oauthOwnerEmail);
    return { authorizationUrl: url.toString(), expiresAt };
  }

  async function fail(id, code, now) {
    await raw.prepare(`
      UPDATE google_oauth_handoffs
      SET status='failed', verifier_cipher=NULL, refresh_token_cipher=NULL, error_code=?, expires_at=?
      WHERE id=? AND status='exchanging'
    `).bind(code, now + HANDOFF_TTL_MS, id).run();
  }

  async function callback({ url, now = Date.now() }) {
    let parsed;
    try { parsed = new URL(url); } catch { return callbackPage(false); }
    let google;
    try { google = configured(config); } catch { return callbackPage(false); }
    const expected = new URL(google.oauthRedirectUri);
    if (parsed.origin !== expected.origin || parsed.pathname !== expected.pathname) return callbackPage(false);
    if (parsed.searchParams.getAll('state').length !== 1 || parsed.searchParams.getAll('code').length > 1
        || parsed.searchParams.getAll('error').length > 1) return callbackPage(false);
    const state = parsed.searchParams.get('state') || '';
    if (state.length < 32 || state.length > 256) return callbackPage(false);
    const stateHash = await sha256(state);
    const row = await raw.prepare(`
      SELECT id,verifier_cipher,scopes_json FROM google_oauth_handoffs
      WHERE state_hash=? AND status='pending' AND expires_at>?
    `).bind(stateHash, now).first();
    if (!row) return callbackPage(false);
    const claim = await raw.prepare(`
      UPDATE google_oauth_handoffs SET status='exchanging'
      WHERE id=? AND status='pending' AND expires_at>?
    `).bind(row.id, now).run();
    if (Number(claim.meta?.changes || 0) !== 1) return callbackPage(false);

    const providerError = parsed.searchParams.get('error');
    const code = parsed.searchParams.get('code') || '';
    if (providerError || !code || code.length > 4096) {
      await fail(row.id, providerError === 'access_denied' ? 'CONSENT_DENIED' : 'CALLBACK_INVALID', now);
      return callbackPage(false);
    }

    try {
      const verifier = await decrypt(google.oauthHandoffSecret, row.id, row.verifier_cipher);
      const response = await fetchImpl('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: google.clientId,
          client_secret: google.clientSecret,
          code,
          code_verifier: verifier,
          redirect_uri: google.oauthRedirectUri,
          grant_type: 'authorization_code'
        })
      });
      const token = await response.json().catch(() => ({}));
      if (!response.ok || !token.access_token || !token.refresh_token) {
        await fail(row.id, token.error === 'invalid_grant' ? 'CODE_EXCHANGE_REJECTED' : 'CODE_EXCHANGE_FAILED', now);
        return callbackPage(false);
      }
      const grantedScopes = String(token.scope || '').split(' ').filter(Boolean).sort();
      const expectedScopes = JSON.parse(row.scopes_json).slice().sort();
      if (grantedScopes.length !== expectedScopes.length || grantedScopes.some((scope, index) => scope !== expectedScopes[index])) {
        await fail(row.id, 'SCOPE_MISMATCH', now);
        return callbackPage(false);
      }
      const tokenCipher = await encrypt(google.oauthHandoffSecret, row.id, token.refresh_token);
      const stored = await raw.prepare(`
        UPDATE google_oauth_handoffs
        SET status='complete',verifier_cipher=NULL,refresh_token_cipher=?,completed_at=?,expires_at=?,error_code=NULL
        WHERE id=? AND status='exchanging'
      `).bind(tokenCipher, now, now + HANDOFF_TTL_MS, row.id).run();
      if (Number(stored.meta?.changes || 0) !== 1) return callbackPage(false);
      return callbackPage(true);
    } catch {
      await fail(row.id, 'CODE_EXCHANGE_FAILED', now);
      return callbackPage(false);
    }
  }

  async function consumeHandoff({ now = Date.now() } = {}) {
    const google = configured(config);
    const row = await raw.prepare(`
      SELECT id,refresh_token_cipher,scopes_json FROM google_oauth_handoffs
      WHERE status='complete' AND retrieved_at IS NULL AND expires_at>?
      ORDER BY completed_at DESC LIMIT 1
    `).bind(now).first();
    if (!row?.refresh_token_cipher) return null;
    let refreshToken;
    try { refreshToken = await decrypt(google.oauthHandoffSecret, row.id, row.refresh_token_cipher); }
    catch { throw new IntegrationError('GOOGLE_OAUTH_HANDOFF_UNAVAILABLE', 'The one-time Google credential handoff is unavailable', { status: 503 }); }
    const consumed = await raw.prepare(`
      UPDATE google_oauth_handoffs
      SET status='retrieved',refresh_token_cipher=NULL,retrieved_at=?
      WHERE id=? AND status='complete' AND retrieved_at IS NULL AND expires_at>?
    `).bind(now, row.id, now).run();
    if (Number(consumed.meta?.changes || 0) !== 1) return null;
    return { refreshToken, scopes: JSON.parse(row.scopes_json), completedAt: row.completed_at };
  }

  async function cleanup(now = Date.now()) {
    const result = await raw.prepare('DELETE FROM google_oauth_handoffs WHERE expires_at<=?').bind(now).run();
    return Number(result.meta?.changes || 0);
  }

  return { start, callback, consumeHandoff, cleanup };
}
