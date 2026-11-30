import { AppError, budgetExhausted, liveSessionLimit } from '../http/errors.js';

function micros(tokens, ratePerMillion) {
  const value = Number(tokens) || 0;
  if (value <= 0) return 0;
  return Math.ceil(value * ratePerMillion);
}

export function textCostMicros(usage = {}, rates) {
  const input = Number(usage.prompt ?? usage.promptTokenCount ?? usage.inputTokens ?? 0);
  const output = Number(usage.output ?? usage.candidatesTokenCount ?? usage.outputTokens ?? 0);
  return micros(input, rates.textInputPerMillion) + micros(output, rates.textOutputPerMillion);
}

export const LIVE_USAGE_LIMITS = {
  audioInputPerSecond: 40,
  audioOutputPerSecond: 60,
  textInputPerSecond: 60,
  thoughtsPerSecond: 60,
  tokenBuffer: 1000,
  textBuffer: 20000
};

export function boundLiveUsage(usage = {}, durationSeconds = 300) {
  const seconds = Math.max(60, Number(durationSeconds) || 300);
  const clamp = (value, perSecond, buffer) => Math.min(
    Math.max(0, Number(value) || 0),
    Math.ceil(seconds * perSecond) + buffer
  );
  const bound = {
    textInput: clamp(usage.textInput ?? usage.promptTextTokens, LIVE_USAGE_LIMITS.textInputPerSecond, LIVE_USAGE_LIMITS.textBuffer),
    audioInput: clamp(usage.audioInput ?? usage.promptAudioTokens, LIVE_USAGE_LIMITS.audioInputPerSecond, LIVE_USAGE_LIMITS.tokenBuffer),
    audioOutput: clamp(usage.audioOutput ?? usage.responseAudioTokens, LIVE_USAGE_LIMITS.audioOutputPerSecond, LIVE_USAGE_LIMITS.tokenBuffer),
    thoughtsTokenCount: clamp(usage.textOutput ?? usage.thoughtsTokens ?? usage.thoughtsTokenCount, LIVE_USAGE_LIMITS.thoughtsPerSecond, LIVE_USAGE_LIMITS.tokenBuffer)
  };
  const clamped = Number(usage.textInput ?? usage.promptTextTokens ?? 0) > bound.textInput
    || Number(usage.audioInput ?? usage.promptAudioTokens ?? 0) > bound.audioInput
    || Number(usage.audioOutput ?? usage.responseAudioTokens ?? 0) > bound.audioOutput
    || Number(usage.textOutput ?? usage.thoughtsTokens ?? usage.thoughtsTokenCount ?? 0) > bound.thoughtsTokenCount;
  return { usage: bound, clamped };
}

export function liveCostMicros(usage = {}, rates) {
  const textInput = Number(usage.textInput ?? usage.promptTextTokens ?? 0);
  const audioInput = Number(usage.audioInput ?? usage.promptAudioTokens ?? 0);
  const audioOutput = Number(usage.audioOutput ?? usage.responseAudioTokens ?? 0);
  const textOutput = Number(usage.textOutput ?? usage.thoughtsTokens ?? usage.thoughtsTokenCount ?? 0);
  return micros(textInput, rates.liveTextInputPerMillion)
    + micros(audioInput, rates.liveAudioInputPerMillion)
    + micros(audioOutput, rates.liveAudioOutputPerMillion)
    + micros(textOutput, rates.liveTextOutputPerMillion || 0);
}

export function estimateLiveSettlement({
  reservedUsdMicros = 0,
  reportedUsdMicros = 0,
  createdAt = 0,
  now = Date.now(),
  sessionSeconds = 600,
  reason = 'client_end',
  hasActivity = false,
  tokenUsable = false
} = {}) {
  const reserved = Math.max(0, Number(reservedUsdMicros) || 0);
  const reported = Math.max(0, Number(reportedUsdMicros) || 0);
  const seconds = Math.max(60, Number(sessionSeconds) || 600);
  const elapsed = Math.max(0, Math.min(seconds, (Number(now) - Number(createdAt ?? now)) / 1000));
  const base = {
    reservedUsdMicros: reserved,
    reportedUsdMicros: reported,
    estimatedUsdMicros: 0,
    unreportedUsdMicros: 0,
    settledUsdMicros: 0,
    elapsedSeconds: Math.round(elapsed * 1000) / 1000,
    reason
  };
  if (tokenUsable) {
    return {
      ...base,
      unreportedUsdMicros: Math.max(0, reserved - reported),
      settledUsdMicros: Math.max(reported, reserved),
      mode: 'conservative_early_end'
    };
  }
  if (reason === 'start_aborted' && elapsed <= 30 && !hasActivity) {
    return { ...base, settledUsdMicros: reported, mode: reported > 0 ? 'measured_aborted' : 'aborted_unused' };
  }
  if (reported > 0) {
    return { ...base, settledUsdMicros: reported, mode: 'measured_after_expiry' };
  }
  return { ...base, unreportedUsdMicros: reserved, settledUsdMicros: reserved, mode: 'conservative_no_report' };
}

