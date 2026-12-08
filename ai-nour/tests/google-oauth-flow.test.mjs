import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { loadConfig } from '../src/config.js';
import { createGoogleOAuthFlow } from '../src/integrations/google/oauth-flow.js';
import { createRouter } from '../src/http/router.js';
import { registerGoogleOAuthRoutes } from '../src/routes/google-oauth.js';
import { createApp } from '../src/app.js';

const EXPECTED_REDIRECT = 'https://api.nourchkair.com/oauth/google/callback';
const migrations = new URL('../migrations/', import.meta.url);
const migrationNames = readdirSync(migrations).filter((name) => name.endsWith('.sql')).sort();

function makeConfig(overrides = {}) {
  return loadConfig({
    APP_ENV: 'production',
    PROTOTYPE_ACCESS_KEY: 'test-prototype-key',
    ADMIN_TOKEN: 'test-admin-bearer',
    ADMIN_ENABLED: 'true',
    GEMINI_API_KEY: 'test-gemini-key',
    GOOGLE_CLIENT_ID: 'operations-client.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'test-operations-client-secret',
    GOOGLE_OAUTH_REDIRECT_URI: EXPECTED_REDIRECT,
    GOOGLE_OAUTH_HANDOFF_SECRET: 'handoff-encryption-secret-'.repeat(3),
    GOOGLE_OAUTH_OPERATOR_TOKEN: 'private-local-operator-token-'.repeat(2),
    GOOGLE_OAUTH_OWNER_EMAIL: 'nourchkair@gmail.com',
    ...overrides
  });
}

function memoryD1() {
  const sqlite = new DatabaseSync(':memory:');
  for (const name of migrationNames) sqlite.exec(readFileSync(new URL(name, migrations), 'utf8'));
  const d1 = {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            run() {
              const result = sqlite.prepare(sql).run(...values);
              return { meta: { changes: Number(result.changes) } };
            },
            first() { return sqlite.prepare(sql).get(...values); },
            all() { return { results: sqlite.prepare(sql).all(...values) }; }
          };
        }
      };
    },
    async batch(statements) {
      return statements.map((statement) => statement.run());
    }
  };
  return { sqlite, d1, db: { raw: d1 } };
}

function makeProviderResponse(scopes, changes = {}) {
  return Response.json({
    access_token: 'access-token-must-not-leak',
    refresh_token: 'refresh-token-must-not-leak',
    scope: scopes.join(' '),
    ...changes
  });
}

async function codeChallenge(verifier) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  let binary = '';
  for (const byte of digest) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

