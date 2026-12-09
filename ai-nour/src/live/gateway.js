import { loadConfig } from '../config.js';
import { createDb } from '../db/index.js';
import { AppError } from '../http/errors.js';
import { json } from '../http/json.js';
import { requireLive, requireText } from '../controls/flags.js';
import { detectLocale, getOwnedSession, requireCurrentConsent } from '../sessions/manager.js';
import { buildLiveSetup } from '../services/conversation.js';
import { createGatewayLedger, voicePeriodEnd, VOICE_SLICE_MS } from './gateway-ledger.js';
import { browserFrame, gatewaySetup, gatewayUsage, GATEWAY_PROTOCOL, GEMINI_LIVE_RPC, pcm16ByteLength } from './gateway-protocol.js';
import { consumeGatewayInputBudget, createGatewayInputBudget } from './gateway-input-limit.js';
import { gatewayOwnerAllowed, gatewayUpgradeAllowed } from './gateway-access.js';
import { isPrepaymentDepleted, isQuotaCloseReason } from '../../../src/ai-nour/live-errors.js';
import { observeResponseInput, progressResponse, recoverableQuestion, responseTimeout, startResponse } from './response-watch.js';
import { markVoiceStage } from './gateway-diagnostic.js';
import { sha256Hex } from '../auth/secure.js';

const SETUP_MS = 12_000;
const HEARTBEAT_MS = 12_000;
const IDLE_MS = 120_000;
const RESUME_MS = 2 * 60 * 60_000;
const SETUP_HOLD = 20_000;
const OUTPUT_HEADROOM = 50_000;
const CLOSE_MS = 2_000;

function close(socket, code, reason) {
  try { socket?.close(code, reason); } catch {}
}

function mark(active, field, now = Date.now()) {
  active.path[field] ??= now - active.admittedAt;
}

function count(active, field, amount = 1) {
  active.path[field] = (active.path[field] || 0) + amount;
}

