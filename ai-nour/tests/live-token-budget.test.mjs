import test from 'node:test';
import assert from 'node:assert/strict';
import { concurrentTokenBudget } from '../src/live/token-budget.js';

test('a single session keeps the full Tier 1 headroom thresholds', () => {
  assert.deepEqual(concurrentTokenBudget({ activeSessions: 1 }), {
    tierTpm: 150_000,
    softLimit: 100_000,
    hardLimit: 125_000,
    activeSessions: 1
  });
});

test('concurrent sessions share the project TPM thresholds', () => {
  assert.deepEqual(concurrentTokenBudget({ activeSessions: 2 }), {
    tierTpm: 150_000,
    softLimit: 50_000,
    hardLimit: 62_500,
    activeSessions: 2
  });
  assert.deepEqual(concurrentTokenBudget({ activeSessions: 4 }), {
    tierTpm: 150_000,
    softLimit: 25_000,
    hardLimit: 31_250,
    activeSessions: 4
  });
});

test('invalid or absent lease counts fall back to one session and never exceed the base thresholds', () => {
  assert.equal(concurrentTokenBudget({ activeSessions: 0 }).activeSessions, 1);
  assert.equal(concurrentTokenBudget({ activeSessions: null }).activeSessions, 1);
  assert.equal(concurrentTokenBudget({ activeSessions: 999 }).activeSessions, 50);
  const budget = concurrentTokenBudget({ softLimit: 100_000, hardLimit: 125_000, activeSessions: 3 });
  assert.ok(budget.softLimit <= 100_000);
  assert.ok(budget.hardLimit <= 125_000);
  assert.ok(budget.softLimit < budget.hardLimit);
});
