import assert from 'node:assert/strict';
import test from 'node:test';
import { usageDelta, usageTotals } from '../../src/ai-nour/live-usage.js';

test('Live usage totals normalize text and audio modalities', () => {
  assert.deepEqual(usageTotals({
    promptTokensDetails: [
      { modality: 'TEXT', tokenCount: 120 },
      { modality: 'AUDIO', tokenCount: '40' }
    ],
    responseTokensDetails: [{ modality: 'audio', tokenCount: 18 }],
    thoughtsTokenCount: 7
  }), { text: 120, audioIn: 40, audioOut: 18, thoughts: 7 });
});

test('Live usage totals safely default missing provider metadata', () => {
  assert.deepEqual(usageTotals(), { text: 0, audioIn: 0, audioOut: 0, thoughts: 0 });
  assert.deepEqual(usageTotals({ promptTokensDetails: [], responseTokensDetails: [] }),
    { text: 0, audioIn: 0, audioOut: 0, thoughts: 0 });
});

test('Live usage deltas are non-negative and account for absent prior totals', () => {
  assert.deepEqual(usageDelta(
    { text: 150, audioIn: 60, audioOut: 25, thoughts: 9 },
    { text: 100, audioIn: 70, audioOut: 10, thoughts: 12 }
  ), { textInput: 50, audioInput: 0, audioOutput: 15, thoughtsTokenCount: 0 });
  assert.deepEqual(usageDelta(
    { text: 4, audioIn: 5, audioOut: 6, thoughts: 7 }
  ), { textInput: 4, audioInput: 5, audioOutput: 6, thoughtsTokenCount: 7 });
});