export class VoiceGateway {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.config = loadConfig(env);
    this.db = createDb(env.DB);
    this.ledger = createGatewayLedger(env.DB, this.config);
    this.decoder = new TextDecoder();
  }

  async fetch(request) {
    if (!gatewayUpgradeAllowed(this.config)) return json({ error: { code: 'UNAVAILABLE' } }, 503);
    try {
      const path = new URL(request.url).pathname;
      if (path === '/ticket') return await this.issue(await request.json());
      if (path === '/connect') return await this.connect(request);
      return json({ error: { code: 'NOT_FOUND' } }, 404);
    } catch (error) {
      if (error instanceof AppError) return json({ error: { code: error.code, message: error.message, details: error.details } }, error.status);
      return json({ error: { code: 'UNAVAILABLE', message: 'Voice gateway unavailable' } }, 503);
    }
  }

  async issue({ owner, sessionId, locale, portfolioContext, origin }) {
    if (!gatewayOwnerAllowed(this.config, owner)) throw new AppError(403, 'FORBIDDEN', 'Voice gateway unavailable');
    if (this.active) throw new AppError(409, 'LIVE_SESSION_LIMIT', 'Voice is already active');
    const periodEnd = voicePeriodEnd(Date.now(), this.config.voiceGateway.resetMinuteUtc);
    const remainingMs = await this.ledger.remaining(owner, periodEnd);
    if (!remainingMs) throw new AppError(409, 'VOICE_ALLOWANCE_EXHAUSTED', 'Voice allowance exhausted', { resetsAt: periodEnd });
    const ticket = crypto.randomUUID();
    await this.state.storage.put('ticket', { ticket, owner, sessionId, locale, portfolioContext, origin, expiresAt: Date.now() + 15_000 });
    if (!this.active) await this.state.storage.setAlarm(Date.now() + 16_000);
    return json({ ticket, sessionId, remainingMs, resetsAt: periodEnd });
  }

  async connect(request) {
    if (this.active) throw new AppError(409, 'LIVE_SESSION_LIMIT', 'Voice is already active');
    this.active = { pending: true };
    let lease;
    try {
      const ticket = await this.state.storage.transaction(async (tx) => {
        const record = await tx.get('ticket');
        if (!record || record.ticket !== request.headers.get('x-voice-ticket')
          || record.origin !== request.headers.get('origin') || record.expiresAt <= Date.now()
          || !gatewayOwnerAllowed(this.config, record.owner)) return null;
        await tx.delete('ticket');
        return record;
      });
      if (!ticket) throw new AppError(401, 'INVALID_TICKET', 'Voice ticket is invalid or expired');
      const flags = await requireLive(this.db);
      let session = await getOwnedSession({ db: this.db, sessionId: ticket.sessionId, ownerHash: ticket.owner });
      requireCurrentConsent(session, this.config);
      const now = Date.now();
      const periodEnd = voicePeriodEnd(now, this.config.voiceGateway.resetMinuteUtc);
      const [browser, relay] = Object.values(new WebSocketPair());
      const upgrade = () => new Response(null, { status: 101, webSocket: browser, headers: { 'Sec-WebSocket-Protocol': GATEWAY_PROTOCOL } });
      let admission, setup;
      try {
        const token = crypto.randomUUID();
        if (!await this.db.acquireConversation(session.id, token, now, 15 * 60_000)) {
          throw new AppError(409, 'CONVERSATION_BUSY', 'Another tab is using this conversation');
        }
        lease = { sessionId: session.id, token };
        session = await getOwnedSession({ db: this.db, sessionId: session.id, ownerHash: ticket.owner });
        requireCurrentConsent(session, this.config);
        setup = await buildLiveSetup({ db: this.db, config: this.config, flags, session, locale: ticket.locale, body: ticket, now });
        admission = await this.ledger.admit({ owner: ticket.owner, sessionId: session.id, now, periodEnd,
          amount: Math.max(SETUP_HOLD, OUTPUT_HEADROOM) });
      } catch (error) {
        if (!(error instanceof AppError)) throw error;
        relay.accept();
        relay.send(JSON.stringify({ gateway: { ended: true, code: error.code, ...error.details } }));
        close(relay, 1000, 'Voice unavailable');
        return upgrade();
      }
      relay.accept();
      const active = {
        ...admission, owner: ticket.owner, relay, session, setup, admittedAt: now,
        conversationLease: lease.token,
        lastTraffic: now, lastActivity: now, tools: new Map(), retiredTools: new Map(), user: '', assistant: '',
        inputBudget: createGatewayInputBudget(now), bytesIn: 0, bytesOut: 0, path: {},
        usage: { usdMicros: 0, inputTokens: 0, outputTokens: 0 }, missingUsage: false
      };
      this.active = active;
      lease = null;
      this.send(active, { gateway: { traceId: active.id, typedTurns: 1, playbackReceipts: 1,
        ...(this.config.voiceGateway.automaticEndpointing ? { automaticEndpointing: 1 } : {}) } });
      const browserEnded = () => { void this.end(active, 'DISCONNECTED'); };
      relay.addEventListener('message', (event) => this.receiveBrowser(active, event.data));
      relay.addEventListener('close', browserEnded);
      relay.addEventListener('error', browserEnded);
      // A non-hibernating socket can still be evicted. Recover the hold via
      // D1 after its fenced lease expires; never reconstruct an open socket.
      await this.state.storage.setAlarm(active.leaseUntil);
      active.timer = setTimeout(() => { void this.end(active, 'SETUP_TIMEOUT'); }, SETUP_MS);
      void this.openUpstream(active);
      return upgrade();
    } finally {
      if (lease) await this.db.releaseConversation(lease.sessionId, lease.token).catch(() => {});
      if (this.active?.pending) this.active = null;
    }
  }

  async openUpstream(active) {
    try {
      const resume = await this.state.storage.get('resume');
      const handle = resume?.sessionId === active.session.id && resume.updatedAt === active.session.updatedAt
        && resume.expiresAt > Date.now() ? resume.handle : null;
      active.resuming = Boolean(handle);
      await this.dial(active, handle);
    } catch (error) {
      if (this.config.appEnv === 'development' && this.env.VOICE_GATEWAY_MOCK_ORIGIN) console.warn('Local voice mock could not connect', error);
      active.providerFailure = active.upstream ? 'setup_send' : 'upgrade';
      await this.end(active, active.providerTerminal || 'PROVIDER_ERROR');
    }
  }

  async dial(active, handle) {
    const mock = this.config.appEnv === 'development' && this.env.VOICE_GATEWAY_MOCK_ORIGIN;
    const upstream = mock ? new URL('/live', mock) : new URL(`/ws/${GEMINI_LIVE_RPC}`, 'https://generativelanguage.googleapis.com');
    if (!mock) upstream.searchParams.set('key', this.config.gemini.apiKey);
    active.dialing = true;
    const abort = new AbortController();
    active.abort = abort;
    let response;
    try {
      response = await fetch(upstream, { headers: { Upgrade: 'websocket' }, signal: abort.signal, redirect: 'manual' });
    } finally {
      active.dialing = false;
      active.abort = null;
    }
    const socket = response.webSocket;
    if (!socket) {
      active.providerStatus = response.status;
      active.providerTerminal = ({ 401: 'PROVIDER_CREDENTIALS', 403: 'PROVIDER_CREDENTIALS', 402: 'PROVIDER_BILLING', 429: 'PROVIDER_QUOTA' })[response.status];
      throw new Error('Upstream upgrade failed');
    }
    active.upstream = socket;
    mark(active, 'providerUpgradeMs');
    socket.binaryType = 'arraybuffer';
    socket.accept();
    socket.addEventListener('close', (event) => {
      active.providerCloseCode = event.code;
      active.providerCloseClean = event.wasClean === true;
      active.providerTerminal = isPrepaymentDepleted(event.reason) ? 'PROVIDER_BILLING'
        : isQuotaCloseReason(event.reason) || event.code === 4429 ? 'PROVIDER_QUOTA'
        : [1008, 4401, 4403].includes(event.code) ? 'PROVIDER_REJECTED' : null;
      mark(active, 'providerClosedMs');
      void this.upstreamClosed(active, socket).catch((error) => {
        if (mock) console.warn('Local voice mock close failed', error);
        void this.end(active, 'PROVIDER_ERROR');
      });
    });
    // Workers also delivers a close event on a WebSocket error. Let that
    // event decide whether to retry a rejected resumption handle.
    socket.addEventListener('message', (event) => {
      active.queued = (active.queued || 0) + 1;
      if (active.queued > 120) {
        active.queued--;
        void this.end(active, 'PROVIDER_ERROR');
        return;
      }
      active.queue = (active.queue || Promise.resolve()).then(() => this.receiveProvider(active, socket, event.data))
        .catch(() => { active.providerFailure = 'provider_message'; void this.end(active, 'PROVIDER_ERROR'); })
        .finally(() => { active.queued--; });
    });
    if (active.ended) return close(socket, 1000, 'Session ended');
    socket.send(JSON.stringify(gatewaySetup(this.config, active.setup, handle)));
    mark(active, 'setupSentMs');
    count(active, 'setupAttempts');
  }

  async upstreamClosed(active, socket) {
    if (active.upstream !== socket) return;
    await active.queue;
    active.upstreamClosed = true;
    if (!active.ended && !active.startedAt && active.resuming && Date.now() < active.admittedAt + SETUP_MS - 2000) {
      active.resuming = false;
      active.upstreamClosed = false;
      active.upstream = null;
      await this.state.storage.delete('resume');
      active.providerTerminal = null;
      await this.dial(active, null);
      return;
    }
    if (!active.ended) await this.end(active, active.providerTerminal || 'PROVIDER_CLOSE');
    else await this.finish(active);
  }

  async extend(active, now) {
    if (active.ended) return;
    if (!gatewayOwnerAllowed(this.config, active.owner, now)) return this.end(active, 'UNAVAILABLE');
    if (now >= active.deadline) return this.end(active, active.deadlineCode);
    if (now - active.lastTraffic >= HEARTBEAT_MS || now - active.lastActivity >= IDLE_MS) return this.end(active, 'DISCONNECTED');
    const coveredUntil = Math.min(active.deadline, now + VOICE_SLICE_MS);
    const financialSeconds = (coveredUntil - active.startedAt) / 1000;
    const amount = Math.max(
      SETUP_HOLD + Math.ceil(financialSeconds * 500),
      active.usage.usdMicros + OUTPUT_HEADROOM
    );
    const previous = active.coveredUntil;
    const flags = await requireLive(this.db);
    if (!flags.live_enabled || active.ended) return;
    if (!await this.ledger.cover({ id: active.id, startedAt: active.startedAt, coveredUntil, now, amount, pilot: active.pilot })) {
      return this.end(active, 'BUDGET_EXCEEDED');
    }
    if (active.ended) return;
    if (previous && Date.now() >= previous) return this.end(active, 'GATEWAY_TIMEOUT');
    active.coveredUntil = coveredUntil;
    active.leaseUntil = Math.max(active.leaseUntil, coveredUntil + 10_000);
    active.amount = amount;
    await this.state.storage.setAlarm(active.leaseUntil);
    if (active.ended || Date.now() >= coveredUntil) return this.end(active, 'GATEWAY_TIMEOUT');
    this.send(active, { gateway: { remainingMs: active.deadline - now, resetsAt: active.periodEnd } });
    clearTimeout(active.timer);
    active.timer = setTimeout(() => {
      const time = Date.now();
      if (time >= active.deadline) void this.end(active, active.deadlineCode);
      else if (time >= active.coveredUntil) void this.end(active, 'GATEWAY_TIMEOUT');
      else void this.extend(active, time).catch(() => this.end(active, 'UNAVAILABLE'));
    }, Math.max(0, coveredUntil - Date.now() - (coveredUntil < active.deadline ? 2500 : 0)));
  }

  send(active, value) {
    const wire = JSON.stringify(value);
    active.bytesOut += wire.length;
    try {
      active.relay.send(wire);
      return true;
    } catch {
      void this.end(active, 'DISCONNECTED');
      return false;
    }
  }

  receiveBrowser(active, raw) {
    if (active.ended) return;
    const now = Date.now();
    count(active, 'browserFrames');
    const frame = browserFrame(raw, active.tools, active.retiredTools);
    if (!frame) {
      count(active, 'invalidBrowserFrames');
      return void this.end(active, 'INVALID_FRAME');
    }
    active.lastTraffic = now;
    if (frame.end) return void this.end(active, 'ENDED');
    const audioBytes = pcm16ByteLength(frame.realtimeInput?.audio?.data);
    if (audioBytes) count(active, 'browserAudioFrames');
    const inputBudget = consumeGatewayInputBudget(active.inputBudget, { now, audioBytes });
    if (!inputBudget.allowed) {
      active.path.rateLimitScope = inputBudget.scope;
      active.path.rateLimitFrames = Math.round(active.inputBudget.frames);
      active.path.rateLimitAudioBytes = Math.round(active.inputBudget.audioBytes);
      return void this.end(active, 'VOICE_STREAM_RATE_LIMITED', { scope: inputBudget.scope });
    }
    if (frame.ping) return;
    if (frame.typedCancel) {
      const typedId = frame.typedCancel;
      const waitingForAdmission = active.typedAdmissionId === typedId && !active.typedTurn;
      const cancellingActiveTurn = active.typedTurn?.typedId === typedId;
      const completedReceipt = active.completedTypedDeliveryIds?.get(typedId);
      if (!waitingForAdmission && !cancellingActiveTurn && !completedReceipt) return;
      if (waitingForAdmission) {
        active.cancelledTypedIds ??= new Set();
        active.cancelledTypedIds.add(typedId);
      }
      if (completedReceipt) {
        active.completedTypedDeliveryIds.delete(typedId);
        active.deliveryIds?.delete(completedReceipt);
        active.queue = (active.queue || Promise.resolve()).then(() => this.db.cancelGatewayDelivery(active.session.id, completedReceipt)).catch(() => {});
      }
      if (cancellingActiveTurn) {
        active.typedTurn.cancelled = true;
        active.assistant = '';
        active.outputInterrupted = true;
        const functionResponses = [];
        for (const [id, name] of active.tools) {
          functionResponses.push({ id, name, response: { ok: false, error: 'TURN_CANCELLED' } });
          this.retireTool(active, id);
        }
        if (functionResponses.length) {
          try { active.upstream?.send(JSON.stringify({ toolResponse: { functionResponses } })); } catch {}
        }
      }
      this.send(active, { gateway: { typedId, typedStatus: 'interrupted', cancelled: true } });
      return;
    }
    if (frame.delivery) {
      if (frame.delivery === true) active.playbackReceipts = true;
      else if (active.deliveryIds?.delete(frame.delivery)) {
        for (const [typedId, id] of active.completedTypedDeliveryIds || []) {
          if (id === frame.delivery) active.completedTypedDeliveryIds.delete(typedId);
        }
        active.queue = (active.queue || Promise.resolve()).then(() => this.db.confirmGatewayDelivery(active.session.id, frame.delivery)).catch(() => {});
      }
      return;
    }
    if (!active.coveredUntil || now >= active.coveredUntil) {
      return void this.end(active, now >= active.deadline ? active.deadlineCode : 'GATEWAY_TIMEOUT');
    }
    if (frame.speechEnded) {
      if (this.config?.voiceGateway?.automaticEndpointing === false) return;
      // Browser evidence arms a deadline, but Gemini still owns the endpoint.
      if (!active.typedTurn && !active.turnRequested && !active.responseHasAudio) {
        active.localSpeechEndedAt ??= now;
        active.audioTurnPending = true;
        active.turnSentAt ??= now;
        startResponse(active, now);
      } else if (active.outputInterrupted) {
        active.interruptedSpeechEndedAt ??= now;
      }
      markVoiceStage(active, 'local_speech_end', now);
      return;
    }
    if (frame.clientContent || frame.toolResponse) {
      const textWindow = Math.floor(now / 60_000);
      if (active.textWindow !== textWindow) { active.textWindow = textWindow; active.textChars = 0; }
      active.textChars += raw.length;
      if (active.textChars > 48_000) {
        const resetsAt = (textWindow + 1) * 60_000;
        active.path.rateLimitScope = 'text_per_minute';
        active.path.rateLimitTextChars = active.textChars;
        return void this.end(active, 'VOICE_STREAM_RATE_LIMITED', {
          scope: 'text_per_minute', resetsAt, retryAfterMs: Math.max(0, resetsAt - now)
        });
      }
      active.lastActivity = now;
    }
    const resumeId = frame.clientContent?.resumeId;
    const typedId = frame.clientContent?.typedId;
    if (frame.clientContent?.turnComplete && (active.turnRequested || active.typedAdmission || ((resumeId || typedId) && active.audioTurnPending))) {
      if (resumeId) this.send(active, { gateway: { resumeId, resumeStatus: 'busy' } });
      if (typedId) this.send(active, { gateway: { typedId, typedStatus: 'busy' } });
      return;
    }
    if (typedId) {
      active.typedAdmission = true;
      active.typedAdmissionId = typedId;
      void this.forwardTyped(active, frame.clientContent, typedId).catch(() => this.end(active, 'PROVIDER_ERROR'))
        .finally(() => { active.typedAdmission = false; active.typedAdmissionId = null; });
      return;
    }
    if (resumeId) delete frame.clientContent.resumeId;
    if (frame.toolResponse) {
      // Tool execution can finish after the provider completes or cancels its turn.
      const replies = frame.toolResponse.functionResponses.filter(({ id }) => active.tools.has(id));
      if (replies.length !== frame.toolResponse.functionResponses.length) count(active, 'staleToolReplies');
      if (!replies.length) return;
      frame.toolResponse.functionResponses = replies;
      for (const { id } of replies) this.retireTool(active, id);
      markVoiceStage(active, 'tool_reply_forwarded', now);
    }
    if (frame.clientContent?.turnComplete) active.turnRequested = true;
    if (frame.realtimeInput?.audioStreamEnd) {
      active.audioTurnPending = true;
      // In the legacy client wire this is sent only after local speech-end
      // confirmation. Keep that endpoint evidence available to bounded recovery.
      active.localSpeechEndedAt ??= now;
      markVoiceStage(active, 'local_speech_end', now);
    }
    if (frame.clientContent?.turnComplete || frame.realtimeInput?.audioStreamEnd) {
      active.turnSentAt = now;
      startResponse(active, now);
    }
    active.bytesIn += raw.length;
    if (audioBytes) {
      active.audioTailBytes = (active.audioTailBytes || 0) + audioBytes;
    } else if (frame.clientContent || frame.toolResponse) {
      active.pendingUsage = true;
    }
    try {
      active.upstream.send(JSON.stringify(frame));
      if (resumeId) this.send(active, { gateway: { resumeId, resumeStatus: 'accepted' } });
      count(active, 'forwardedInputFrames');
      if (audioBytes) {
        mark(active, 'firstAudioForwardedMs', now);
        count(active, 'forwardedAudioFrames');
        count(active, 'forwardedPcmBytes', audioBytes);
      }
      if (frame.realtimeInput?.audioStreamEnd) {
        markVoiceStage(active, 'stream_end_forwarded', now);
        mark(active, 'firstStreamEndForwardedMs', now);
        count(active, 'forwardedStreamEnds');
      }
      if (frame.realtimeInput?.activityStart) count(active, 'forwardedActivityStarts');
      if (frame.realtimeInput?.activityEnd) count(active, 'forwardedActivityEnds');
      if (frame.clientContent) count(active, frame.clientContent.turnComplete ? 'forwardedTextTurns' : 'forwardedContextFrames');
      if (frame.toolResponse) count(active, 'forwardedToolReplies');
    } catch {
      active.providerFailure = 'input_send';
      void this.end(active, 'PROVIDER_ERROR');
    }
  }

  async forwardTyped(active, content, typedId) {
    try { await requireText(this.db); }
    catch (error) {
      if (!(error instanceof AppError)) throw error;
      if (!active.ended) this.send(active, { gateway: { typedId, typedStatus: 'unavailable' } });
      return;
    }
    const text = content.turns[0].parts[0].text.replace(/\s+/g, ' ').trim();
    const sessionId = active.session.id;
    const key = `chat:${sessionId}:${typedId}`;
    const turnId = await sha256Hex(key);
    const saved = await this.db.getTextTurn(sessionId, turnId);
    if (active.ended) return;
    if (active.cancelledTypedIds?.delete(typedId)) {
      active.turnRequested = false;
      return this.send(active, { gateway: { typedId, typedStatus: 'interrupted', cancelled: true } });
    }
    if (saved.user?.content === text && saved.assistant) {
      active.turnRequested = false;
      return this.send(active, { gateway: { typedId, typedStatus: 'completed', reply: saved.assistant.content } });
    }
    if (!text || text.length > this.config.limits.maxMessageChars || active.audioTurnPending || saved.user ||
        !await this.db.claimAction({ key, type: 'chat_message', now: Date.now() })) {
      active.turnRequested = false;
      if (!active.ended) this.send(active, { gateway: { typedId, typedStatus: 'busy' } });
      return;
    }
    if (active.ended || active.audioTurnPending || Date.now() >= active.coveredUntil) {
      if (!active.ended) { active.turnRequested = false; this.send(active, { gateway: { typedId, typedStatus: 'busy' } }); }
      await this.db.releaseFailedChatClaim(key);
      return;
    }
    if (active.cancelledTypedIds?.delete(typedId)) {
      active.turnRequested = false;
      await this.db.releaseFailedChatClaim(key);
      if (!active.ended) this.send(active, { gateway: { typedId, typedStatus: 'interrupted', cancelled: true } });
      return;
    }
    active.typedTurn = { text, typedId, turnId };
    active.turnRequested = true;
    active.pendingUsage = true;
    active.turnSentAt = Date.now();
    startResponse(active, active.turnSentAt);
    this.send(active, { gateway: { typedId, typedStatus: 'accepted' } });
    active.upstream.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text }] }], turnComplete: true } }));
    count(active, 'forwardedTextTurns');
  }

  async receiveProvider(active, socket, raw) {
    if (active.upstream !== socket || active.finished) return;
    count(active, 'providerFrames');
    const text = typeof raw === 'string' ? raw
      : raw instanceof Blob ? await raw.text() : this.decoder.decode(raw);
    if (text.length > 1_000_000) return this.end(active, 'PROVIDER_ERROR');
    const message = JSON.parse(text);
    const now = Date.now();
    const sequence = active.turnSequence || 0;
    const cancelledTypedResponse = Boolean(active.typedTurn?.cancelled);
    const content = message.serverContent;
    if (message.voiceActivity || message.voiceActivityDetectionSignal) {
      mark(active, 'firstProviderVadMs', now);
      count(active, 'providerVadFrames');
      const activity = message.voiceActivity?.voiceActivityType || message.voiceActivityDetectionSignal?.vadSignalType;
      if (['ACTIVITY_START', 'START_OF_SPEECH', 'VAD_SIGNAL_TYPE_SOS'].includes(activity)) {
        active.audioTurnPending = true;
        active.localSpeechEndedAt = null;
        observeResponseInput(active, now);
        markVoiceStage(active, 'provider_speech_start', now);
      }
      if (['ACTIVITY_END', 'END_OF_SPEECH', 'VAD_SIGNAL_TYPE_EOS'].includes(activity)) {
        startResponse(active, now);
        markVoiceStage(active, 'provider_speech_end', now);
      }
    }
    const completionHasTurnEvidence = active.turnRequested || active.typedTurn || active.audioTurnPending ||
      active.pendingUsage || active.tools?.size || active.user?.trim() || active.assistant?.trim() ||
      content?.inputTranscription?.text || content?.modelTurn || content?.outputTranscription?.text || message.toolCall;
    if (content?.turnComplete && !completionHasTurnEvidence) {
      // A repeated terminal frame has no turn owner. Ignore its completion and
      // usage, but continue processing unrelated lifecycle events in the frame.
      count(active, 'duplicateProviderCompletions');
      delete content.turnComplete;
      delete message.usageMetadata;
      if (!Object.keys(content).length) delete message.serverContent;
    }
    if (message.setupComplete && !active.startedAt && !active.ended) {
      active.startedAt = now;
      mark(active, 'setupCompleteMs', now);
      active.deadline = Math.min(now + active.remainingMs, active.periodEnd);
      active.deadlineCode = active.deadline === active.periodEnd ? 'VOICE_PERIOD_RESET' : 'VOICE_ALLOWANCE_EXHAUSTED';
      if (!this.config.voiceGateway.enabled && this.config.voiceGateway.pilotUntil < active.deadline) {
        active.deadline = this.config.voiceGateway.pilotUntil;
        active.deadlineCode = 'UNAVAILABLE';
      }
      await this.extend(active, now);
      if (!active.ended) {
        active.watchdog = setInterval(() => {
          const time = Date.now();
          const timeout = responseTimeout(active, time);
          if (time - active.lastTraffic >= HEARTBEAT_MS) void this.end(active, 'DISCONNECTED');
          else if (time >= active.coveredUntil) void this.end(active, time >= active.deadline ? active.deadlineCode : 'GATEWAY_TIMEOUT');
          else if (timeout) void this.end(active, 'VOICE_RESPONSE_TIMEOUT', { stage: timeout });
          else if (time - active.lastActivity >= IDLE_MS) void this.end(active, 'DISCONNECTED');
        }, 1000);
      }
    }
    const observed = gatewayUsage(message.usageMetadata, this.config.rates);
    if (observed) {
      mark(active, 'firstUsageMs', now);
      count(active, 'usageFrames');
      active.turnUsage = observed;
      const minute = Math.floor(now / 60_000);
      if (active.usageMinute !== minute) { active.usageMinute = minute; active.minuteInput = 0; }
      const inputLimit = Math.floor(this.config.limits.liveInputTpmHardLimit / this.config.limits.maxConcurrentLiveSessions);
      if (active.minuteInput + observed.inputTokens > inputLimit) {
        const resetsAt = (minute + 1) * 60_000;
        active.path.rateLimitScope = 'input_tokens_per_minute';
        active.path.rateLimitInputTokens = active.minuteInput + observed.inputTokens;
        active.path.rateLimitInputTokenLimit = inputLimit;
        return this.end(active, 'VOICE_INPUT_RATE_LIMITED', {
          scope: 'input_tokens_per_minute', resetsAt, retryAfterMs: Math.max(0, resetsAt - now)
        });
      }
    }
    const resume = message.sessionResumptionUpdate;
    if (resume?.resumable && typeof resume.newHandle === 'string' && resume.newHandle.length <= 8192) active.handle = resume.newHandle;
    delete message.sessionResumptionUpdate;
    if (content?.generationComplete) markVoiceStage(active, 'generation_complete', now);
    if (content?.interrupted) markVoiceStage(active, 'provider_interrupted', now);
    if (content?.inputTranscription?.text) {
      observeResponseInput(active, now);
      if (!active.user) markVoiceStage(active, 'input_transcript', now);
      mark(active, 'firstInputTranscriptMs', now);
      count(active, 'inputTranscriptFrames');
    }
    if (content?.inputTranscription?.finished === true) active.transcriptionFinished = true;
    if (content?.outputTranscription?.text) count(active, 'outputTranscriptFrames');
    if (message.toolCall) {
      markVoiceStage(active, 'tool_requested', now);
      count(active, 'providerToolFrames');
    }
    if (content?.inputTranscription?.text || content?.modelTurn || message.toolCall) active.pendingUsage = true;
    const hasAudio = content?.modelTurn?.parts?.some((part) => part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/'));
    if (message.toolCall || content?.turnComplete || content?.generationComplete || content?.interrupted ||
        (hasAudio && !active.responseHasAudio)) message.nupaTurn = sequence;
    if (hasAudio || content?.outputTranscription?.text || message.toolCall) progressResponse(active, now);
    if (content?.turnComplete) {
      const question = recoverableQuestion(active, content, now);
      if (question && active.turnUsage && !active.ended && now < active.coveredUntil) {
        active.minuteInput += active.turnUsage.inputTokens;
        this.addUsage(active);
        if (active.usage.usdMicros > (active.amount || SETUP_HOLD) - 5000) return this.end(active, 'BUDGET_EXCEEDED');
        active.recoveryAttempted = true;
        active.turnRequested = true;
        active.responseWatch = null;
        startResponse(active, now);
        active.turnSentAt = now;
        markVoiceStage(active, 'question_recovery_submitted', now);
        socket.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: question }] }], turnComplete: true } }));
        return;
      }
      active.responseWatch = null;
      active.responseInputAt = null;
      active.transcriptionFinished = false;
      active.localSpeechEndedAt = null;
    }
    if (hasAudio) {
      if (!active.responseHasAudio) markVoiceStage(active, 'provider_audio', now);
      active.responseHasAudio = true;
      active.firstAudioAt ??= now;
      count(active, 'providerAudioFrames');
      if (active.turnSentAt) {
        active.responseMs ??= now - active.turnSentAt;
        active.turnSentAt = null;
      }
    }
    if (content) {
      if (content.interrupted) { active.outputInterrupted = true; active.assistant = ''; }
      if (content.inputTranscription?.text || content.modelTurn || content.outputTranscription?.text) active.audioTurnPending = true;
      if (content.inputTranscription?.text || content.outputTranscription?.text || content.modelTurn) active.lastActivity = now;
      active.user = (active.user + (content.inputTranscription?.text || '')).slice(0, this.config.limits.maxMessageChars);
      if (!active.outputInterrupted) active.assistant = (active.assistant + (content.outputTranscription?.text || '')).slice(0, 4000);
    }
    if (content?.turnComplete) {
      markVoiceStage(active, 'provider_complete', now);
      active.responseHasAudio = false;
      active.turnSequence = (active.turnSequence || 0) + 1;
      count(active, 'providerTurnCompletes');
      for (const id of active.tools.keys()) this.retireTool(active, id);
      if (active.turnUsage) {
        active.minuteInput += active.turnUsage.inputTokens;
        this.addUsage(active);
      }
      else {
        active.missingUsage = true;
        active.unmeteredTurns = (active.unmeteredTurns || 0) + 1;
      }
      active.pendingUsage = false;
      active.audioTailBytes = 0;
      if (active.typedTurn) await this.persistTyped(active);
      else {
        const deliveryId = active.playbackReceipts && active.assistant.trim() ? crypto.randomUUID() : null;
        await this.persist(active, deliveryId);
        if (deliveryId && !active.ended) {
          active.deliveryIds ??= new Set();
          active.deliveryIds.add(deliveryId);
          if (active.deliveryIds.size > 8) active.deliveryIds.delete(active.deliveryIds.values().next().value);
          message.playbackReceipt = deliveryId;
        }
      }
      active.turnRequested = false;
      active.audioTurnPending = false;
      active.outputInterrupted = false;
      if (active.interruptedSpeechEndedAt != null) {
        startResponse(active, active.interruptedSpeechEndedAt);
        active.interruptedSpeechEndedAt = null;
        active.audioTurnPending = true;
      }
    }
    if (cancelledTypedResponse && message.toolCall?.functionCalls?.length) {
      const functionResponses = message.toolCall.functionCalls
        .filter(({ id, name }) => typeof id === 'string' && typeof name === 'string')
        .map(({ id, name }) => ({ id, name, response: { ok: false, error: 'TURN_CANCELLED' } }));
      if (functionResponses.length) {
        try { socket.send(JSON.stringify({ toolResponse: { functionResponses } })); } catch {}
      }
      delete message.toolCall;
    }
    for (const id of message.toolCallCancellation?.ids || []) this.retireTool(active, id);
    for (const call of message.toolCall?.functionCalls || []) {
      if (active.tools.size >= 16) return this.end(active, 'PROVIDER_ERROR');
      if (typeof call.id === 'string') active.tools.set(call.id, call.name);
    }
    if (cancelledTypedResponse) {
      if (content?.turnComplete) message.serverContent = { turnComplete: true };
      else if (content?.interrupted) message.serverContent = { interrupted: true };
      else delete message.serverContent;
    }
    if (active.usage.usdMicros + (active.turnUsage?.usdMicros || 0) > (active.amount || SETUP_HOLD) - 5000) {
      return this.end(active, 'BUDGET_EXCEEDED');
    }
    if (!active.ended && active.coveredUntil && Date.now() < active.coveredUntil && Object.keys(message).length && this.send(active, message)) {
      count(active, 'forwardedProviderFrames');
      if (message.setupComplete) mark(active, 'setupForwardedMs');
      if (hasAudio) {
        mark(active, 'firstAudioRelayedMs');
        count(active, 'relayedAudioFrames');
      }
    }
    if (active.unmeteredTurns >= 2) return this.end(active, 'USAGE_UNAVAILABLE');
  }

  retireTool(active, id) {
    const name = active.tools.get(id);
    if (name === undefined) return;
    active.tools.delete(id);
    active.retiredTools.set(id, name);
    if (active.retiredTools.size > 64) active.retiredTools.delete(active.retiredTools.keys().next().value);
  }

  addUsage(active) {
    for (const key of Object.keys(active.usage)) active.usage[key] += active.turnUsage[key];
    active.turnUsage = null;
  }

  async persist(active, deliveryId) {
    const userText = active.user.trim();
    const assistantText = active.assistant.trim();
    if (!userText && !assistantText) return;
    const now = Date.now();
    await this.db.appendGatewayTurn({
      sessionId: active.session.id, ownerHash: active.owner, userText, assistantText, now, deliveryId, lease: active.conversationLease,
      locale: userText ? detectLocale(userText) : active.setup.detected, expiresAt: now + this.config.limits.sessionTtlMs
    });
    active.user = '';
    active.assistant = '';
    active.session.updatedAt = Math.max(active.session.updatedAt + 1, now);
  }

  async persistTyped(active) {
    const { typedId, turnId, text } = active.typedTurn;
    const reply = active.assistant.trim();
    const now = Date.now();
    const interrupted = active.outputInterrupted || !reply;
    if (!await this.db.appendTextTurn({ sessionId: active.session.id, turnId, userText: text,
      assistantText: interrupted ? '' : reply, locale: detectLocale(text), usage: {},
      meta: { source: 'live_typed', status: interrupted ? 'interrupted' : 'completed',
        ...(active.playbackReceipts && !interrupted && reply ? { delivery: 'unconfirmed', deliveryId: crypto.randomUUID() } : {}) },
      lease: active.conversationLease, now, expiresAt: now + this.config.limits.sessionTtlMs })) throw new Error('Conversation lease expired');
    active.session.updatedAt = Math.max(active.session.updatedAt + 1, now);
    active.typedTurn = null;
    active.cancelledTypedIds?.delete(typedId);
    active.assistant = '';
    const playbackReceipt = active.playbackReceipts && !interrupted && reply ?
      (await this.db.getTextTurn(active.session.id, turnId)).assistant?.meta?.deliveryId : null;
    if (playbackReceipt) {
      active.deliveryIds ??= new Set();
      active.deliveryIds.add(playbackReceipt);
      if (active.deliveryIds.size > 8) active.deliveryIds.delete(active.deliveryIds.values().next().value);
      active.completedTypedDeliveryIds ??= new Map();
      active.completedTypedDeliveryIds.set(typedId, playbackReceipt);
      if (active.completedTypedDeliveryIds.size > 8) active.completedTypedDeliveryIds.delete(active.completedTypedDeliveryIds.keys().next().value);
    }
    if (!active.ended) this.send(active, { gateway: { typedId, typedStatus: interrupted ? 'interrupted' : 'completed', ...(interrupted ? {} : { reply }), ...(playbackReceipt ? { playbackReceipt } : {}) } });
  }

  async persistFinalTranscript(active) {
    try {
      if (active.typedTurn) { active.outputInterrupted = true; await this.persistTyped(active); }
      await this.persist(active, active.playbackReceipts && active.assistant.trim() ? crypto.randomUUID() : null);
    } catch {
      await this.db.logEvent({
        level: 'warning', event: 'live.gateway.transcript_save_failed', now: Date.now(),
        detail: { traceId: active.id }
      }).catch(() => {});
    }
  }

  async end(active, reason, reasonDetails = {}) {
    if (active.ended) return;
    active.ended = Date.now();
    mark(active, 'stopMs', active.ended);
    active.reason = reason;
    active.reasonDetails = reasonDetails;
    clearTimeout(active.timer);
    clearInterval(active.watchdog);
    active.abort?.abort();
    close(active.upstream, 1000, 'Session ended');
    active.stopped = this.ledger.stop(active.id, active.ended);
    active.stopped.catch(() => {});
    if (active.upstreamClosed || (!active.upstream && !active.dialing)) return this.finish(active);
    active.closeTimer = setTimeout(() => {
      active.finalTranscript = Promise.resolve(active.queue).then(() => this.persistFinalTranscript(active));
      this.state.waitUntil(active.finalTranscript);
      void this.db.logEvent({
        level: 'warning', event: 'live.gateway.close_unconfirmed', now: Date.now(),
        detail: { traceId: active.id, path: active.path, reason }
      }).catch(() => {});
      this.send(active, { gateway: { ended: true, code: 'CLOSE_UNCONFIRMED' } });
      close(active.relay, 1011, 'Close unconfirmed');
      // D1 retains the lease and all spend until the recovery deadline.
      if (this.active === active) this.active = null;
    }, CLOSE_MS);
  }

  async finish(active) {
    if (active.finished) return;
    active.finished = true;
    clearTimeout(active.closeTimer);
    const savedTranscript = active.finalTranscript ?? this.persistFinalTranscript(active);
    try {
      await active.stopped;
      if (active.turnUsage) {
        this.addUsage(active);
        active.missingUsage = true;
      }
      const hasUsage = Boolean(active.usage.outputTokens || active.usage.inputTokens);
      const incomplete = active.missingUsage || active.pendingUsage || Boolean(active.upstream && !hasUsage);
      const usage = { ...active.usage };
      if (incomplete) {
        const unreported = active.missingUsage || active.pendingUsage ? active.amount : SETUP_HOLD;
        usage.usdMicros = Math.max(usage.usdMicros, unreported || SETUP_HOLD);
      } else if (active.audioTailBytes) {
        // A short PCM tail can arrive after the final provider report while
        // the mic is still listening. Cover that input without billing the
        // whole reservation. Voice/model activity without a report uses the
        // conservative branch above.
        const tailTokens = Math.ceil(active.audioTailBytes * 40 / 32_000);
        usage.inputTokens += tailTokens;
        usage.usdMicros += Math.ceil(tailTokens * this.config.rates.liveAudioInputPerMillion);
      }
      await savedTranscript;
      await this.ledger.settle(active.id, active.ended, { ...usage, incomplete });
      if (active.handle && active.reason === 'ENDED' && !active.pendingUsage && !active.deliveryIds?.size) {
        await this.state.storage.put('resume', {
          handle: active.handle, sessionId: active.session.id, updatedAt: active.session.updatedAt, expiresAt: Date.now() + RESUME_MS
        });
      } else {
        await this.state.storage.delete('resume');
      }
      await this.db.logEvent({ level: 'info', event: 'live.gateway.closed', now: active.ended, detail: {
        traceId: active.id, path: active.path, reason: active.reason, setupMs: active.startedAt ? active.startedAt - active.admittedAt : null,
        providerStatus: active.providerStatus ?? null, providerCloseCode: active.providerCloseCode ?? null,
        providerCloseClean: active.providerCloseClean ?? null, providerFailure: active.providerFailure ?? null,
        firstAudioMs: active.firstAudioAt ? active.firstAudioAt - active.startedAt : null,
        responseMs: active.responseMs ?? null,
        activeMs: active.startedAt ? active.ended - active.startedAt : 0, bytesIn: active.bytesIn, bytesOut: active.bytesOut,
        resumed: active.resuming, incomplete, audioTailBytes: active.audioTailBytes || 0,
        rateLimitScope: active.reasonDetails?.scope ?? null, ...usage
      } }).catch(() => {});
      const resetsAt = voicePeriodEnd(active.ended, this.config.voiceGateway.resetMinuteUtc);
      this.send(active, { gateway: {
        ended: true, code: active.reason, resetsAt,
        remainingMs: await this.ledger.remaining(active.owner, resetsAt), ...active.reasonDetails
      } });
    } catch {
      this.send(active, { gateway: { ended: true, code: 'UNAVAILABLE' } });
    } finally {
      await this.db.releaseConversation(active.session.id, active.conversationLease).catch(() => {});
      if (this.active === active) this.active = null;
      close(active.relay, 1000, 'Session ended');
    }
  }

  async alarm() {
    const now = Date.now();
    if (this.active?.id && !this.active.ended && now >= this.active.coveredUntil) await this.end(this.active, 'GATEWAY_TIMEOUT');
    await this.ledger.cleanup(now);
    const ticket = await this.state.storage.get('ticket');
    if (ticket?.expiresAt <= now) await this.state.storage.delete('ticket');
    const resume = await this.state.storage.get('resume');
    if (resume?.expiresAt <= now) await this.state.storage.delete('resume');
    const next = [this.active?.leaseUntil, ticket?.expiresAt, resume?.expiresAt].filter((value) => value > now);
    if (next.length) await this.state.storage.setAlarm(Math.min(...next));
  }
}
