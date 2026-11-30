import test from 'node:test';
import assert from 'node:assert/strict';
import { concurrentTokenBudget } from '../src/live/token-budget.js';

test('a single-session deployment keeps the full Tier 1 thresholds', () => {
  assert.deepEqual(concurrentTokenBudget({ activeSessions: 1, maxConcurrent: 1 }), {
    tierTpm: 150_000,
    softLimit: 100_000,
    hardLimit: 125_000,
    activeSessions: 1,
    maxConcurrent: 1
  });
});

test('a two-session deployment gives every session the same bounded ceiling', () => {
  assert.deepEqual(concurrentTokenBudget({ activeSessions: 1, maxConcurrent: 2 }), {
    tierTpm: 150_000,
    softLimit: 64_800,
    hardLimit: 72_000,
    activeSessions: 1,
    maxConcurrent: 2
  });
  assert.deepEqual(concurrentTokenBudget({ activeSessions: 2, maxConcurrent: 2 }), {
    tierTpm: 150_000,
    softLimit: 64_800,
    hardLimit: 72_000,
    activeSessions: 2,
    maxConcurrent: 2
  });
});

test('a four-session deployment scales the fixed ceiling below the base thresholds', () => {
  assert.deepEqual(concurrentTokenBudget({ activeSessions: 4, maxConcurrent: 4 }), {
    tierTpm: 150_000,
    softLimit: 32_400,
    hardLimit: 36_000,
    activeSessions: 4,
    maxConcurrent: 4
  });
});

test('invalid lease/count values are clamped and never exceed the base thresholds', () => {
  assert.equal(concurrentTokenBudget({ activeSessions: 0, maxConcurrent: 2 }).activeSessions, 1);
  assert.equal(concurrentTokenBudget({ activeSessions: null, maxConcurrent: 2 }).activeSessions, 1);
  assert.equal(concurrentTokenBudget({ activeSessions: 999, maxConcurrent: 2 }).activeSessions, 2);
  const budget = concurrentTokenBudget({ softLimit: 100_000, hardLimit: 125_000, activeSessions: 2, maxConcurrent: 2 });
  assert.ok(budget.softLimit <= 100_000);
  assert.ok(budget.hardLimit <= 125_000);
  assert.ok(budget.softLimit < budget.hardLimit);
});
