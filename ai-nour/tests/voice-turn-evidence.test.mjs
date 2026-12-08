import assert from 'node:assert/strict';
import test from 'node:test';
import { VoiceGateway } from '../src/live/gateway.js';
import { browserFrame } from '../src/live/gateway-protocol.js';
import { responseTimeout } from '../src/live/response-watch.js';

function fixture() {
  const now = Date.now();
  const sent = [];
  const upstream = { send: (frame) => sent.push(frame) };
  const active = {
    admittedAt: now, coveredUntil: now + 120_000, path: {},
    upstream, user: '', assistant: '', usage: { usdMicros: 0 }, amount: 50_000,
    inputBudget: { at: now, frames: 0, audioBytes: 0 }
  };
  return {
    active, now, sent,
    receive: (frame) => VoiceGateway.prototype.receiveProvider.call({
      config: { limits: { maxMessageChars: 2000 } }, send: () => true
    }, active, upstream, JSON.stringify(frame)),
    send: (frame) => VoiceGateway.prototype.receiveBrowser.call({}, active, JSON.stringify(frame))
  };
}

test('transcript-only stalls identify an unresolved endpoint without finalizing input', async () => {
  const voice = fixture();
  await voice.receive({ serverContent: { inputTranscription: { text: 'What is Safiy?' } } });
  assert.equal(responseTimeout(voice.active, voice.now + 119_000), null);
  assert.equal(responseTimeout(voice.active, voice.now + 121_000), 'endpoint_unresolved');
  assert.deepEqual(voice.sent, []);
});

test('local end evidence is not forwarded or submitted twice', () => {
  const voice = fixture();
  voice.send({ speechEnded: true });
  const watch = voice.active.responseWatch;
  voice.send({ speechEnded: true });
  assert.ok(watch);
  assert.equal(voice.active.responseWatch, watch);
  assert.equal(responseTimeout(voice.active, voice.now + 31_000), 'first_output');
  assert.deepEqual(voice.sent, []);
  assert.equal(browserFrame('{"speechEnded":true,"ping":true}'), null);
});
