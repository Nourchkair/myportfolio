import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GoogleGenAI } from '../../src/ai-nour/vendor/genai.js';
import { openVoiceGateway } from '../../src/ai-nour/voice-gateway.js';
import { browserFrame, gatewaySetup, GEMINI_LIVE_RPC, pcm16ByteLength } from '../src/live/gateway-protocol.js';
import { cleanGatewayBrowserTrace } from '../src/live/gateway-diagnostic.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/live-direct-wire.json', import.meta.url)));
const traceId = '00000000-0000-4000-8000-000000000001';

test('the vendored direct SDK and gateway produce matching conversation frames offline', async (t) => {
  const sockets = [];
  const sent = [];
  class Socket {
    static OPEN = 1;
    static CLOSING = 2;
    bufferedAmount = 0;
    readyState = Socket.OPEN;
    constructor(url) {
      this.url = new URL(url);
      sockets.push(this);
      queueMicrotask(() => this.onopen({}));
    }
    send(raw) {
      const frame = JSON.parse(raw);
      sent.push(frame);
      if (frame.setup) queueMicrotask(() => this.receive({ setupComplete: {} }, true));
    }
    receive(message, binary = false) {
      const text = JSON.stringify(message);
      this.onmessage({ data: binary ? new Blob([text]) : text });
    }
    close() {
      this.readyState = 3;
      queueMicrotask(() => this.onclose({ code: 1000, wasClean: true }));
    }
  }
  const originalSocket = globalThis.WebSocket;
  globalThis.WebSocket = Socket;
  t.after(() => { globalThis.WebSocket = originalSocket; });
  const ai = new GoogleGenAI({ apiKey: 'auth_tokens/offline-fixture', httpOptions: { apiVersion: 'v1alpha' } });
  const { setup } = fixture;
  const direct = await ai.live.connect({
    model: setup.model,
    config: { ...setup.generationConfig, systemInstruction: 'Fixture', tools: setup.tools,
      contextWindowCompression: setup.contextWindowCompression, inputAudioTranscription: {}, outputAudioTranscription: {} },
    callbacks: { onopen() {}, onmessage() {}, onerror() {}, onclose() {} }
  });
  const sendTurn = (session) => {
    const { turns, turnComplete } = fixture.context.clientContent;
    session.sendClientContent({ turns: turns[0], turnComplete });
    session.sendRealtimeInput(fixture.audio.realtimeInput);
    session.sendRealtimeInput(fixture.streamEnd.realtimeInput);
    // Live API docs permit audio to resume after audioStreamEnd flushes cached audio.
    session.sendRealtimeInput(fixture.audio.realtimeInput);
    session.sendToolResponse(fixture.toolReply.toolResponse);
  };
  sendTurn(direct);
  direct.close();
  assert.ok(sockets[0].url.pathname.endsWith(`/${fixture.rpc}`));
  assert.equal(GEMINI_LIVE_RPC + 'Constrained', fixture.rpc);
  assert.deepEqual(sent.shift(), { setup });
  assert.deepEqual(sent, [fixture.context, fixture.audio, fixture.streamEnd, fixture.audio, fixture.toolReply]);

  const relaySetup = gatewaySetup({ liveModel: setup.model }, {
    voice: 'Sadachbia', systemInstruction: 'Fixture', tools: setup.tools[0].functionDeclarations,
    contextWindowCompression: setup.contextWindowCompression
  }).setup;
  const { sessionResumption, generationConfig, ...rest } = relaySetup;
  const { maxOutputTokens, ...sharedConfig } = generationConfig;
  assert.equal(maxOutputTokens, 4096);
  assert.deepEqual(sessionResumption, {});
  assert.deepEqual({ ...rest, generationConfig: sharedConfig }, setup);

  sent.length = 0;
  const received = [];
  let report;
  const relay = openVoiceGateway('https://example.invalid', { gatewayId: 'mock', ticket: 'mock' }, {
    onopen() {}, onmessage(message) { received.push(message); }, onstatus() {}, onclose() {},
    ondiagnostic(trace) { report = trace; }
  });
  const socket = sockets.at(-1);
  // Let onopen run before closing, so the heartbeat is always cleared.
  await Promise.resolve();
  socket.receive({ gateway: { traceId } });
  socket.receive({ setupComplete: {} });
  await relay.ready;
  relay.noteMicGraph();
  relay.noteMicFrame();
  sendTurn(relay);
  for (const frame of sent) {
    assert.deepEqual(browserFrame(JSON.stringify(frame), new Map([['f1', 'fixture']])), frame);
  }
  assert.deepEqual(sent, [fixture.context, fixture.audio, fixture.streamEnd, fixture.audio, fixture.toolReply]);
  assert.equal(pcm16ByteLength(fixture.audio.realtimeInput.audio.data), 6);
  const output = {
    nupaTurn: 0,
    serverContent: {
      modelTurn: { parts: [{ inlineData: { data: 'AQD//wAA', mimeType: 'audio/pcm;rate=24000' } }] },
      generationComplete: true
    }
  };
  socket.receive(output);
  socket.receive({
    nupaTurn: 0,
    serverContent: { modelTurn: { parts: [{ text: 'A text-only model part.' }], role: 'model' }, generationComplete: true }
  });
  socket.receive({ serverContent: { turnComplete: true }, usageMetadata: { promptTokenCount: 105, responseTokenCount: 25 } });
  await new Promise((resolve) => setImmediate(resolve));
  relay.noteSpeechEnded();
  relay.notePlaybackScheduled();
  relay.notePlaybackRunning();
  const closed = relay.close();
  assert.deepEqual(sent.at(-1), { end: true });
  socket.close();
  await closed;
  assert.deepEqual(received[0], output);
  assert.equal(received[2].usageMetadata.promptTokenCount, 105);
  assert.equal(report.traceId, traceId);
  assert.equal(report.audioFrames, 2);
  assert.equal(report.audioBytes, 12);
  assert.equal(report.streamEnds, 1);
  assert.equal(report.speechEnds, 1);
  assert.equal(report.outputFrames, 1);
  assert.equal(report.usageFrames, 1);
  assert.equal(report.stages.filter(({ stage }) => stage === 'audioReceived').length, 1);
  assert.equal(report.stages.filter(({ stage }) => stage === 'generationComplete').length, 2);
  assert.ok(report.audioSentMs <= report.streamEndMs && report.firstOutputMs <= report.audioScheduledMs);
  assert.ok(report.speechEndedMs >= 0);
  assert.ok(report.firstAudibleMs >= 0);
  assert.equal(report.stages.filter(({ stage }) => stage === 'speechEnded').length, 1);
});

test('gateway diagnostic report retains only bounded numeric fields and its correlation ID', () => {
  assert.deepEqual(cleanGatewayBrowserTrace({
    traceId, audioFrames: 101.5, audioBytes: 1e9, streamEndMs: -1, firstOutputMs: 'untrusted',
    speechEndedMs: 12.4, firstAudibleMs: 11.6, audio: 'sensitive', token: 'sensitive',
    transcript: 'sensitive', closeReason: 'sensitive'
  }), { traceId, audioFrames: 102, audioBytes: 100_000_000, speechEndedMs: 12, firstAudibleMs: 12 });
  assert.equal(cleanGatewayBrowserTrace({ traceId: 'not-a-valid-id' }), null);
});

test('browser timeline accepts only known stages, integral turn ordinals and relative time', () => {
  const trace = cleanGatewayBrowserTrace({ traceId, stages: [
    { stage: 'speechEnds', turn: 2, ms: 3000, transcript: 'must not be retained' },
    { stage: 'arbitrary text', turn: 2, ms: 3001 },
    { stage: 'turnComplete', turn: -1, ms: 5000 }
  ] });
  assert.deepEqual(trace.stages, [{ stage: 'speechEnds', turn: 2, ms: 3000 }]);
});
