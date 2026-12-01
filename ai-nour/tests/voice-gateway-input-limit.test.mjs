import assert from 'node:assert/strict';
import test from 'node:test';
import { consumeGatewayInputBudget, createGatewayInputBudget } from '../src/live/gateway-input-limit.js';

const epoch = Date.UTC(2026, 11, 1);

test('normal 20 ms microphone frames remain below the sustained input limits', () => {
  const budget = createGatewayInputBudget(epoch);
  for (let frame = 0; frame < 300; frame++) {
    assert.deepEqual(consumeGatewayInputBudget(budget, {
      now: epoch + frame * 20,
      audioBytes: 640
    }), { allowed: true });
  }
});

test('a short buffered packet burst is tolerated without raising sustained limits', () => {
  const budget = createGatewayInputBudget(epoch);
  for (let frame = 0; frame < 100; frame++) {
    assert.deepEqual(consumeGatewayInputBudget(budget, {
      now: epoch + frame * 20,
      audioBytes: 640
    }), { allowed: true });
  }

  for (let frame = 0; frame < 150; frame++) {
    assert.deepEqual(consumeGatewayInputBudget(budget, {
      now: epoch + 2000,
      audioBytes: 640
    }), { allowed: true });
  }

  for (let frame = 1; frame <= 100; frame++) {
    assert.deepEqual(consumeGatewayInputBudget(budget, {
      now: epoch + 2000 + frame * 20,
      audioBytes: 640
    }), { allowed: true });
  }
});

test('a new connection starts with no more than the original one-second burst allowance', () => {
  const budget = createGatewayInputBudget(epoch);
  for (let frame = 0; frame < 100; frame++) {
    assert.deepEqual(consumeGatewayInputBudget(budget, { now: epoch, audioBytes: 0 }), { allowed: true });
  }
  assert.deepEqual(consumeGatewayInputBudget(budget, { now: epoch, audioBytes: 0 }), {
    allowed: false,
    scope: 'frames_per_second'
  });
});

test('sustained frame flooding still exhausts the rate budget', () => {
  const budget = createGatewayInputBudget(epoch);
  let blocked;
  for (let frame = 0; frame < 1000; frame++) {
    const result = consumeGatewayInputBudget(budget, { now: epoch + frame * 6 });
    if (!result.allowed) {
      blocked = result;
      break;
    }
  }
  assert.equal(blocked?.scope, 'frames_per_second');
});

test('sustained audio bandwidth above the configured ceiling is still rejected', () => {
  const budget = createGatewayInputBudget(epoch);
  let blocked;
  for (let frame = 0; frame < 500; frame++) {
    const result = consumeGatewayInputBudget(budget, {
      now: epoch + frame * 20,
      audioBytes: 1600
    });
    if (!result.allowed) {
      blocked = result;
      break;
    }
  }
  assert.equal(blocked?.scope, 'audio_bytes_per_second');
});
