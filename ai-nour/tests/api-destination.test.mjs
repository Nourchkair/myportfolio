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

test('device-test mode is HTTPS-only, LAN-scoped, same-origin and never falls back to production', () => {
  assert.equal(resolveApiBase({ deviceTest: true, search: '?ainour-device-test=1', currentOrigin: 'https://192.168.1.40:8792' }), 'https://192.168.1.40:8792');
  assert.equal(resolveApiBase({ deviceTest: true, search: '?ainour-device-test=1', currentOrigin: 'https://nupa.local:8792' }), 'https://nupa.local:8792');
  assert.equal(resolveApiBase({ deviceTest: true, search: '?ainour-device-test=1', currentOrigin: 'https://[fd00::1]:8792' }), 'https://[fd00::1]:8792');
  for (const currentOrigin of [
    'http://192.168.1.40:8792',
    'https://api.nourchkair.com',
    'https://evil.example',
    'https://fcrelay.example',
    'https://fd-login.example',
    'not a URL'
  ]) {
    assert.equal(resolveApiBase({ deviceTest: true, search: '?ainour-device-test=1', currentOrigin }), null, currentOrigin);
  }
  assert.equal(resolveApiBase({ deviceTest: true, search: '?ainour-device-test=1&ainour-api=https://api.nourchkair.com', currentOrigin: 'https://192.168.1.40:8792' }), null);
  assert.equal(resolveApiBase({ deviceTest: true, search: '?ainour-device-test=1', currentOrigin: 'https://192.168.1.40:8792', defaultBase: 'https://api.nourchkair.com' }), 'https://192.168.1.40:8792');
});

test('a LAN-served page never falls back to the production API outside explicit device-test mode', () => {
  assert.equal(resolveApiBase({ local: false, currentOrigin: 'https://192.168.1.40:8792' }), null);
  assert.equal(resolveApiBase({ local: false, currentOrigin: 'http://10.1.2.3:8771', search: '?ainour-api=https://api.nourchkair.com' }), null);
  assert.equal(resolveApiBase({ local: false, currentOrigin: 'https://nourchkair.com' }), 'https://api.nourchkair.com');
});
