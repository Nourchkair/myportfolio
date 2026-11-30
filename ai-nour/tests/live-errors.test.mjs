import test from 'node:test';
import assert from 'node:assert/strict';
import { isPrepaymentDepleted, isQuotaCloseReason } from '../../src/ai-nour/live-errors.js';

test('quota close detection includes provider billing and prepayment wording', () => {
  for (const reason of [
    'You exceeded your current quota',
    'billing limit reached',
    'plan limit reached',
    'Your prepayment credits are depleted.',
    'Payment Required',
    'credits depleted'
  ]) {
    assert.equal(isQuotaCloseReason(reason), true, reason);
  }
  assert.equal(isQuotaCloseReason('The service is currently unavailable.'), false);
  assert.equal(isQuotaCloseReason(''), false);
});

test('prepayment depletion is distinguished from ordinary quota wording', () => {
  assert.equal(isPrepaymentDepleted('Your prepayment credits are depleted.'), true);
  assert.equal(isPrepaymentDepleted('Payment Required'), true);
  assert.equal(isPrepaymentDepleted('You exceeded your current quota'), false);
  assert.equal(isPrepaymentDepleted('The service is currently unavailable.'), false);
});
