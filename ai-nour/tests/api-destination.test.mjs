import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveApiBase } from '../../src/ai-nour/api-destination.js';

test('default API origins are local in development and production otherwise', () => {
  assert.equal(resolveApiBase({ local: true }), 'http://127.0.0.1:8789');
  assert.equal(resolveApiBase({ local: false }), 'https://api.nourchkair.com');
});

test('local development may override to a local HTTP origin', () => {
  assert.equal(resolveApiBase({ local: true, search: '?ainour-api=http://localhost:8790' }), 'http://localhost:8790');
  assert.equal(resolveApiBase({ local: true, search: '?ainour-api=http://127.0.0.1:8791/' }), 'http://127.0.0.1:8791');
  assert.equal(resolveApiBase({ local: true, search: '?ainour-api=http://[::1]:8789' }), 'http://[::1]:8789');
});

test('production only accepts the trusted HTTPS API origin', () => {
  assert.equal(resolveApiBase({ local: false, search: '?ainour-api=https://api.nourchkair.com' }), 'https://api.nourchkair.com');
  assert.equal(resolveApiBase({ local: false, search: '?ainour-api=https://api.nourchkair.com/' }), 'https://api.nourchkair.com');
  assert.equal(resolveApiBase({ local: false, search: '?ainour-api=https://evil.example' }), 'https://api.nourchkair.com');
  assert.equal(resolveApiBase({ local: false, search: '?ainour-api=http://api.nourchkair.com' }), 'https://api.nourchkair.com');
  assert.equal(resolveApiBase({ local: false, search: '?ainour-api=https://api.nourchkair.com.evil.example' }), 'https://api.nourchkair.com');
});

test('credentialed, malformed and non-HTTP destinations are rejected', () => {
  for (const search of [
    '?ainour-api=https://user:pass@evil.example',
    '?ainour-api=javascript:alert(1)',
    '?ainour-api=data:text/html,test',
    '?ainour-api=//evil.example',
    '?ainour-api=not a url',
    '?ainour-api='
  ]) {
    assert.equal(resolveApiBase({ local: false, search }), 'https://api.nourchkair.com', search);
  }
});

test('local development cannot use a non-local HTTP origin or arbitrary external origin', () => {
  assert.equal(resolveApiBase({ local: true, search: '?ainour-api=http://evil.example' }), 'http://127.0.0.1:8789');
  assert.equal(resolveApiBase({ local: true, search: '?ainour-api=https://evil.example' }), 'http://127.0.0.1:8789');
  assert.equal(resolveApiBase({ local: true, search: '?ainour-api=https://api.nourchkair.com' }), 'https://api.nourchkair.com');
});

test('paths, queries and fragments are reduced to an origin', () => {
  assert.equal(resolveApiBase({ local: true, search: '?ainour-api=http://127.0.0.1:8789/api?x=1#y' }), 'http://127.0.0.1:8789');
});
