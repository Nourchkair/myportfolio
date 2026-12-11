import { json, readJson, SECURITY_HEADERS } from '../http/json.js';
import { generateOwnerToken, requireOwnerHash, requirePrototypeKey } from '../auth/secure.js';
import { requireAssistant, requireLive, requireText, readFlags } from '../controls/flags.js';
import { createSessionForOwner, getOwnedSession, requireCurrentConsent, sessionView } from '../sessions/manager.js';
import { buildLiveSetup, handleChat, handleLiveToken, handleLiveTurn } from '../services/conversation.js';
import { getCorpusMeta, listChunks } from '../knowledge/retrieval.js';
import { getToolDeclarations } from '../tools/registry.js';
import { executeToolCall, isLiveToolAllowed } from '../tools/registry.js';
import { normalizePortfolioContext } from '../knowledge/context.js';
import { normalizeConsent } from '../privacy/consent.js';
import { AppError, badRequest, forbidden, tooMany, unavailable } from '../http/errors.js';
import { sha256Hex } from '../auth/secure.js';
import { gatewaySetup, GATEWAY_PROTOCOL } from '../live/gateway-protocol.js';
import { createGatewayLedger, voicePeriodEnd } from '../live/gateway-ledger.js';
import { gatewayOwnerAllowed, gatewayUpgradeAllowed } from '../live/gateway-access.js';
import { cleanGatewayBrowserTrace } from '../live/gateway-diagnostic.js';

const LIVE_END_REASONS = new Set([
  'client_end', 'user_end', 'user_reset', 'page_hidden', 'provider_close',
  'provider_error', 'provider_quota', 'token_expired', 'microphone_error', 'start_aborted',
  'inactivity', 'replacement'
]);

const LIVE_DIAGNOSTIC_EVENTS = new Set([
  'socket_open', 'socket_close', 'socket_error', 'provider_error', 'provider_close', 'provider_quota', 'init_failed',
  'token_expired', 'microphone_error', 'explicit_end', 'replacement_ignored',
  'start_aborted', 'session_end_requested', 'usage_report_failed', 'usage_reported',
  'context_update_failed', 'selection_captured', 'context_update_sent', 'socket_send_failed',
  'recovery_scheduled', 'recovery_started', 'recovery_failed', 'token_window', 'token_pressure',
  'context_update_deferred', 'local_barge_in', 'local_speech_end', 'local_speech_candidate',
  'local_speech_rejected', 'interruption_confirmed', 'interruption_duplicate',
  'provider_interrupted', 'provider_voice_activity', 'playback_started', 'playback_cancelled',
  'playback_completed', 'presentation_pause', 'presentation_resume', 'microphone_settings'
]);

function cleanDiagnosticText(value, max = 120) {
  return String(value || '')
    .replace(/\b(?:bearer|token|key|authorization)\s*[:=]\s*\S+/gi, '[redacted]')
    .replace(/[A-Za-z0-9_-]{40,}/g, '[redacted]')
    .slice(0, max);
}

function diagnosticNumber(value, min, max, fallback = null) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function diagnosticBoolean(value) {
  return typeof value === 'boolean' ? value : null;
}