export function createCostService({ db, config }) {
  async function budget(now = Date.now()) {
    const dayStart = Math.floor(now / 86_400_000) * 86_400_000;
    const dayEnd = dayStart + 86_400_000;
    const date = new Date(now);
    const monthStart = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
    const monthEnd = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
    const stored = async (key) => {
      if (typeof db.getControl !== 'function') return NaN;
      try { return Number(await db.getControl(key)); } catch { return NaN; }
    };
    const costBetween = typeof db.getCostBetween === 'function'
      ? db.getCostBetween.bind(db)
      : async (start) => db.getCostSince(start);
    const [dailySpent, monthlySpent, heldLive, heldText, dailyCapStored, monthlyCapStored] = await Promise.all([
      costBetween(dayStart, dayEnd),
      typeof db.getCostBetween === 'function' ? db.getCostBetween(monthStart, monthEnd) : db.getCostTotal(),
      db.sumHeldLiveTokens({ since: 0, now }),
      typeof db.sumHeldSpendReservations === 'function' ? db.sumHeldSpendReservations({ since: 0 }) : 0,
      stored('daily_spend_cap_usd_micros'),
      stored('monthly_spend_cap_usd_micros')
    ]);
    const dailyCap = Math.min(config.caps.dailyUsdMicros, Number.isFinite(dailyCapStored) && dailyCapStored > 0 ? dailyCapStored : config.caps.dailyUsdMicros);
    const monthlyCap = Math.min(config.caps.monthlyUsdMicros, Number.isFinite(monthlyCapStored) && monthlyCapStored > 0 ? monthlyCapStored : config.caps.monthlyUsdMicros);
    const heldReservations = heldLive + heldText;
    const daily = dailySpent + heldReservations;
    const monthly = monthlySpent + heldReservations;
    const dailyRemaining = Math.max(0, dailyCap - daily);
    const monthlyRemaining = Math.max(0, monthlyCap - monthly);
    return {
      dailyUsdMicros: daily,
      monthlyUsdMicros: monthly,
      dailySpentUsdMicros: dailySpent,
      monthlySpentUsdMicros: monthlySpent,
      heldLiveReservationsUsdMicros: heldLive,
      heldSpendReservationsUsdMicros: heldText,
      heldReservationsUsdMicros: heldReservations,
      heldMonthlyLiveReservationsUsdMicros: heldLive,
      heldMonthlySpendReservationsUsdMicros: heldText,
      heldMonthlyReservationsUsdMicros: heldReservations,
      dailyCapUsdMicros: dailyCap,
      monthlyCapUsdMicros: monthlyCap,
      dailyRemainingUsdMicros: dailyRemaining,
      monthlyRemainingUsdMicros: monthlyRemaining,
      dailyResetsAt: dayEnd,
      monthlyResetsAt: monthEnd,
      allowed: daily < dailyCap && monthly < monthlyCap
    };
  }

  async function assertBudget(now = Date.now(), neededUsdMicros = 0) {
    const state = await budget(now);
    const scope = state.dailyRemainingUsdMicros < neededUsdMicros
      ? 'daily'
      : state.monthlyRemainingUsdMicros < neededUsdMicros ? 'monthly' : null;
    if (!state.allowed || scope) {
      const effectiveScope = scope || (state.monthlyRemainingUsdMicros <= 0 ? 'monthly' : 'daily');
      throw new AppError(402, 'BUDGET_EXCEEDED',
        effectiveScope === 'monthly'
          ? 'The remaining monthly Nupa allowance is not enough for another request'
          : 'The remaining daily Nupa allowance is not enough for another request',
        { scope: effectiveScope, resetsAt: effectiveScope === 'monthly' ? state.monthlyResetsAt : state.dailyResetsAt }
      );
    }
    return state;
  }

  async function reserveText({ ownerHash, sessionId = null, now = Date.now() }) {
    const state = await assertBudget(now, config.limits.textReservationUsdMicros);
    const id = crypto.randomUUID();
    const dayStart = Math.floor(now / 86_400_000) * 86_400_000;
    const dayEnd = dayStart + 86_400_000;
    const date = new Date(now);
    const monthStart = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
    const monthEnd = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
    const created = await db.createSpendReservation({
      id,
      kind: 'text',
      ownerHash,
      sessionId,
      reservedUsdMicros: config.limits.textReservationUsdMicros,
      now,
      expiresAt: now + config.limits.spendReservationHoldMs,
      dayStart,
      dayEnd,
      monthStart,
      monthEnd,
      dailyCapUsdMicros: state.dailyCapUsdMicros,
      monthlyCapUsdMicros: state.monthlyCapUsdMicros
    });
    if (!created) {
      const after = await budget(now);
      const scope = after.monthlyRemainingUsdMicros < config.limits.textReservationUsdMicros ? 'monthly' : 'daily';
      throw budgetExhausted({
        scope,
        resetsAt: scope === 'monthly' ? after.monthlyResetsAt : after.dailyResetsAt,
        message: 'The remaining Nupa allowance cannot cover another text request'
      });
    }
    return { id, reservedUsdMicros: config.limits.textReservationUsdMicros };
  }

  async function reconcileText({ id, reportedUsdMicros = 0, now = Date.now() }) {
    if (!id) return false;
    return db.reconcileSpendReservation({ id, reportedUsdMicros, now });
  }

  async function failText({ id, now = Date.now() }) {
    if (!id) return false;
    return db.failSpendReservation({ id, now });
  }

  async function reserveLive({ ownerHash, sessionId, reservedUsdMicros, now = Date.now(), expiresAt, tokenLifetimeMs = 600_000 }) {
    if (typeof db.getHeldLiveTokenForSession === 'function') {
      const existing = await db.getHeldLiveTokenForSession({ ownerHash, sessionId, now });
      if (existing) {
        if (typeof db.logEvent === 'function') {
          await db.logEvent({
            level: 'warning',
            event: 'live.token.duplicate',
            detail: { sessionId, reservationId: existing.id, createdAt: existing.created_at, now },
            now
          }).catch(() => {});
        }
        throw liveSessionLimit('A Live token is already active for this session. End the previous session or wait for it to expire.');
      }
    }
    const state = await budget(now);
    const reservationId = crypto.randomUUID();
    const dayStart = Math.floor(now / 86_400_000) * 86_400_000;
    const dayEnd = dayStart + 86_400_000;
    const date = new Date(now);
    const monthStart = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
    const monthEnd = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
    const created = await db.createLiveTokenReservation({
      id: reservationId,
      ownerHash,
      sessionId,
      reservedUsdMicros,
      now,
      expiresAt,
      dayStart,
      dayEnd,
      monthStart,
      monthEnd,
      dailyCapUsdMicros: state.dailyCapUsdMicros,
      monthlyCapUsdMicros: state.monthlyCapUsdMicros,
      maxConcurrent: config.limits.maxConcurrentLiveSessions,
      maxPerOwner: config.limits.maxLiveSessionsPerOwner,
      accountForGateway: config.voiceGateway?.bound,
      tokenLifetimeMs
    });
    if (!created) {
      const [after, concurrent, ownerConcurrent, usable] = await Promise.all([
        budget(now),
        db.countHeldLiveTokens({ now }),
        db.countHeldLiveTokensForOwner({ ownerHash, now }),
        typeof db.countUsableLiveTokens === 'function'
          ? db.countUsableLiveTokens({ since: now - tokenLifetimeMs, now })
          : 0
      ]);
      if (usable >= config.limits.maxConcurrentLiveSessions || concurrent >= config.limits.maxConcurrentLiveSessions || ownerConcurrent >= config.limits.maxLiveSessionsPerOwner) {
        throw liveSessionLimit('Voice capacity is currently full. A previous provider token or another visitor is still counted toward the Live limit; try again after a retained token expires.');
      }
      const scope = after.monthlyRemainingUsdMicros < reservedUsdMicros ? 'monthly' : 'daily';
      throw budgetExhausted({
        scope,
        resetsAt: scope === 'monthly' ? after.monthlyResetsAt : after.dailyResetsAt,
        message: 'The remaining allowance cannot cover another Live voice session'
      });
    }
    return { ...state, reservationId };
  }

  async function record({ requestId, provider = 'gemini', model, capability, inputTokens = 0, outputTokens = 0, usdMicros, now = Date.now() }) {
    if (!usdMicros || usdMicros <= 0) return 0;
    await db.recordCost({
      requestId,
      provider,
      model,
      capability,
      inputTokens,
      outputTokens,
      usdMicros,
      createdAt: now
    });
    return usdMicros;
  }

  async function recordText({ requestId, model, usage, capability = 'text_chat', now = Date.now() }) {
    const usdMicros = textCostMicros(usage, config.rates);
    const inputTokens = Number(usage.prompt ?? usage.promptTokenCount ?? 0);
    const outputTokens = Number(usage.output ?? usage.candidatesTokenCount ?? 0);
    await record({ requestId, model, capability, inputTokens, outputTokens, usdMicros, now });
    return usdMicros;
  }

  async function settleExpiredLiveTokens({ now = Date.now(), limit = 100 } = {}) {
    if (typeof db.listExpiredLiveTokens !== 'function') return { settled: 0, usdMicros: 0 };
    const rows = await db.listExpiredLiveTokens({ now, limit });
    let usdMicros = 0;
    let settled = 0;
    for (const row of rows) {
      const hasActivity = typeof db.hasLiveActivityForReservation === 'function'
        ? await db.hasLiveActivityForReservation({ reservationId: row.id, now }).catch(() => false)
        : false;
      const estimate = estimateLiveSettlement({
        reservedUsdMicros: row.reserved_usd_micros,
        reportedUsdMicros: row.reported_usd_micros,
        createdAt: row.created_at,
        now,
        sessionSeconds: config.limits?.liveSessionSeconds || 600,
        reason: 'token_expired',
        hasActivity
      });
      const changed = await db.markLiveTokenExpired({ id: row.id, now });
      if (!changed) continue;
      if (estimate.estimatedUsdMicros > 0) {
        await record({
          requestId: `live-estimate:${row.id}`,
          model: config.liveModel || 'gemini-live',
          capability: 'live_estimated',
          inputTokens: 0,
          outputTokens: 0,
          usdMicros: estimate.estimatedUsdMicros,
          now
        });
      }
      if (estimate.unreportedUsdMicros > 0) {
        await record({
          requestId: `live-settle:${row.id}`,
          model: config.liveModel || 'gemini-live',
          capability: 'live_unreported',
          inputTokens: 0,
          outputTokens: 0,
          usdMicros: estimate.unreportedUsdMicros,
          now
        });
      }
      usdMicros += estimate.settledUsdMicros;
      settled++;
    }
    return { settled, usdMicros };
  }

  async function settleExpiredTextReservations({ now = Date.now(), limit = 100 } = {}) {
    if (typeof db.listExpiredSpendReservations !== 'function') return { settled: 0, usdMicros: 0 };
    const rows = await db.listExpiredSpendReservations({ now, limit });
    let usdMicros = 0;
    let settled = 0;
    for (const row of rows) {
      const amount = Number(row.reserved_usd_micros || 0);
      const changed = await db.markSpendReservationExpired({ id: row.id, now });
      if (!changed) continue;
      await record({
        requestId: `text-settle:${row.id}`,
        model: config.textModel || 'gemini-text',
        capability: 'text_unreported',
        inputTokens: 0,
        outputTokens: 0,
        usdMicros: amount,
        now
      });
      settled++;
      usdMicros += amount;
    }
    return { settled, usdMicros };
  }

  async function recordLive({ requestId, model, usage, capability = 'live_voice', now = Date.now(), reservationId = null, ownerHash = null, sessionId = null }) {
    let reservation = null;
    if (reservationId) {
      reservation = await db.getLiveTokenReservation(reservationId);
      if (!reservation || reservation.owner_hash !== ownerHash || reservation.session_id !== sessionId) {
        throw new AppError(409, 'LIVE_RESERVATION_INVALID', 'The Live token reservation is invalid for this session');
      }
      if (reservation.status !== 'held') return 0;
    }
    const durationSeconds = reservation
      ? Math.max(60, (Number(reservation.expires_at || now) - Number(reservation.created_at || now)) / 1000)
      : 300;
    const bounded = boundLiveUsage(usage, durationSeconds);
    const actual = liveCostMicros(bounded.usage, config.rates);
    const inputTokens = bounded.usage.textInput + bounded.usage.audioInput;
    const outputTokens = bounded.usage.audioOutput + bounded.usage.thoughtsTokenCount;
    if (bounded.clamped) {
      await db.logEvent({
        level: 'warning',
        event: 'live.usage.clamped',
        detail: {
          reservationId,
          sessionId,
          durationSeconds,
          reported: {
            textInput: Number(usage.textInput ?? 0),
            audioInput: Number(usage.audioInput ?? 0),
            audioOutput: Number(usage.audioOutput ?? 0),
            thoughts: Number(usage.thoughtsTokenCount ?? 0)
          },
          accepted: bounded.usage
        },
        now
      }).catch(() => {});
    }
    if (reservation) {
      const added = await db.addLiveTokenReportedUsage({ id: reservationId, usdMicros: actual, now });
      if (!added) return 0;
    }
    await record({ requestId, model, capability, inputTokens, outputTokens, usdMicros: actual, now });
    return actual;
  }

  async function endLive({ reservationId, ownerHash, sessionId, now = Date.now(), reason = 'client_end' }) {
    if (!reservationId) return { released: false, unreportedUsdMicros: 0, settledUsdMicros: 0, reason };
    const reservation = await db.getLiveTokenReservation(reservationId);
    if (!reservation || reservation.owner_hash !== ownerHash || reservation.session_id !== sessionId) {
      throw new AppError(409, 'LIVE_RESERVATION_INVALID', 'The Live token reservation is invalid for this session');
    }
    if (reservation.status !== 'held') return { released: false, unreportedUsdMicros: 0, settledUsdMicros: 0, reason };
    const perMinute = Number(config.limits?.liveTokenReservationPerMinuteUsdMicros) || 30_000;
    const derivedSeconds = Math.max(60, Math.round((Number(reservation.reserved_usd_micros || 0) / perMinute) * 60));
    const tokenSeconds = Math.min(config.limits?.maxLiveSessionSeconds || 600, derivedSeconds);
    const tokenUsable = now < Number(reservation.created_at ?? now) + tokenSeconds * 1000;
    const hasActivity = typeof db.hasLiveActivityForReservation === 'function'
      ? await db.hasLiveActivityForReservation({ reservationId, now }).catch(() => false)
      : false;
    const estimate = estimateLiveSettlement({
      reservedUsdMicros: reservation.reserved_usd_micros,
      reportedUsdMicros: reservation.reported_usd_micros,
      createdAt: reservation.created_at,
      now,
      sessionSeconds: config.limits?.liveSessionSeconds || 600,
      reason,
      hasActivity,
      tokenUsable
    });
    if (estimate.estimatedUsdMicros > 0) {
      await record({
        requestId: `live-estimate:${reservationId}`,
        model: config.liveModel || 'gemini-live',
        capability: 'live_estimated',
        inputTokens: 0,
        outputTokens: 0,
        usdMicros: estimate.estimatedUsdMicros,
        now
      });
    }
    if (estimate.unreportedUsdMicros > 0) {
      await record({
        requestId: `live-end:${reservationId}`,
        model: config.liveModel || 'gemini-live',
        capability: 'live_unreported',
        inputTokens: 0,
        outputTokens: 0,
        usdMicros: estimate.unreportedUsdMicros,
        now
      });
    }
    await db.releaseLiveToken({ id: reservationId, now });
    if (typeof db.logEvent === 'function') {
      await db.logEvent({
        level: estimate.settledUsdMicros > 0 ? 'info' : 'warning',
        event: 'live.settlement',
        detail: {
          reservationId,
          sessionId,
          reason,
          mode: estimate.mode,
          reservedUsdMicros: estimate.reservedUsdMicros,
          reportedUsdMicros: estimate.reportedUsdMicros,
          estimatedUsdMicros: estimate.estimatedUsdMicros,
          unreportedUsdMicros: estimate.unreportedUsdMicros,
          settledUsdMicros: estimate.settledUsdMicros,
          elapsedSeconds: estimate.elapsedSeconds,
          tokenUsable
        },
        now
      }).catch(() => {});
    }
    return {
      ended: true,
      released: true,
      settledUsdMicros: estimate.settledUsdMicros,
      estimatedUsdMicros: estimate.estimatedUsdMicros,
      unreportedUsdMicros: estimate.unreportedUsdMicros,
      reportedUsdMicros: estimate.reportedUsdMicros,
      reservedUsdMicros: estimate.reservedUsdMicros,
      mode: estimate.mode,
      reason
    };
  }

  return {
    budget,
    assertBudget,
    reserveText,
    reconcileText,
    failText,
    reserveLive,
    record,
    recordText,
    recordLive,
    endLive,
    settleExpiredLiveTokens,
    settleExpiredTextReservations,
    textCostMicros: (usage) => textCostMicros(usage, config.rates),
    liveCostMicros: (usage) => liveCostMicros(usage, config.rates),
    list: (limit) => db.listCostEvents(limit)
  };
}
