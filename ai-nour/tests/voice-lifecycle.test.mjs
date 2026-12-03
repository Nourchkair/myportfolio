import test from 'node:test';
import assert from 'node:assert/strict';
import { boundedVoiceOperation, transientVoiceFailure } from '../../src/ai-nour/voice-lifecycle.js';
import { startResponse, progressResponse, responseTimeout } from '../src/live/response-watch.js';

test('response deadlines distinguish silence, stalled output and a hard limit despite progress', () => {
  const active = {};
  const limits = { first: 30, progress: 25, hard: 120 };
  startResponse(active, 10);
  startResponse(active, 30);
  assert.equal(responseTimeout(active, 39, limits), null);
  assert.equal(responseTimeout(active, 40, limits), 'first_output');
  progressResponse(active, 35);
  assert.equal(responseTimeout(active, 59, limits), null);
  assert.equal(responseTimeout(active, 60, limits), 'no_progress');
  progressResponse(active, 129);
  assert.equal(responseTimeout(active, 130, limits), 'turn_deadline');
  active.responseWatch = null;
  assert.equal(responseTimeout(active, 500, limits), null);
});

test('recoverable structured codes exclude terminal policy and accounting failures', () => {
  for (const reason of ['PROVIDER_CLOSE', 'TRANSPORT_ERROR', 'SETUP_TIMEOUT', 'VOICE_RESPONSE_TIMEOUT', 'DISCONNECTED']) {
    assert.equal(transientVoiceFailure(reason), true, reason);
  }
  for (const reason of ['ENDED', 'BUDGET_EXCEEDED', 'VOICE_ALLOWANCE_EXHAUSTED', 'LIVE_SESSION_LIMIT', 'PROVIDER_QUOTA',
    'PROVIDER_BILLING', 'PROVIDER_CREDENTIALS', 'FORBIDDEN', 'INVALID_FRAME', 'CLOSE_UNCONFIRMED', 'MICROPHONE_TIMEOUT']) {
    assert.equal(transientVoiceFailure(reason), false, reason);
  }
});

test('ending a pending microphone operation disposes a late stream without waiting for permission', async () => {
  const controller = new AbortController();
  const microphone = Promise.withResolvers();
  const disposed = [];
  const operation = boundedVoiceOperation(controller.signal, 1000, 'MICROPHONE_TIMEOUT', () => microphone.promise, (value) => disposed.push(value));
  await Promise.resolve();
  controller.abort();
  await assert.rejects(operation, { code: 'ENDED' });
  microphone.resolve('late-stream');
  await new Promise(setImmediate);
  assert.deepEqual(disposed, ['late-stream']);
});

test('a setup operation that never resolves stops waiting at its deadline', async () => {
  await assert.rejects(boundedVoiceOperation(undefined, 2, 'SETUP_TIMEOUT', () => new Promise(() => {})), { code: 'SETUP_TIMEOUT' });
});