export function registerSessionRoutes(router, services, { isAllowedOrigin }) {
  const { db, config, textProvider, liveProvider, cost } = services;
  const appointmentRecoveryAvailable = async () => {
    try { return await services.recovery?.eligibleToIssue?.() === true; } catch { return false; }
  };

  router.get('/api/meta', async ({ request, env, now }) => {
    await requirePrototypeKey(request, config, db);
    const flags = await readFlags(db);
    const canRecoverAppointments = await appointmentRecoveryAvailable();
    let voiceAllowance;
    const owner = gatewayUpgradeAllowed(config, now) && request.headers.get('x-owner-token')
      ? await requireOwnerHash(request) : null;
    const voiceGateway = Boolean(env.VOICE_GATEWAY && gatewayOwnerAllowed(config, owner, now));
    const liveEnabled = flags.live_enabled && (config.appEnv !== 'production' || voiceGateway);
    if (voiceGateway) {
      const resetsAt = voicePeriodEnd(now, config.voiceGateway.resetMinuteUtc);
      voiceAllowance = await createGatewayLedger(env.DB, config).remaining(owner, resetsAt)
        .then((remainingMs) => ({ remainingMs, resetsAt })).catch(() => undefined);
    }
    return json({
      version: config.version,
      models: { text: config.textModel, live: config.liveModel, voice: config.liveVoice },
      voiceGateway,
      ...(voiceGateway && !config.voiceGateway.enabled ? { voiceGatewayPilot: true } : {}),
      voiceAllowance,
      locales: ['auto', 'en', 'fr'],
      corpus: getCorpusMeta(),
      flags: {
        assistant_enabled: flags.assistant_enabled,
        text_enabled: flags.text_enabled,
        live_enabled: liveEnabled
      },
      receptionist: { appointmentRecoveryAvailable: canRecoverAppointments },
      tools: getToolDeclarations({
        exclude: canRecoverAppointments ? [] : ['offerAppointmentRecoveryWorkflow']
      }).map((tool) => tool.name)
    });
  });

  router.post('/api/owner', async ({ request }) => {
    await requirePrototypeKey(request, config, db);
    const clientHash = await sha256Hex(services.clientKey(request));
    const rate = await db.checkRateLimit({
      bucket: `owner:${clientHash}`,
      limit: config.limits.ownerRateLimit,
      windowMs: config.limits.rateLimitWindowMs,
      now: Date.now()
    });
    if (!rate.allowed) throw tooMany('Too many anonymous sessions were requested. Please try again later.');
    const globalRate = await db.checkRateLimit({
      bucket: 'owner:global',
      limit: config.limits.globalOwnerRateLimit,
      windowMs: config.limits.rateLimitWindowMs,
      now: Date.now()
    });
    if (!globalRate.allowed) throw tooMany('Nupa is receiving too many session requests right now. Please try again shortly.');
    return json({ ownerToken: generateOwnerToken(32) });
  });

  router.post('/api/session', async ({ request }) => {
    await requirePrototypeKey(request, config, db);
    const ownerHash = await requireOwnerHash(request);
    await requireAssistant(db);
    const clientHash = await sha256Hex(services.clientKey(request));
    const rate = await db.checkRateLimit({ bucket: `session-create:${clientHash}`, limit: config.limits.sessionRateLimit, windowMs: config.limits.rateLimitWindowMs, now: Date.now() });
    if (!rate.allowed) throw tooMany('Too many new sessions. Please wait before trying again.');
    const globalRate = await db.checkRateLimit({ bucket: 'session-create:global', limit: config.limits.globalSessionRateLimit, windowMs: config.limits.rateLimitWindowMs, now: Date.now() });
    if (!globalRate.allowed) throw tooMany('Nupa is receiving too many new sessions right now. Please try again shortly.');
    const body = await readJson(request);
    const locale = body.locale === 'fr' || body.locale === 'en' ? body.locale : 'auto';
    const consent = normalizeConsent(body.consent);
    if ((config.betaAccessRequired || config.publicAccess) && !consent) {
      throw badRequest('Confirm that you are 18 or older and agree to the current Terms and Privacy Policy', 'CONSENT_REQUIRED');
    }
    const session = await createSessionForOwner({
      db,
      ownerHash,
      locale,
      state: consent ? { consent } : {},
      now: Date.now(),
      ttlMs: config.limits.sessionTtlMs
    });
    return json({ session: sessionView(session, []) }, 201);
  });

  router.post('/api/session/:id/consent', async ({ request, params }) => {
    await requirePrototypeKey(request, config, db);
    const ownerHash = await requireOwnerHash(request);
    await requireAssistant(db);
    const body = await readJson(request);
    const consent = normalizeConsent(body.consent);
    if (!consent) throw badRequest('Confirm that you are 18 or older and agree to the current Terms and Privacy Policy', 'CONSENT_REQUIRED');
    const session = await getOwnedSession({ db, sessionId: params.id, ownerHash, now: Date.now() });
    const now = Date.now();
    const state = { ...(session.state || {}), consent: { ...consent, recordedAt: now } };
    await db.updateSession({
      id: session.id,
      summary: session.summary,
      state,
      turnCount: session.turnCount,
      now,
      expiresAt: session.expiresAt
    });
    return json({ session: sessionView({ ...session, state }, []) });
  });

  router.get('/api/session/:id', async ({ request, params }) => {
    await requirePrototypeKey(request, config, db);
    const ownerHash = await requireOwnerHash(request);
    await requireAssistant(db);
    const clientHash = await sha256Hex(services.clientKey(request));
    const rate = await db.checkRateLimit({ bucket: `session-read:${clientHash}`, limit: config.limits.sessionReadRateLimit, windowMs: config.limits.rateLimitWindowMs, now: Date.now() });
    if (!rate.allowed) throw tooMany('Too many session reads. Please wait before trying again.');
    const globalRate = await db.checkRateLimit({ bucket: 'session-read:global', limit: config.limits.globalSessionReadRateLimit, windowMs: config.limits.rateLimitWindowMs, now: Date.now() });
    if (!globalRate.allowed) throw tooMany('Nupa is receiving too many session reads right now. Please try again shortly.');
    const session = await getOwnedSession({ db, sessionId: params.id, ownerHash, now: Date.now() });
    requireCurrentConsent(session, config);
    const messages = await db.listMessages(session.id, 100);
    const flags = await readFlags(db);
    return json({
      session: sessionView(session, messages),
      flags: {
        assistant_enabled: flags.assistant_enabled,
        text_enabled: flags.text_enabled,
        live_enabled: flags.live_enabled
      }
    });
  });

  router.post('/api/chat', async ({ request, requestId, ctx, now }) => {
    await requirePrototypeKey(request, config, db);
    const ownerHash = await requireOwnerHash(request);
    const flags = await requireText(db);
    const body = await readJson(request);
    const canRecoverAppointments = await appointmentRecoveryAvailable();
    const clientHash = await sha256Hex(services.clientKey(request));
    const deadline = new AppError(504, 'CHAT_TIMEOUT', 'Chat did not finish in time');
    const timer = new AbortController();
    const channel = new AbortController();
    const signal = AbortSignal.any([request.signal, timer.signal, channel.signal]);
    const timeout = setTimeout(() => timer.abort(deadline), Math.max(0, now + 45_000 - Date.now()));
    const run = (onDelta) => handleChat({
      db,
      config,
      provider: textProvider,
      cost,
      retrieval: services.retrieval,
      crm: services.crm,
      recoveryAvailable: canRecoverAppointments,
      flags,
      ownerHash,
      clientHash,
      body,
      now: Date.now(),
      requestId, signal, onDelta
    }).finally(() => clearTimeout(timeout));
    const bounded = (task) => {
      ctx?.waitUntil?.(task.catch(() => {}));
      if (signal.aborted) return Promise.reject(signal.reason);
      return new Promise((resolve, reject) => {
        const abort = () => reject(signal.reason);
        signal.addEventListener('abort', abort, { once: true });
        task.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
      });
    };
    if (request.headers.get('accept') !== 'application/x-ndjson') return json(await bounded(run()));
    let open = true;
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        const send = (event) => { if (open) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); };
        send({ type: 'accepted', version: 1 });
        void bounded(run((text) => send({ type: 'text_delta', text })))
          .then((result) => send({ type: 'completed', result }), (error) => send({ type: 'failed',
            error: { code: error?.code || 'INTERNAL', status: error?.status || 500,
              ...(error instanceof AppError ? { details: error.details } : {}) } }))
          .finally(() => { if (open) controller.close(); open = false; });
      },
      cancel() { open = false; channel.abort(); }
    });
    return new Response(stream, { headers: { ...SECURITY_HEADERS, 'content-type': 'application/x-ndjson; charset=utf-8' } });
  });

  router.post('/api/live/gateway-ticket', async ({ request, env, now }) => {
    if (!gatewayUpgradeAllowed(config, now) || !env.VOICE_GATEWAY) throw unavailable();
    const origin = request.headers.get('origin');
    if (!isAllowedOrigin(origin)) throw forbidden();
    await requirePrototypeKey(request, config, db);
    const owner = await requireOwnerHash(request);
    if (!gatewayOwnerAllowed(config, owner, now)) throw forbidden();
    await requireLive(db);
    const body = await readJson(request);
    const session = await getOwnedSession({ db, sessionId: body.sessionId, ownerHash: owner, now });
    requireCurrentConsent(session, config);
    const client = await sha256Hex(services.clientKey(request));
    for (const [bucket, limit, scope] of [
      [`gateway:owner:${owner}`, 12, 'owner'],
      [`gateway:client:${client}`, 18, 'client'],
      ['gateway:global', 45, 'global']
    ]) {
      const rate = await db.checkRateLimit({ bucket, limit, windowMs: 30_000, now });
      if (!rate.allowed) {
        const retryAfterMs = Math.max(0, rate.resetAt - now);
        return json({ error: {
          code: 'VOICE_START_RATE_LIMITED',
          message: 'Voice starts are temporarily limited',
          details: { scope, retryAfterMs, resetsAt: rate.resetAt }
        } }, 429, { 'retry-after': String(Math.max(1, Math.ceil(retryAfterMs / 1000))) });
      }
    }
    const id = env.VOICE_GATEWAY.idFromName(owner);
    const response = await env.VOICE_GATEWAY.get(id).fetch('https://voice.internal/ticket', {
      method: 'POST',
      body: JSON.stringify({
        owner, sessionId: session.id, origin,
        locale: ['en', 'fr'].includes(body.locale) ? body.locale : 'auto',
        portfolioContext: normalizePortfolioContext(body.portfolioContext)
      })
    });
    if (!response.ok) return response;
    return json({ ...await response.json(), gatewayId: id.toString(),
      tokenBudget: {
        softLimit: Math.floor(config.limits.liveInputTpmSoftLimit / config.limits.maxConcurrentLiveSessions),
        hardLimit: Math.floor(config.limits.liveInputTpmHardLimit / config.limits.maxConcurrentLiveSessions)
      }
    });
  });

  router.get('/api/live/gateway', async ({ request, env, now }) => {
    if (!gatewayUpgradeAllowed(config, now) || !env.VOICE_GATEWAY) throw unavailable();
    const origin = request.headers.get('origin');
    if (!isAllowedOrigin(origin)) throw forbidden();
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') throw badRequest('WebSocket upgrade required');
    const [protocol, objectId, ticket, ...extra] = (request.headers.get('sec-websocket-protocol') || '').split(',').map((value) => value.trim());
    if (protocol !== GATEWAY_PROTOCOL || !/^[a-f0-9]{64}$/.test(objectId || '')
      || !/^[a-f0-9-]{36}$/.test(ticket || '') || extra.length) throw forbidden();
    if (!config.voiceGateway.enabled && env.VOICE_GATEWAY.idFromName(config.voiceGateway.pilotOwnerHash).toString() !== objectId) throw forbidden();
    const object = env.VOICE_GATEWAY.get(env.VOICE_GATEWAY.idFromString(objectId));
    return object.fetch('https://voice.internal/connect', {
      headers: { Upgrade: 'websocket', Origin: origin, 'X-Voice-Ticket': ticket }
    });
  });

  router.post('/api/live/pilot-comparison-token', async ({ request, env, now }) => {
    if (!env.VOICE_GATEWAY || config.voiceGateway.enabled || !config.voiceGateway.pilotComparison
      || !config.voiceGateway.pilotBudgetMicros || !gatewayUpgradeAllowed(config, now)) throw unavailable();
    if (!isAllowedOrigin(request.headers.get('origin'))) throw forbidden();
    await requirePrototypeKey(request, config, db);
    const owner = await requireOwnerHash(request);
    if (!gatewayOwnerAllowed(config, owner, now)) throw forbidden();
    const flags = await requireLive(db);
    const body = await readJson(request);
    const session = await getOwnedSession({ db, sessionId: body.sessionId, ownerHash: owner, now });
    requireCurrentConsent(session, config);
    const locale = ['en', 'fr'].includes(body.locale) ? body.locale : 'auto';
    const setup = await buildLiveSetup({ db, config, flags, session, locale, now,
      body: { portfolioContext: normalizePortfolioContext(body.portfolioContext) } });
    if (!await db.claimAction({ key: `live-comparison:${owner}`, type: 'live_comparison', now })) {
      throw forbidden('Comparison credential already requested');
    }
    const ledger = createGatewayLedger(env.DB, config);
    const admittedAt = Date.now();
    const reservation = await ledger.admit({
      owner, sessionId: session.id, now: admittedAt, amount: 100_000, comparison: true,
      periodEnd: voicePeriodEnd(admittedAt, config.voiceGateway.resetMinuteUtc)
    });
    const { setup: upstream } = gatewaySetup(config, setup);
    // A mint error has an unknown outcome. Leave the hold in place.
    const issued = await liveProvider.mintToken({
      ...setup, maxOutputTokens: upstream.generationConfig.maxOutputTokens, sessionResumption: upstream.sessionResumption,
      uses: 1, expireMs: 45_000, newSessionExpireMs: 12_000
    });
    return json({
      ...issued, leaseUntil: reservation.leaseUntil,
      config: {
        ...upstream.generationConfig, systemInstruction: upstream.systemInstruction, tools: upstream.tools,
        inputAudioTranscription: {}, outputAudioTranscription: {}, contextWindowCompression: upstream.contextWindowCompression,
        sessionResumption: upstream.sessionResumption
      }
    }, 200, { 'cache-control': 'no-store' });
  });

  router.post('/api/live/token', async ({ request, now }) => {
    if (config.appEnv === 'production' || config.voiceGateway.enabled) {
      throw unavailable('Direct voice tokens are disabled; production voice must use the controlled gateway');
    }
    await requirePrototypeKey(request, config, db);
    const ownerHash = await requireOwnerHash(request);
    if (gatewayOwnerAllowed(config, ownerHash, now)) throw unavailable('Direct voice tokens are disabled for this owner');
    const flags = await requireLive(db);
    const body = await readJson(request);
    const clientHash = await sha256Hex(services.clientKey(request));
    const result = await handleLiveToken({
      db,
      config,
      provider: liveProvider,
      cost,
      recoveryAvailable: await appointmentRecoveryAvailable(),
      flags,
      ownerHash,
      clientHash,
      body,
      now: Date.now()
    });
    return json(result);
  });

  router.post('/api/live/turn', async ({ request, requestId }) => {
    await requirePrototypeKey(request, config, db);
    const ownerHash = await requireOwnerHash(request);
    await requireAssistant(db);
    const body = await readJson(request);
    const result = await handleLiveTurn({
      db,
      config,
      cost,
      ownerHash,
      body,
      now: Date.now(),
      requestId
    });
    return json(result);
  });

  router.post('/api/live/end', async ({ request }) => {
    await requirePrototypeKey(request, config, db);
    const ownerHash = await requireOwnerHash(request);
    const body = await readJson(request);
    if (!body.sessionId) throw badRequest('sessionId is required');
    const now = Date.now();
    await getOwnedSession({ db, sessionId: body.sessionId, ownerHash, now });
    const reason = LIVE_END_REASONS.has(body.reason) ? body.reason : 'client_end';
    const settled = await cost.endLive({
      reservationId: body.reservationId || null,
      ownerHash,
      sessionId: body.sessionId,
      now,
      reason
    });
    // Once the token's new-session window has closed it cannot start another
    // provider session. Release this lease if it is the only active lease for
    // the owner, so stopping and restarting voice does not wait for the full
    // token lifetime. If another tab still holds a lease, keep the conservative
    // expiry.
    if (body.reservationId) {
      const token = await db.getLiveTokenReservation(body.reservationId).catch(() => null);
      const createdAt = Number(token?.created_at) || 0;
      const releaseAt = createdAt + config.limits.liveTokenNewSessionTtlSeconds * 1000;
      if (createdAt && now >= releaseAt) {
        const released = await db.deleteLiveSessionLease(body.sessionId, body.reservationId).catch(() => false);
        if (released) {
          await db.logEvent({
            level: 'info',
            event: 'live.lease_released',
            detail: { sessionId: body.sessionId, reservationId: body.reservationId, reason },
            now
          }).catch(() => {});
        }
      } else if (createdAt) {
        // The token can still start a new session until releaseAt. Shorten the
        // lease to that boundary instead of retaining it for the full session
        // token lifetime.
        await db.shortenLiveSessionLease(body.sessionId, body.reservationId, releaseAt).catch(() => {});
      }
    }
    // Keep the active lease until the provider token expires when the
    // new-session window is still open. Closing the browser UI does not revoke
    // the ephemeral Gemini token, so releasing it early could allow a second
    // concurrent provider session.
    return json({ ok: true, ...settled });
  });

  router.post('/api/live/diagnostic', async ({ request, env }) => {
    await requirePrototypeKey(request, config, db);
    const ownerHash = await requireOwnerHash(request);
    const body = await readJson(request);
    if (!body.sessionId) throw badRequest('sessionId is required');
    const now = Date.now();
    await getOwnedSession({ db, sessionId: body.sessionId, ownerHash, now });
    if (body.event === 'gateway_path') {
      const trace = cleanGatewayBrowserTrace(body);
      if (!trace) throw badRequest('Invalid gateway diagnostic');
      if (!env.VOICE_GATEWAY) throw unavailable();
      const activation = await env.DB.prepare(`
        SELECT id FROM voice_gateway_activations WHERE id=? AND owner_hash=? AND session_id=?
      `).bind(trace.traceId, ownerHash, body.sessionId).first();
      if (!activation) throw forbidden();
      if (await db.claimAction({ key: `gateway-trace:${trace.traceId}`, type: 'live_gateway_trace', now })) {
        await db.logEvent({ level: 'info', event: 'live.gateway.browser_path', detail: trace, now });
      }
      return json({ ok: true });
    }
    const event = LIVE_DIAGNOSTIC_EVENTS.has(body.event) ? body.event : 'unknown';
    const detail = {
      sessionId: body.sessionId,
      reservationId: cleanDiagnosticText(body.reservationId, 64) || null,
      closeCode: diagnosticNumber(body.closeCode, 0, 4999),
      closeWasClean: typeof body.closeWasClean === 'boolean' ? body.closeWasClean : null,
      closeReason: cleanDiagnosticText(body.closeReason),
      errorName: cleanDiagnosticText(body.errorName, 64),
      errorCode: cleanDiagnosticText(body.errorCode, 64),
      elapsedMs: diagnosticNumber(body.elapsedMs, 0, 86_400_000),
      generation: diagnosticNumber(body.generation, 0, 1_000_000_000),
      phase: cleanDiagnosticText(body.phase, 40),
      inputTpm: diagnosticNumber(body.inputTpm, 0, 10_000_000),
      contextTokens: diagnosticNumber(body.contextTokens, 0, 10_000_000),
      peakInputTpm: diagnosticNumber(body.peakInputTpm, 0, 10_000_000),
      pressure: cleanDiagnosticText(body.pressure, 16),
      samples: diagnosticNumber(body.samples, 0, 1_000),
      kind: cleanDiagnosticText(body.kind, 24),
      chars: diagnosticNumber(body.chars, 0, 100_000),
      targetId: cleanDiagnosticText(body.targetId, 160),
      revision: diagnosticNumber(body.revision, 0, 1_000_000_000),
      promptReport: diagnosticNumber(body.promptReport, 0, 10_000_000),
      responseReport: diagnosticNumber(body.responseReport, 0, 10_000_000),
      totalReport: diagnosticNumber(body.totalReport, 0, 10_000_000),
      promptText: diagnosticNumber(body.promptText, 0, 10_000_000),
      promptAudio: diagnosticNumber(body.promptAudio, 0, 10_000_000),
      responseAudio: diagnosticNumber(body.responseAudio, 0, 10_000_000),
      level: diagnosticNumber(body.level, 0, 32768),
      threshold: diagnosticNumber(body.threshold, 0, 32768),
      peakLevel: diagnosticNumber(body.peakLevel, 0, 32768),
      duringPlayback: diagnosticBoolean(body.duringPlayback),
      sourceCount: diagnosticNumber(body.sourceCount, 0, 1_000),
      presentationActive: diagnosticBoolean(body.presentationActive),
      presentationPaused: diagnosticBoolean(body.presentationPaused),
      autoPresentation: diagnosticBoolean(body.autoPresentation),
      localSpeechActive: diagnosticBoolean(body.localSpeechActive),
      visitorInterruption: diagnosticBoolean(body.visitorInterruption),
      msSincePlaybackStart: diagnosticNumber(body.msSincePlaybackStart, 0, 86_400_000),
      msSinceLocalSpeech: diagnosticNumber(body.msSinceLocalSpeech, 0, 86_400_000),
      durationMs: diagnosticNumber(body.durationMs, 0, 86_400_000),
      reason: cleanDiagnosticText(body.reason, 40),
      echoCancellation: diagnosticBoolean(body.echoCancellation),
      noiseSuppression: diagnosticBoolean(body.noiseSuppression),
      autoGainControl: diagnosticBoolean(body.autoGainControl),
      sampleRate: diagnosticNumber(body.sampleRate, 0, 192_000),
      channelCount: diagnosticNumber(body.channelCount, 0, 8),
      worklet: diagnosticBoolean(body.worklet),
      fadeMs: diagnosticNumber(body.fadeMs, 0, 10_000),
      chunks: diagnosticNumber(body.chunks, 0, 100_000),
      mimeType: cleanDiagnosticText(body.mimeType, 60),
      chunkBytes: diagnosticNumber(body.chunkBytes, 0, 10_000_000),
      activity: cleanDiagnosticText(body.activity, 24),
      source: cleanDiagnosticText(body.source, 40),
      latencyMs: diagnosticNumber(body.latencyMs, 0, 86_400_000),
      blocks: diagnosticNumber(body.blocks, 0, 10_000),
      cv: diagnosticNumber(body.cv, 0, 10),
      noiseFloor: diagnosticNumber(body.noiseFloor, 0, 32768),
      confirmed: diagnosticBoolean(body.confirmed),
      duplicate: diagnosticBoolean(body.duplicate),
      pending: diagnosticBoolean(body.pending),
      ended: diagnosticBoolean(body.ended),
      providerSeeded: diagnosticBoolean(body.providerSeeded),
      audioStreamEndSent: diagnosticBoolean(body.audioStreamEndSent),
      duplicateAfterMs: diagnosticNumber(body.duplicateAfterMs, 0, 86_400_000),
      lastSource: cleanDiagnosticText(body.lastSource, 40)
    };
    await db.logEvent({
      level: event.includes('error') || event.includes('close') ? 'warning' : 'info',
      event: `live.client.${event}`,
      detail,
      now
    }).catch(() => {});
    return json({ ok: true });
  });

  router.post('/api/tools/execute', async ({ request }) => {
    await requirePrototypeKey(request, config, db);
    const ownerHash = await requireOwnerHash(request);
    await requireAssistant(db);
    const clientHash = await sha256Hex(services.clientKey(request));
    const rate = await db.checkRateLimit({
      bucket: `tool:${clientHash}`,
      limit: config.limits.toolRateLimit,
      windowMs: config.limits.rateLimitWindowMs,
      now: Date.now()
    });
    if (!rate.allowed) throw tooMany('Too many interface actions. Please wait before trying again.');
    const globalRate = await db.checkRateLimit({
      bucket: 'tool:global',
      limit: config.limits.globalToolRateLimit,
      windowMs: config.limits.rateLimitWindowMs,
      now: Date.now()
    });
    if (!globalRate.allowed) throw tooMany('Nupa is receiving too many interface actions right now. Please try again shortly.');
    const body = await readJson(request);
    if (!body.sessionId) throw badRequest('sessionId is required');
    if (!body.name) throw badRequest('Tool name is required');
    if (body.mode !== undefined && !['live', 'text'].includes(body.mode)) throw badRequest('Invalid tool mode');
    if (body.mode === 'live' && !isLiveToolAllowed(body.name)) throw forbidden('This tool is not available in Live voice');
    const canRecoverAppointments = body.name === 'offerAppointmentRecoveryWorkflow'
      ? await appointmentRecoveryAvailable() : false;
    if (body.name === 'offerAppointmentRecoveryWorkflow' && !canRecoverAppointments) {
      throw unavailable('Appointment recovery is currently unavailable');
    }
    const toolSession = await getOwnedSession({ db, sessionId: body.sessionId, ownerHash, now: Date.now() });
    requireCurrentConsent(toolSession, config);
    const toolStarted = Date.now();
    const result = await executeToolCall(body.name, body.args || {}, {
      db,
      retrieval: services.retrieval,
      crm: services.crm,
      recoveryAvailable: canRecoverAppointments,
      ownerHash,
      sessionId: toolSession.id,
      locale: body.locale === 'fr' ? 'fr' : 'en',
      textProvider,
      config,
      cost,
      live: body.mode === 'live',
      compact: body.mode === 'live',
      portfolioContext: normalizePortfolioContext(body.portfolioContext)
    });
    if (result.ok) {
      await db.logEvent({
        level: 'info',
        event: 'tool.executed',
        detail: { sessionId: body.sessionId, tool: body.name, route: result.action?.route || null },
        now: toolStarted
      });
    }
    return json(result);
  });

  router.get('/api/knowledge/search', async ({ request, url }) => {
    await requirePrototypeKey(request, config, db);
    const query = url.searchParams.get('q') || '';
    if (!query.trim()) throw badRequest('q is required');
    return json({ query, results: services.retrieval.search(query, { limit: 5 }) });
  });

  router.get('/api/knowledge/chunks', async ({ request }) => {
    await requirePrototypeKey(request, config, db);
    return json({ chunks: listChunks() });
  });
}
