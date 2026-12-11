import assert from 'node:assert/strict';
import test from 'node:test';
import { VoiceGateway } from '../src/live/gateway.js';
import { responseTimeout } from '../src/live/response-watch.js';

const AUDIO = { data: 'AQD//wAA', mimeType: 'audio/pcm;rate=24000' };

function fixture({ automaticEndpointing = true } = {}) {
  const now = Date.now();
  const sent = [];
  const delivered = [];
  const upstream = { send: (frame) => sent.push(frame) };
  const active = {
    admittedAt: now, coveredUntil: now + 120_000, path: {},
    upstream, user: '', assistant: '', usage: { usdMicros: 0, inputTokens: 0, outputTokens: 0 }, amount: 50_000,
    inputBudget: { at: now, frames: 0, audioBytes: 0 }, tools: new Map(), minuteInput: 0,
    session: { id: 'matrix-session', updatedAt: now }, owner: 'matrix-owner', conversationLease: 'matrix-lease',
    setup: { detected: 'en' }
  };
  return {
    active, now, sent, delivered,
    receive: (frame) => VoiceGateway.prototype.receiveProvider.call({
      config: {
        limits: { maxMessageChars: 2000, liveInputTpmHardLimit: 125_000, maxConcurrentLiveSessions: 2, sessionTtlMs: 86_400_000 },
        rates: {
          liveTextInputPerMillion: 1,
          liveAudioInputPerMillion: 1,
          liveAudioOutputPerMillion: 1,
          liveTextOutputPerMillion: 1
        }
      },
      db: { appendGatewayTurn: async () => true },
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

async function normalTurn(voice, index, { legacy = false } = {}) {
  const question = `Question ${index}: what does Safiy do?`;
  await voice.receive({ serverContent: { inputTranscription: { text: question, finished: true } } });
  voice.send(legacy ? { realtimeInput: { audioStreamEnd: true } } : { speechEnded: true });
  await voice.receive({
    serverContent: {
      modelTurn: { parts: [{ inlineData: AUDIO }] },
      generationComplete: true
    }
  });
  await voice.receive({
    serverContent: { turnComplete: true },
    usageMetadata: { promptTokenCount: 20, responseTokenCount: 4 }
  });
}

test('120 deterministic normal turns complete exactly once with no recovery or stale watch', async () => {
  const voice = fixture();
  for (let index = 0; index < 120; index += 1) {
    await normalTurn(voice, index);
    assert.equal(voice.active.turnSequence, index + 1, `turn ${index} sequence`);
    assert.equal(voice.active.responseWatch, null, `turn ${index} watch`);
    assert.equal(voice.active.audioTurnPending, false, `turn ${index} pending audio`);
    assert.equal(voice.active.recoveryAttempted !== true, true, `turn ${index} recovery`);
    assert.equal(voice.delivered.at(-1)?.nupaTurn, index, `turn ${index} delivery`);
  }
  assert.equal(voice.delivered.filter((message) => message.serverContent?.turnComplete).length, 120);
});

test('120 legacy endpointing turns follow the compatibility wire without losing a completion', async () => {
  const voice = fixture({ automaticEndpointing: false });
  for (let index = 0; index < 120; index += 1) {
    await normalTurn(voice, index, { legacy: true });
    assert.equal(voice.active.turnSequence, index + 1, `legacy turn ${index} sequence`);
    assert.equal(voice.active.responseWatch, null, `legacy turn ${index} watch`);
    assert.ok(voice.sent.some((frame) => JSON.parse(frame).realtimeInput?.audioStreamEnd === true));
  }
  assert.equal(voice.delivered.filter((message) => message.serverContent?.turnComplete).length, 120);
});

test('question-then-silence is classified as a timeout, not a completed turn', async () => {
  const voice = fixture();
  await voice.receive({ serverContent: { inputTranscription: { text: 'Can you explain the portfolio?', finished: true } } });
  voice.send({ speechEnded: true });
  const started = voice.active.responseWatch.started;
  assert.equal(responseTimeout(voice.active, started + 29_999), null);
  assert.equal(responseTimeout(voice.active, started + 30_000), 'first_output');
  assert.equal(voice.active.turnSequence || 0, 0);
  assert.equal(voice.delivered.some((message) => message.serverContent?.modelTurn || message.serverContent?.turnComplete), false);
});

test('one explicit no-answer boundary recovers once; later turns remain single-completion', async () => {
  const voice = fixture();
  const question = 'What does Safiy do?';
  await voice.receive({ serverContent: { inputTranscription: { text: question, finished: true } } });
  voice.send({ speechEnded: true });
  voice.active.turnUsage = { usdMicros: 100, inputTokens: 24, outputTokens: 0 };
  voice.active.minuteInput = 0;
  await voice.receive({ serverContent: { turnComplete: true, turnCompleteReason: 'NEED_MORE_INPUT' } });
  assert.equal(voice.active.recoveryAttempted, true);
  assert.equal(voice.sent.length, 1);
  assert.equal(JSON.parse(voice.sent[0]).clientContent.turns[0].parts[0].text, question);

  for (let index = 0; index < 20; index += 1) await normalTurn(voice, index);
  assert.equal(voice.active.recoveryAttempted, true);
  assert.equal(voice.delivered.filter((message) => message.serverContent?.turnComplete).length, 20);
  assert.equal(voice.active.turnSequence, 20);
});
