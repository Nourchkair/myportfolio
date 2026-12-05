// Default: run entirely offline against fixture sockets. The paid path needs
// an explicit flag, a verified PCM file, and an enabled owner-only pilot.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket as NodeSocket } from 'ws';
import { GoogleGenAI } from '../../src/ai-nour/vendor/genai.js';
import { openVoiceGateway } from '../../src/ai-nour/voice-gateway.js';
import { browserFrame, pcm16ByteLength } from '../src/live/gateway-protocol.js';

const origin = 'https://nourchkair.com';
const api = 'https://api.nourchkair.com';
const paid = process.argv.includes('--owner-only-paid-test');
const pcm = readFileSync(process.env.LIVE_COMPARISON_PCM);
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
assert.equal(sha256(pcm), 'e77af7e8506c96b094f07b6044911b1155973c4d3ca66769a68c081f744b2fef');
const CHUNK_BYTES = 640;
assert.equal(pcm.length, 219 * CHUNK_BYTES);
const expectedAudio = [];
for (let i = 0; i < pcm.length; i += CHUNK_BYTES) {
  expectedAudio.push({ audio: { data: pcm.subarray(i, i + CHUNK_BYTES).toString('base64'), mimeType: 'audio/pcm;rate=16000' } });
}
assert.ok(pcm.subarray(0, 10 * CHUNK_BYTES).every((byte) => byte === 0));
assert.ok(pcm.subarray(-45 * CHUNK_BYTES).every((byte) => byte === 0));
assert.ok(pcm.subarray(10 * CHUNK_BYTES, -45 * CHUNK_BYTES).some(Boolean));
const eos = { audioStreamEnd: true };
const text = 'Say hello in one short sentence as the guide to this portfolio.';
const textFrame = { turns: { role: 'user', parts: [{ text }] }, turnComplete: true };
const setup = {
  responseModalities: ['AUDIO'], maxOutputTokens: 4096, systemInstruction: { role: 'user', parts: [{ text: 'Offline fixture' }] },
  speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Sadachbia' } } },
  sessionResumption: {}, inputAudioTranscription: {}, outputAudioTranscription: {}
};

