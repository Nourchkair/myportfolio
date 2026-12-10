import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';

const request = (origin) => new Request('http://127.0.0.1:8789/api/meta', {
  headers: origin ? { origin } : {}
});

test('a local Worker startup error keeps CORS and exposes the missing config in development', async () => {
  const response = await worker.fetch(request('http://localhost:8768'), {
    APP_ENV: 'development',
    ALLOWED_ORIGINS: 'http://localhost:8768'
  });
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:8768');
  assert.equal(response.headers.get('vary'), 'Origin');
  const body = await response.json();
  assert.equal(body.error.code, 'STARTUP_ERROR');
  assert.match(body.error.message, /could not start/);
  assert.match(body.error.message, /ADMIN_TOKEN|GEMINI_API_KEY/);
});

test('a startup error does not reflect a foreign origin or expose details outside development', async () => {
  const foreign = await worker.fetch(request('https://attacker.example'), {
    APP_ENV: 'development',
    ALLOWED_ORIGINS: 'http://localhost:8768'
  });
  assert.equal(foreign.headers.get('access-control-allow-origin'), null);

  const production = await worker.fetch(request('https://nourchkair.com'), {
    APP_ENV: 'production',
    ALLOWED_ORIGINS: 'https://nourchkair.com'
  });
  assert.equal(production.status, 503);
  assert.equal(production.headers.get('access-control-allow-origin'), 'https://nourchkair.com');
  const body = await production.json();
  assert.equal(body.error.message, 'Nupa is temporarily unavailable.');
});
