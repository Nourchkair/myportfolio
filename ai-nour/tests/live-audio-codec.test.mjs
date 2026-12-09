import assert from 'node:assert/strict';
import test from 'node:test';
import {
  base64FromInt16,
  base64ToInt16,
  MIC_TARGET_RATE,
  parseAudioFormat,
  resampleTo16k
} from '../../src/ai-nour/live-audio-codec.js';

test('PCM codec preserves signed 16-bit samples as little-endian base64', () => {
  const input = new Int16Array([-32768, -1, 0, 1, 32767]);
  assert.deepEqual([...base64ToInt16(base64FromInt16(input))], [...input]);
  assert.equal(MIC_TARGET_RATE, 16000);
});

test('PCM decoder ignores an incomplete final byte', () => {
  assert.deepEqual([...base64ToInt16(btoa(String.fromCharCode(1, 0, 255)))], [1]);
});

test('resampler keeps the target rate, clamps amplitude and interpolates input', () => {
  const sameRate = resampleTo16k(new Float32Array([-1, -0.5, 0, 0.5, 1]), 16000);
  assert.deepEqual([...sameRate], [-32767, -16383, 0, 16383, 32767]);

  const downsampled = resampleTo16k(new Float32Array([0, 0.5, 1, 0.5, 0, -0.5]), 48000);
  assert.deepEqual([...downsampled], [0, 16383]);

  const clamped = resampleTo16k(new Float32Array([-2, 2]), 16000);
  assert.deepEqual([...clamped], [-32767, 32767]);
});

test('audio MIME parsing uses safe defaults and clamps provider values', () => {
  assert.deepEqual(parseAudioFormat('audio/pcm'), { sampleRate: 24000, channels: 1 });
  assert.deepEqual(parseAudioFormat('audio/pcm; rate=48000; channels=2'), { sampleRate: 48000, channels: 2 });
  assert.deepEqual(parseAudioFormat('audio/pcm; RATE=4000; channels=8'), { sampleRate: 8000, channels: 2 });
  assert.deepEqual(parseAudioFormat('audio/pcm; rate=192000; channels=0'), { sampleRate: 96000, channels: 1 });
});
