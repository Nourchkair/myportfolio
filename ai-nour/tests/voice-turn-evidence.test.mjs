import assert from 'node:assert/strict';
import test from 'node:test';
import { VoiceGateway } from '../src/live/gateway.js';
import { browserFrame } from '../src/live/gateway-protocol.js';
import { recoverableQuestion, responseTimeout } from '../src/live/response-watch.js';

function fixture() {
  const now = Date.now();
  const sent = [];
  const upstream = { send: (frame) => sent.push(frame) };
  const active = {
    admittedAt: now, coveredUntil: now + 120_000, path: {},
    upstream, user: '', assistant: '', usage: { usdMicros: 0, inputTokens: 0, outputTokens: 0 }, amount: 50_000,
    inputBudget: { at: now, frames: 0, audioBytes: 0 }
  };
  return {
    active, now, sent,
    receive: (frame) => VoiceGateway.prototype.receiveProvider.call({
      config: { limits: { maxMessageChars: 2000, liveInputTpmHardLimit: 125_000, maxConcurrentLiveSessions: 2 } },
      addUsage: VoiceGateway.prototype.addUsage, send: () => true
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

test('recovery requires a finalized question and an explicit provider no-answer boundary', () => {
  const active = { user: 'What does Safiy do?', transcriptionFinished: true, localSpeechEndedAt: 1000 };
  const complete = { turnCompleteReason: 'NEED_MORE_INPUT' };
  assert.equal(recoverableQuestion(active, complete, 1200), active.user);
  assert.equal(recoverableQuestion(active, {}, 1200), null);
  assert.equal(recoverableQuestion({ ...active, responseWatch: { progress: 1100 } }, complete, 1200), null);
  assert.equal(recoverableQuestion({ ...active, recoveryAttempted: true }, complete, 1200), null);
  assert.equal(recoverableQuestion({ ...active, transcriptionFinished: false }, complete, 1200), null);
});

test('the relay can recover an admitted no-answer turn once without saving a second visitor input', async () => {
  const voice = fixture();
  const question = 'What does Safiy do?';
  await voice.receive({ serverContent: { inputTranscription: { text: question, finished: true } } });
  voice.send({ speechEnded: true });
  voice.active.turnUsage = { usdMicros: 100, inputTokens: 24, outputTokens: 0 };
  voice.active.minuteInput = 0;
  await voice.receive({ serverContent: { turnComplete: true, turnCompleteReason: 'NEED_MORE_INPUT' } });
  assert.equal(voice.sent.length, 1);
  assert.equal(JSON.parse(voice.sent[0]).clientContent.turns[0].parts[0].text, question);
  assert.equal(voice.active.user, question);
  assert.equal(voice.active.usage.usdMicros, 100);
  assert.equal(voice.active.recoveryAttempted, true);
});
