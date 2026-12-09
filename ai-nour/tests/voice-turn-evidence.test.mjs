import assert from 'node:assert/strict';
import test from 'node:test';
import { VoiceGateway } from '../src/live/gateway.js';
import { browserFrame } from '../src/live/gateway-protocol.js';
import { recoverableQuestion, responseTimeout } from '../src/live/response-watch.js';

function fixture({ automaticEndpointing = true } = {}) {
  const now = Date.now();
  const sent = [];
  const delivered = [];
  const upstream = { send: (frame) => sent.push(frame) };
  const active = {
    admittedAt: now, coveredUntil: now + 120_000, path: {},
    upstream, user: '', assistant: '', usage: { usdMicros: 0, inputTokens: 0, outputTokens: 0 }, amount: 50_000,
    inputBudget: { at: now, frames: 0, audioBytes: 0 }, tools: new Map(), minuteInput: 0
  };
  return {
    active, now, sent, delivered,
    receive: (frame) => VoiceGateway.prototype.receiveProvider.call({
      config: {
        limits: { maxMessageChars: 2000, liveInputTpmHardLimit: 125_000, maxConcurrentLiveSessions: 2 },
        rates: {
          liveTextInputPerMillion: 1,
          liveAudioInputPerMillion: 1,
          liveAudioOutputPerMillion: 1,
          liveTextOutputPerMillion: 1
        }
      },
      addUsage: VoiceGateway.prototype.addUsage,
      persist: VoiceGateway.prototype.persist,
      send: (_active, message) => { delivered.push(message); return true; }
    }, active, upstream, JSON.stringify(frame)),
    send: (frame) => VoiceGateway.prototype.receiveBrowser.call({
      config: {
        limits: { maxMessageChars: 2000, liveInputTpmHardLimit: 125_000, maxConcurrentLiveSessions: 2 },
        voiceGateway: { automaticEndpointing }
      },
      send: () => true
    }, active, JSON.stringify(frame))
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

test('automatic and legacy endpointing produce distinct ordered wire signals for the same resumed PCM', () => {
  const automatic = fixture({ automaticEndpointing: true });
  const legacy = fixture({ automaticEndpointing: false });
  const pcm = { realtimeInput: { audio: { data: 'AAA=', mimeType: 'audio/pcm;rate=16000' } } };
  const streamEnd = { realtimeInput: { audioStreamEnd: true } };

  automatic.send(pcm);
  automatic.send({ speechEnded: true });
  automatic.send(pcm);
  legacy.send(pcm);
  legacy.send(streamEnd);
  legacy.send(pcm);

  assert.deepEqual(automatic.sent.map((frame) => JSON.parse(frame)), [pcm, pcm]);
  assert.deepEqual(legacy.sent.map((frame) => JSON.parse(frame)), [pcm, streamEnd, pcm]);
});

test('legacy audioStreamEnd carries the same local endpoint evidence needed by bounded recovery', async () => {
  const voice = fixture({ automaticEndpointing: false });
  voice.send({ realtimeInput: { audioStreamEnd: true } });
  assert.ok(voice.active.localSpeechEndedAt);
  assert.ok(voice.active.responseWatch);
  assert.deepEqual(voice.sent.map(JSON.parse), [{ realtimeInput: { audioStreamEnd: true } }]);

  const question = 'What does Safiy do?';
  await voice.receive({ serverContent: { inputTranscription: { text: question, finished: true } } });
  voice.active.turnUsage = { usdMicros: 100, inputTokens: 24, outputTokens: 0 };
  voice.active.minuteInput = 0;
  await voice.receive({ serverContent: { turnComplete: true, turnCompleteReason: 'NEED_MORE_INPUT' } });

  assert.equal(voice.sent.length, 2);
  assert.equal(JSON.parse(voice.sent[1]).clientContent.turns[0].parts[0].text, question);
  assert.equal(voice.active.recoveryAttempted, true);
});

test('generationComplete without turnComplete remains pending and reaches a bounded no-progress deadline', async () => {
  const voice = fixture();
  voice.send({ speechEnded: true });
  await voice.receive({
    serverContent: {
      modelTurn: { parts: [{ inlineData: { data: 'AQD//wAA', mimeType: 'audio/pcm;rate=24000' } }] },
      generationComplete: true
    }
  });

  const watch = voice.active.responseWatch;
  assert.ok(watch?.progress);
  assert.equal(voice.active.turnSequence || 0, 0);
  assert.equal(voice.active.audioTurnPending, true);
  assert.equal(responseTimeout(voice.active, watch.progress + 24_999), null);
  assert.equal(responseTimeout(voice.active, watch.progress + 25_000), 'no_progress');
  assert.equal(voice.delivered[0].nupaTurn, 0);
});

test('duplicate provider completion cannot resettle usage or advance the turn sequence twice', async () => {
  const voice = fixture();
  voice.active.audioTurnPending = true;
  voice.active.turnUsage = { usdMicros: 70, inputTokens: 50, outputTokens: 20 };
  await voice.receive({
    serverContent: { turnComplete: true },
    usageMetadata: { promptTokenCount: 50, responseTokenCount: 20 }
  });
  const usageAfterFirstBoundary = { ...voice.active.usage };

  await voice.receive({
    serverContent: { turnComplete: true },
    usageMetadata: { promptTokenCount: 50, responseTokenCount: 20 }
  });

  assert.deepEqual(voice.active.usage, usageAfterFirstBoundary);
  assert.equal(voice.active.turnUsage, null);
  assert.equal(voice.active.turnSequence, 1);
  assert.equal(voice.active.path.duplicateProviderCompletions, 1);
  assert.equal(voice.delivered.length, 1);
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