class OfflineSocket {
  static OPEN = 1;
  static CLOSING = 2;
  readyState = 1;
  bufferedAmount = 0;
  constructor(url) {
    this.gateway = new URL(url).hostname === 'api.nourchkair.com';
    queueMicrotask(() => {
      this.onopen?.({});
      if (this.gateway) {
        this.emit({ gateway: { traceId: '00000000-0000-4000-8000-000000000001' } });
        this.emit({ setupComplete: {} });
      }
    });
  }
  emit(message) {
    const data = JSON.stringify(message);
    queueMicrotask(() => this.onmessage?.({ data: this.gateway ? data : new Blob([data]) }));
  }
  send(raw) {
    const frame = JSON.parse(raw);
    if (frame.setup) {
      assert.equal(frame.setup.model, 'models/gemini-3.8-live');
      assert.equal(frame.setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Sadachbia');
      this.emit({ setupComplete: {} });
      return;
    }
    assert.ok(browserFrame(raw, new Map()));
    if (frame.clientContent?.turnComplete || frame.realtimeInput?.audioStreamEnd) {
      if (frame.realtimeInput?.audioStreamEnd) {
        this.emit({ voiceActivityDetectionSignal: { vadSignalType: 'VAD_SIGNAL_TYPE_EOS' } });
        this.emit({ serverContent: { inputTranscription: { text: 'Please introduce yourself as the guide to this portfolio.' } } });
      }
      this.emit({ serverContent: { modelTurn: { parts: [{ inlineData: { data: 'AQD//wAA', mimeType: 'audio/pcm;rate=24000' } }] } } });
      this.emit({ serverContent: { turnComplete: true }, usageMetadata: { promptTokenCount: 100, responseTokenCount: 25 } });
    }
    if (frame.end) this.close();
  }
  close() {
    this.readyState = 3;
    queueMicrotask(() => this.onclose?.({ code: 1000, wasClean: true }));
  }
}

let wire;
let socket;
const Socket = paid ? NodeSocket : OfflineSocket;
globalThis.WebSocket = class extends Socket {
  constructor(url, protocols) {
    super(url, protocols, new URL(url).hostname === 'api.nourchkair.com' ? { origin } : undefined);
    socket = this;
    if (paid) this.on('error', () => {});
  }
  send(raw) {
    const frame = JSON.parse(raw);
    if (frame.clientContent || frame.realtimeInput) wire.push(frame);
    return super.send(raw);
  }
};

function stage() {
  return { vad: 0, inputTranscript: '', outputTranscript: '', audioFrames: 0, audioBytes: 0, mime: [], turnComplete: false, usage: null };
}

async function until(predicate, timeout, description) {
  const limit = Date.now() + timeout;
  while (!predicate()) {
    if (Date.now() >= limit) throw new Error(`${description} timed out`);
    await delay(20);
  }
}

async function run(transport, options) {
  wire = [];
  socket = null;
  const record = { transport, setup: false, close: null, text: stage(), voice: stage() };
  const begin = performance.now();
  let current = record.text;
  let session;
  let setupTimeout;
  const callbacks = {
    onopen() {},
    onstatus(status) { if (status.traceId) record.traceId = status.traceId; },
    onmessage(message) {
      if (message.setupComplete) return;
      if (message.voiceActivity || message.voiceActivityDetectionSignal) current.vad++;
      const content = message.serverContent;
      current.inputTranscript += content?.inputTranscription?.text || '';
      current.outputTranscript += content?.outputTranscription?.text || '';
      current.turnComplete ||= Boolean(content?.turnComplete);
      for (const part of content?.modelTurn?.parts || []) {
        const audio = part.inlineData;
        if (!audio?.mimeType?.startsWith('audio/')) continue;
        const bytes = pcm16ByteLength(audio.data);
        if (!bytes) continue;
        current.audioFrames++;
        current.audioBytes += bytes;
        if (!current.mime.includes(audio.mimeType)) current.mime.push(audio.mimeType);
        current.firstAudioMs ??= Math.round(performance.now() - begin);
      }
      if (message.usageMetadata) {
        const usage = message.usageMetadata;
        current.usage = { input: usage.promptTokenCount, output: usage.responseTokenCount, thoughts: usage.thoughtsTokenCount };
      }
      if (message.toolCall) current.unexpectedTool = true;
    },
    onerror() { record.socketError = true; },
    onclose(event) { record.close = { code: event.code, clean: event.wasClean }; },
    ondiagnostic(summary) { record.close = { code: summary.closeCode }; }
  };
  try {
    if (transport === 'direct') {
      const sdk = new GoogleGenAI({ apiKey: options.token, httpOptions: { apiVersion: 'v1alpha' } });
      const connecting = sdk.live.connect({ model: options.model, config: options.config, callbacks });
      const deadline = new Promise((_, reject) => {
        setupTimeout = setTimeout(() => reject(new Error('setup deadline exceeded')), 8000);
      });
      session = await Promise.race([connecting, deadline]);
    } else {
      session = openVoiceGateway(api, options, callbacks);
      await session.ready;
    }
    record.setup = true;
    record.setupMs = Math.round(performance.now() - begin);
    session.sendClientContent(textFrame);
    const check = async (part, label) => {
      await until(() => (part.audioFrames && part.turnComplete && part.usage) || record.close || record.socketError || part.unexpectedTool,
        paid ? 10_000 : 1000, label);
      if (!part.audioFrames || !part.turnComplete || !part.usage || part.unexpectedTool) throw new Error(`${label} did not complete`);
    };
    await check(record.text, 'text-initiated audio');
    current = record.voice;
    for (const frame of expectedAudio) {
      if (record.close || record.socketError) throw new Error('Socket closed during fixture delivery');
      session.sendRealtimeInput(frame);
      if (paid) await delay(20);
    }
    session.sendRealtimeInput(eos);
    await check(record.voice, 'speech-initiated audio');
    if (!/introduce yourself|guide to this portfolio/i.test(record.voice.inputTranscript)) throw new Error('Intended spoken fixture was not recognized');
  } catch (error) {
    // Do not print upstream SDK error strings, which may contain a token URL.
    record.failure = record.setup && /^(text-initiated|speech-initiated|Intended|Socket closed)/.test(error.message)
      ? error.message : record.setup ? 'transport failed after setup' : 'setup did not complete';
  } finally {
    clearTimeout(setupTimeout);
    if (session || socket) {
      if (session) await session.close();
      else socket.close();
      await until(() => record.close, 3500, 'socket close').catch(() => {});
      if (paid && !record.close) socket?.terminate();
    }
    const sent = wire.filter(frame => frame.realtimeInput?.audio);
    record.sent = { textTurns: wire.filter(frame => frame.clientContent?.turnComplete).length, frames: sent.length,
      audioSha256: sha256(Buffer.concat(sent.map(frame => Buffer.from(frame.realtimeInput.audio.data, 'base64')))),
      streamEnds: wire.filter(frame => frame.realtimeInput?.audioStreamEnd).length };
    console.log(JSON.stringify(record));
  }
  if (record.failure) throw new Error(`${transport}: ${record.failure}; stop testing`);
  assert.equal(record.close?.code, 1000, `${transport}: socket did not close normally; stop testing`);
  assert.deepEqual(wire, [{ clientContent: { turns: [textFrame.turns], turnComplete: true } },
    ...expectedAudio.map(realtimeInput => ({ realtimeInput })), { realtimeInput: eos }]);
}

async function call(path, owner, body) {
  const response = await fetch(`${api}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { origin, 'x-owner-token': owner, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(25_000)
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(`${path}: ${response.status} (${result.error?.code || 'unknown'})`);
  }
  return response.json();
}

if (!paid) {
  await run('direct', { token: 'auth_tokens/offline', model: 'gemini-3.8-live', config: setup });
  await run('gateway', { ticket: 'offline', gatewayId: 'offline' });
} else {
  const { ownerToken } = JSON.parse(readFileSync(process.env.LIVE_COMPARISON_OWNER_FILE, 'utf8'));
  const meta = await call('/api/meta', ownerToken);
  assert.equal(meta.voiceGatewayPilot, true);
  assert.deepEqual([meta.models.live, meta.models.voice], ['gemini-3.8-live', 'Sadachbia']);
  const { session } = await call('/api/session', ownerToken, { locale: 'en', consent: {
    age18: true, termsAccepted: true, privacyAccepted: true, acceptedAction: 'lets_explore',
    termsVersion: '2026-12-05-v1.8', privacyVersion: '2026-12-05-v1.8', acceptedAt: new Date().toISOString()
  } });
  const request = { sessionId: session.id, locale: 'en', portfolioContext: { section: 'home' } };
  const direct = await call('/api/live/pilot-comparison-token', ownerToken, request);
  await run('direct', direct);
  // The browser credential remains an exposure until its fenced lease expires.
  await delay(Math.max(0, direct.leaseUntil - Date.now()) + 350);
  const ticket = await call('/api/live/gateway-ticket', ownerToken, request);
  await run('gateway', ticket);
}