test('production OAuth uses a one-time PKCE state and encrypts the one-time refresh-token handoff', async (t) => {
  const { sqlite, db } = memoryD1();
  t.after(() => sqlite.close());
  const config = makeConfig();
  let tokenRequest;
  const flow = createGoogleOAuthFlow({ config, db, fetchImpl: async (url, init) => {
    assert.equal(url, 'https://oauth2.googleapis.com/token');
    tokenRequest = new URLSearchParams(init.body);
    return makeProviderResponse(config.google.oauthScopes);
  } });

  const started = await flow.start({ now: 1000 });
  assert.equal(started.expiresAt, 601_000);
  const authorization = new URL(started.authorizationUrl);
  assert.equal(authorization.origin, 'https://accounts.google.com');
  assert.equal(authorization.pathname, '/o/oauth2/v2/auth');
  assert.equal(authorization.searchParams.get('redirect_uri'), EXPECTED_REDIRECT);
  assert.equal(authorization.searchParams.get('access_type'), 'offline');
  assert.equal(authorization.searchParams.get('prompt'), 'consent select_account');
  assert.equal(authorization.searchParams.get('include_granted_scopes'), 'false');
  assert.equal(authorization.searchParams.get('scope'), config.google.oauthScopes.join(' '));
  assert.equal(authorization.searchParams.get('login_hint'), 'nourchkair@gmail.com');
  assert.equal(authorization.searchParams.get('code_challenge_method'), 'S256');

  const state = authorization.searchParams.get('state');
  const storedBeforeCallback = sqlite.prepare('SELECT state_hash,verifier_cipher FROM google_oauth_handoffs').get();
  assert.notEqual(storedBeforeCallback.state_hash, state);
  assert.ok(storedBeforeCallback.verifier_cipher);
  assert.equal(storedBeforeCallback.verifier_cipher.includes('test-operations-client-secret'), false);

  const callbackUrl = `${EXPECTED_REDIRECT}?code=single-use-authorization-code&state=${encodeURIComponent(state)}`;
  const callback = await flow.callback({ url: callbackUrl, now: 2000 });
  const callbackBody = await callback.text();
  assert.equal(callback.status, 200);
  assert.doesNotMatch(callbackBody, /single-use-authorization-code|access-token-must-not-leak|refresh-token-must-not-leak|test-operations-client-secret/);
  assert.equal(callback.headers.get('cache-control'), 'no-store');
  assert.equal(callback.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(tokenRequest.get('client_id'), config.google.clientId);
  assert.equal(tokenRequest.get('client_secret'), config.google.clientSecret);
  assert.equal(tokenRequest.get('redirect_uri'), EXPECTED_REDIRECT);
  assert.equal(tokenRequest.get('grant_type'), 'authorization_code');
  assert.equal(await codeChallenge(tokenRequest.get('code_verifier')), authorization.searchParams.get('code_challenge'));

  const storedAfterCallback = sqlite.prepare('SELECT status,verifier_cipher,refresh_token_cipher FROM google_oauth_handoffs').get();
  assert.equal(storedAfterCallback.status, 'complete');
  assert.equal(storedAfterCallback.verifier_cipher, null);
  assert.notEqual(storedAfterCallback.refresh_token_cipher, 'refresh-token-must-not-leak');
  assert.equal(storedAfterCallback.refresh_token_cipher.includes('refresh-token-must-not-leak'), false);
  assert.equal(sqlite.prepare("SELECT name FROM pragma_table_info('google_oauth_handoffs') WHERE name='access_token'").get(), undefined);

  const concurrentHandoffs = await Promise.all([
    flow.consumeHandoff({ now: 3000 }),
    flow.consumeHandoff({ now: 3000 })
  ]);
  assert.equal(concurrentHandoffs.filter(Boolean).length, 1);
  const handoff = concurrentHandoffs.find(Boolean);
  assert.deepEqual(handoff.scopes, config.google.oauthScopes);
  assert.equal(handoff.refreshToken, 'refresh-token-must-not-leak');
  assert.equal(await flow.consumeHandoff({ now: 3001 }), null);

  const replay = await flow.callback({ url: callbackUrl, now: 4000 });
  assert.equal(replay.status, 400);
});

test('OAuth state rejects wrong origins, unknown state, duplicate state, and expired attempts before token exchange', async (t) => {
  const { sqlite, db } = memoryD1();
  t.after(() => sqlite.close());
  const config = makeConfig();
  let exchanges = 0;
  const flow = createGoogleOAuthFlow({ config, db, fetchImpl: async () => { exchanges += 1; return makeProviderResponse(config.google.oauthScopes); } });
  const { authorizationUrl } = await flow.start({ now: 10_000 });
  const state = new URL(authorizationUrl).searchParams.get('state');

  assert.equal((await flow.callback({ url: `https://attacker.example/oauth/google/callback?code=x&state=${state}`, now: 10_001 })).status, 400);
  assert.equal((await flow.callback({ url: `${EXPECTED_REDIRECT}?code=x&state=unrecognized-state-value-that-is-long-enough`, now: 10_001 })).status, 400);
  assert.equal((await flow.callback({ url: `${EXPECTED_REDIRECT}?code=x&state=${state}&state=${state}`, now: 10_001 })).status, 400);
  assert.equal((await flow.callback({ url: `${EXPECTED_REDIRECT}?code=x&state=${state}`, now: 610_000 })).status, 400);
  assert.equal(exchanges, 0);
});

test('OAuth flow fails closed on missing or mismatched granted scopes and handoff keys', async (t) => {
  const { sqlite, db } = memoryD1();
  t.after(() => sqlite.close());
  const config = makeConfig();
  const flow = createGoogleOAuthFlow({ config, db, fetchImpl: async () => makeProviderResponse(config.google.oauthScopes.slice(0, -1)) });
  const { authorizationUrl } = await flow.start({ now: 20_000 });
  const state = new URL(authorizationUrl).searchParams.get('state');
  const callback = await flow.callback({ url: `${EXPECTED_REDIRECT}?code=x&state=${state}`, now: 20_001 });
  assert.equal(callback.status, 400);
  assert.equal(await flow.consumeHandoff({ now: 20_002 }), null);

  const second = await flow.start({ now: 30_000 });
  const secondState = new URL(second.authorizationUrl).searchParams.get('state');
  const goodFlow = createGoogleOAuthFlow({ config, db, fetchImpl: async () => makeProviderResponse(config.google.oauthScopes) });
  await goodFlow.callback({ url: `${EXPECTED_REDIRECT}?code=x&state=${secondState}`, now: 30_001 });
  const wrongKeyFlow = createGoogleOAuthFlow({
    config: { ...config, google: { ...config.google, oauthHandoffSecret: 'different-handoff-secret-'.repeat(3) } },
    db
  });
  await assert.rejects(wrongKeyFlow.consumeHandoff({ now: 30_002 }), (error) => error.code === 'GOOGLE_OAUTH_HANDOFF_UNAVAILABLE');
});

test('protected OAuth operator routes require both private credentials and reject browser-origin requests', async () => {
  const router = createRouter();
  const config = makeConfig();
  const calls = [];
  registerGoogleOAuthRoutes(router, {
    config,
    flow: {
      async start() { calls.push('start'); return { authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=private', expiresAt: 1234 }; },
      async consumeHandoff() { calls.push('handoff'); return { refreshToken: 'private-refresh-token', scopes: config.google.oauthScopes }; },
      async callback() { return new Response('callback'); }
    }
  });

  const start = router.match('POST', '/api/admin/google/oauth/start').handler;
  const handoff = router.match('GET', '/api/admin/google/oauth/handoff').handler;
  const credentials = {
    authorization: 'Bearer test-admin-bearer',
    'x-google-oauth-operator': config.google.oauthOperatorToken
  };
  await assert.rejects(start({ request: new Request('https://api.nourchkair.com/api/admin/google/oauth/start', { method: 'POST' }), now: 1 }), (error) => error.status === 401);
  await assert.rejects(start({ request: new Request('https://api.nourchkair.com/api/admin/google/oauth/start', { method: 'POST', headers: { authorization: credentials.authorization } }), now: 1 }), (error) => error.status === 401);
  await assert.rejects(start({ request: new Request('https://api.nourchkair.com/api/admin/google/oauth/start', { method: 'POST', headers: { ...credentials, origin: 'https://nourchkair.com' } }), now: 1 }), (error) => error.status === 403);

  const started = await start({ request: new Request('https://api.nourchkair.com/api/admin/google/oauth/start', { method: 'POST', headers: credentials }), now: 1 });
  assert.equal(started.status, 201);
  assert.equal(calls.filter((value) => value === 'start').length, 1);
  await assert.rejects(handoff({ request: new Request('https://api.nourchkair.com/api/admin/google/oauth/handoff', { headers: { ...credentials, origin: 'https://nourchkair.com' } }), now: 1 }), (error) => error.status === 403);
  assert.equal(calls.includes('handoff'), false);
});

test('Worker dispatches the callback before static assets and never reflects OAuth query credentials', async (t) => {
  const { sqlite, d1 } = memoryD1();
  t.after(() => sqlite.close());
  let assetRequests = 0;
  const config = {
    APP_ENV: 'production', PROTOTYPE_ACCESS_KEY: 'test-prototype-key', ADMIN_TOKEN: 'test-admin-bearer',
    GEMINI_API_KEY: 'test-gemini-key', GOOGLE_CLIENT_ID: 'operations-client.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'test-operations-client-secret', GOOGLE_OAUTH_REDIRECT_URI: EXPECTED_REDIRECT,
    GOOGLE_OAUTH_HANDOFF_ENABLED: 'true',
    GOOGLE_OAUTH_HANDOFF_SECRET: 'handoff-encryption-secret-'.repeat(3),
    GOOGLE_OAUTH_OPERATOR_TOKEN: 'private-local-operator-token-'.repeat(2)
  };
  const app = createApp({ ...config, DB: d1, ASSETS: { async fetch() { assetRequests += 1; return new Response('asset fallback'); } } });
  const response = await app.fetch(new Request(`${EXPECTED_REDIRECT}?code=must-not-reflect&state=invalid-unrecognized-oauth-state-1234567890`));
  const body = await response.text();
  assert.equal(response.status, 400);
  assert.equal(assetRequests, 0);
  assert.doesNotMatch(body, /must-not-reflect|invalid-unrecognized/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.ok(response.headers.get('content-security-policy'));
});
