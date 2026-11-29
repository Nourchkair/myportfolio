import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyTokenPressure,
  pruneUsageSamples,
  rollingInputTokens,
  tokenLimitsFromResponse,
  usageInputDelta
} from '../../src/ai-nour/token-monitor.js';

test('rolling input tokens use only the last 60 seconds', () => {
  const now = 1_800_000_000_000;
  const samples = [
    { at: now - 70_000, input: 50_000 },
    { at: now - 40_000, input: 10_000 },
    { at: now - 10_000, input: 2_500 }
  ];
  assert.equal(rollingInputTokens(samples, now), 12_500);
  assert.deepEqual(pruneUsageSamples(samples, now).map((sample) => sample.input), [10_000, 2_500]);
});

test('usage deltas handle cumulative growth and context compression resets', () => {
  assert.equal(usageInputDelta(0, 8_000), 8_000);
  assert.equal(usageInputDelta(8_000, 9_500), 1_500);
  assert.equal(usageInputDelta(9_500, 9_500), 0);
  assert.equal(usageInputDelta(30_000, 16_000), 16_000);
  assert.equal(usageInputDelta(30_000, 0), 0);
});

test('token pressure uses soft and hard headroom thresholds', () => {
  const limits = { softLimit: 100_000, hardLimit: 125_000 };
  assert.equal(classifyTokenPressure(0, limits), 'normal');
  assert.equal(classifyTokenPressure(99_999, limits), 'normal');
  assert.equal(classifyTokenPressure(100_000, limits), 'soft');
  assert.equal(classifyTokenPressure(124_999, limits), 'soft');
  assert.equal(classifyTokenPressure(125_000, limits), 'hard');
});

test('token limits come from the token response with safe defaults', () => {
  assert.deepEqual(tokenLimitsFromResponse({ tokenBudget: { tierTpm: 150_000, softLimit: 90_000, hardLimit: 120_000 } }), {
    tierTpm: 150_000,
    softLimit: 90_000,
    hardLimit: 120_000
  });
  assert.deepEqual(tokenLimitsFromResponse({}), {
    tierTpm: 150_000,
    softLimit: 100_000,
    hardLimit: 125_000
  });
});
