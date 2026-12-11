import { AppError, badRequest, conflict, liveSessionLimit, tooMany } from '../http/errors.js';
import {
  appendTurn,
  buildConversationBrief,
  buildSystemPrompt,
  createSessionForOwner,
  detectLocale,
  getOwnedSession,
  historyContents,
  requireCurrentConsent,
  summarizeIfNeeded
} from '../sessions/manager.js';
import { executeToolCalls, getLiveToolDeclarations, getToolDeclarations } from '../tools/registry.js';
import { normalizePortfolioContext, contextInstruction } from '../knowledge/context.js';
import { buildGroundingContext, normalizeOverrides } from '../knowledge/grounding.js';
import { updateVisitorProfile } from '../sessions/visitor.js';
import { normalizeConsent } from '../privacy/consent.js';
import { concurrentTokenBudget } from '../live/token-budget.js';
import { sha256Hex } from '../auth/secure.js';
import { visualIntent } from '../tools/visual-intent.js';
import { classifyReceptionistIntent } from '../sessions/receptionist-intent.js';
import { readPolicy } from './receptionist-policy.js';

function cleanText(value, max) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (!text) throw badRequest('Message cannot be empty');
  if (text.length > max) throw badRequest(`Message exceeds ${max} characters`);
  return text;
}

function plainText(value) {
  return String(value || '')
    .replace(/\*\*(.*?)\*\*/gs, '$1')
    .replace(/__(.*?)__/gs, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const SOURCE_ROUTE = /^\/(?:home|me(?:\/brain)?|journey(?:\/[a-z0-9-]+)?|professional-overview|case-study\/nour-os-nupa|projects(?:\/[a-z0-9-]+(?:\/flow(?:\/[a-z0-9-]+)?)?)?|contact)$/;

// When an answer is conversational rather than navigational, keep a small
// first-party route so the client can offer "Open in portfolio" without
// guessing the destination. No source is returned if an action already opened
// or highlighted something.
const SOURCE_STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'is', 'are', 'was', 'were', 'be', 'been', 'to', 'of', 'in', 'on',
  'for', 'with', 'from', 'at', 'by', 'this', 'that', 'these', 'those', 'it', 'its', 'as', 'into', 'about',
  'nour', 'nupa', 'his', 'her', 'their', 'you', 'your', 'we', 'our', 'they', 'he', 'she', 'has', 'have',
  'le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'et', 'ou', 'que', 'qui', 'dans', 'sur', 'pour',
  'avec', 'sans', 'est', 'sont', 'son', 'sa', 'ses', 'ce', 'cette', 'ces', 'il', 'elle', 'ils', 'elles'
]);

function sourceTokens(value) {
  return new Set(String(value || '').toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g) || []);
}

function sourceOverlap(reply, result) {
  const replyTokens = sourceTokens(reply);
  if (!replyTokens.size) return 0;
  const titleTokens = sourceTokens(result.title);
  const textTokens = sourceTokens(result.text);
  let score = 0;
  for (const token of replyTokens) {
    if (SOURCE_STOPWORDS.has(token) || token.length < 3) continue;
    if (titleTokens.has(token)) score += 3;
    else if (textTokens.has(token)) score += 1;
  }
  return score;
}

export function answerSource({ locale = 'en', actions = [], searchResults = [], currentRoute = '', reply = '' } = {}) {
  if (actions.length) return null;
  const candidates = searchResults
    .filter(({ route }) => typeof route === 'string' && SOURCE_ROUTE.test(route))
    .map((result, index) => {
      const overlap = sourceOverlap(reply, result);
      return { result, index, overlap, score: overlap + (Number(result.score) || 0) * 0.1 };
    })
    .sort((first, second) => second.score - first.score || first.index - second.index);
  const best = candidates[0];
  if (!best || best.result.route === currentRoute || (String(reply).trim() && !best.overlap)) return null;
  return {
    label: locale === 'fr' ? 'Ouvrir dans le portfolio' : 'Open in portfolio',
    route: best.result.route,
    title: String(best.result.title || '').slice(0, 120)
  };
}

function aggregateUsage(total, usage) {
  if (!usage) return total;
  total.prompt += Number(usage.prompt || 0);
  total.output += Number(usage.output || 0);
  total.total += Number(usage.total || 0);
  total.promptText += Number(usage.promptText || 0);
  total.promptAudio += Number(usage.promptAudio || 0);
  total.outputAudio += Number(usage.outputAudio || 0);
  return total;
}

function dedupeActions(actions) {
  const seen = new Set();
  return actions.filter((action) => {
    const key = JSON.stringify(action);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function handleChat({
  db,
  config,
  provider,
  cost,
  retrieval,
  crm,
  recoveryAvailable = false,
  flags,
  ownerHash,
  clientHash,
  body,
  now,
  requestId,
  signal,
  onDelta
}) {
  const check = () => signal?.throwIfAborted();
  check();
  const message = cleanText(body.message, config.limits.maxMessageChars);
  const locale = detectLocale(message, body.locale || 'auto');
  const portfolioContext = normalizePortfolioContext(body.portfolioContext);

  const rate = await db.checkRateLimit({
    bucket: `chat:${clientHash}`,
    limit: config.limits.chatRateLimit,
    windowMs: config.limits.rateLimitWindowMs,
    now
  });
  if (!rate.allowed) throw tooMany('Too many chat requests. Please wait before trying again.');
  const globalRate = await db.checkRateLimit({
    bucket: 'chat:global',
    limit: config.limits.globalChatRateLimit,
    windowMs: config.limits.rateLimitWindowMs,
    now
  });
  if (!globalRate.allowed) throw tooMany('Nupa is receiving too many requests right now. Please try again shortly.');

  let session;
  let newConsent = null;
  if (body.sessionId) {
    session = await getOwnedSession({ db, sessionId: body.sessionId, ownerHash, now });
    requireCurrentConsent(session, config);
  } else {
    newConsent = normalizeConsent(body.consent);
    if ((config.betaAccessRequired || config.publicAccess) && !newConsent) throw badRequest('Confirm that you are 18 or older and agree to the current Terms and Privacy Policy', 'CONSENT_REQUIRED');
  }

  if (!session) {
    session = await createSessionForOwner({ db, ownerHash, locale, state: newConsent ? { consent: newConsent } : {}, now, ttlMs: config.limits.sessionTtlMs });
  }
  const clientId = body.clientMessageId;
  if (clientId !== undefined && (typeof clientId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(clientId))) throw badRequest('Invalid client message ID');
  const turnId = clientId ? await sha256Hex(`chat:${session.id}:${clientId}`) : null;
  const claimKey = clientId ? `chat:${session.id}:${clientId}` : null;
  let replay;
  if (turnId) {
    replay = async () => {
      const saved = await db.getTextTurn(session.id, turnId);
      if (!saved.assistant) return null;
      if (saved.user?.content !== message) throw conflict('This message ID already belongs to another message');
      return { sessionId: session.id, locale: saved.assistant.locale, reply: saved.assistant.content,
        actions: [], sourceLink: saved.assistant.meta.sourceLink || null, replayed: true, turnId,
        usage: saved.assistant.meta.usage, costUsdMicros: saved.assistant.meta.costUsdMicros,
        budget: await cost.budget(now), rateLimit: { remaining: rate.remaining, resetAt: rate.resetAt } };
    };
    const saved = await replay();
    if (saved) return saved;
  }

  const lease = crypto.randomUUID();
  const leaseAt = Date.now();
  if (!await db.acquireConversation(session.id, lease, leaseAt, 120_000)) {
    throw new AppError(409, 'CONVERSATION_BUSY', 'Another tab or voice session is using this conversation');
  }
  let claimed = false;
  let reservation;
  let commitAttempted = false;
  let unsettledProviderCall = false;
  try {
  if (claimKey) {
    if (!await db.claimAction({ key: claimKey, type: 'chat_message', now })) {
      const completed = await replay();
      if (completed) return completed;
      throw conflict('This message is still processing or its outcome is not yet known');
    }
    claimed = true;
  }
  session = await getOwnedSession({ db, sessionId: session.id, ownerHash });
  requireCurrentConsent(session, config);
  reservation = await cost.reserveText({ ownerHash, sessionId: session.id, now });
  check();

  const history = await historyContents({ db, sessionId: session.id, maxMessages: config.limits.maxHistoryMessages });
  const previousMessages = await db.listMessages(session.id, 64);
  const brief = buildConversationBrief({ session, messages: previousMessages, maxMessages: 6, query: message });
  const overrides = normalizeOverrides(await db.listKnowledgeOverrides());
  const visitor = updateVisitorProfile(session.state?.visitor, { userText: message, context: portfolioContext, locale, now });
  const grounding = buildGroundingContext({ query: message, portfolioContext, overrides, mode: 'text' });
  const systemInstruction = `${buildSystemPrompt({
    persona: flags.persona,
    context: grounding.text,
    brief,
    locale,
    mode: 'text',
    portfolioContext: contextInstruction(portfolioContext),
    visitor
  })}

RECEPTIONIST BOUNDARY: Keep ordinary portfolio questions as ordinary conversation. When professional interest is clear, you may offer the narrow first-party inquiry, booking, or appointment-review workflow. Read-only availability must come only from lookupMeetingAvailability. Never state that an inquiry was submitted or an appointment was booked, rescheduled, or cancelled based on your text or a conversational “yes”. Only the separate first-party review interface can authorize a protected action; never claim it completed until the service returns a confirmed result. The workflow tools only open that interface or retrieve minimal information; they cannot execute mutations.`;

  const contents = [...history, { role: 'user', parts: [{ text: message }] }];
  const actions = [];
  const totalUsage = { prompt: 0, output: 0, total: 0, promptText: 0, promptAudio: 0, outputAudio: 0 };
  let totalCostMicros = 0;
  let callIndex = 0;
  let response;
  // Initial tool planning, when needed, is never streamed. The final writer
  // sees verified retrieval/tool results with no tools or external authority.
  const guidance = visualIntent(message, { ...(portfolioContext || {}), live: false });
  const straightToAnswer = Boolean(onDelta && (guidance.actions?.length || (grounding.searchResults.length &&
    !/\b(compare|compar\w*|trace|expand|open|zoom|show|ouvre\w*|montre\w*)\b/i.test(message)) ||
    /^(?:hello|hi|hey|bonjour|salut|merci|thanks|thank you)[!.\s]*$/i.test(message)));

  for (let round = 0; round < 3; round++) {
    const streamSafe = Boolean(onDelta && (straightToAnswer || round > 0));
    check();
    unsettledProviderCall = true;
    response = await provider.generate({
      systemInstruction,
      contents,
      tools: streamSafe ? [] : getToolDeclarations({
        exclude: recoveryAvailable ? [] : ['offerAppointmentRecoveryWorkflow']
      }),
      signal,
      ...(streamSafe ? { onDelta } : {}),
      temperature: 0.7,
      maxOutputTokens: 900
    });
    callIndex++;
    totalCostMicros += await cost.recordText({
      requestId: `${requestId}:text:${callIndex}`,
      model: response.model || config.textModel,
      usage: response.usage,
      capability: round === 0 ? 'text_chat' : 'text_tool_followup',
      now
    });
    aggregateUsage(totalUsage, response.usage);
    unsettledProviderCall = false;
    check();

    if (!response.toolCalls?.length) break;

    const executed = await executeToolCalls(response.toolCalls, {
      db, retrieval, crm, recoveryAvailable, ownerHash, sessionId: session.id, locale,
      portfolioContext, textProvider: provider, config, cost
    });
    for (const item of executed) {
      if (item.actions?.length) actions.push(...item.actions);
      else if (item.action) actions.push(item.action);
    }
    contents.push({ role: 'model', parts: response.parts || response.toolCalls.map((call) => ({ functionCall: { name: call.name, args: call.args } })) });
    contents.push({
      role: 'user',
      parts: executed.map((item) => ({
        functionResponse: {
          name: item.call.name,
          ...(item.call.id ? { id: item.call.id } : {}),
          response: item.modelResponse || (item.ok ? { ok: true } : { ok: false, error: item.error?.code || 'TOOL_FAILED' })
        }
      }))
    });
  }

  let reply = plainText(response?.text || '');
  const receptionistIntent = classifyReceptionistIntent(message);
  if (receptionistIntent && !actions.some((action) => action.type === 'receptionistFlow')) {
    actions.push({ type: 'receptionistFlow', workflow: receptionistIntent });
  }
  const uniqueActions = guidance.noEffects ? [] : dedupeActions(actions.length ? actions : reply ? guidance.actions || [] : []);
  const source = guidance.noEffects || !reply || /couldn['’]t find a reliable answer|n['’]ai pas trouvé de réponse fiable/i.test(reply)
    ? null
    : answerSource({
      locale,
      actions: uniqueActions,
      searchResults: grounding.searchResults,
      currentRoute: portfolioContext?.route || '',
      reply
    });
  if (!reply && uniqueActions.length) {
    const presentation = uniqueActions.find((action) => action.type === 'presentationStart');
    const visual = uniqueActions.find((action) => action.type === 'highlightElement' || action.type === 'spotlightElement' || action.type === 'compareElements');
    if (presentation) {
      reply = locale === 'fr'
        ? `Commençons par ${presentation.label || 'ce projet'}. Je vais vous en montrer les étapes.`
        : `Let's start with ${presentation.label || 'this project'}. I'll show you the key steps.`;
    } else if (visual) {
      reply = locale === 'fr' ? 'Voici l’élément pertinent.' : 'Here is the relevant part.';
    } else {
      reply = locale === 'fr' ? 'Je vous ouvre cela.' : "I'm opening that for you.";
    }
  }
  if (!reply) {
    reply = locale === 'fr'
      ? "Je n'ai pas trouvé de réponse fiable dans le portfolio public."
      : "I couldn't find a reliable answer in the public portfolio.";
  }

  check();
  if (Date.now() >= leaseAt + 115_000) throw conflict('The conversation turn expired');
  commitAttempted = true;
  const meta = { actions: uniqueActions, sourceLink: source, model: response?.model || config.textModel, source: 'text', portfolioContext };
  if (!await db.appendTextTurn({ sessionId: session.id, turnId: turnId || crypto.randomUUID(), userText: message, assistantText: reply,
    locale, usage: totalUsage, meta: { ...meta, usage: totalUsage, costUsdMicros: totalCostMicros }, visitor, lease,
    now: Date.now(), expiresAt: Date.now() + config.limits.sessionTtlMs })) throw conflict('The conversation turn expired');

  let summaryUpdated = false;
  // Public deadline-bound responses never start an optional, independently
  // billed model call after commit. Preserve existing briefs and recent turns.
  if (!signal) try {
    const summary = await summarizeIfNeeded({
      db,
      session,
      provider,
      triggerMessages: config.limits.summaryTriggerMessages,
      now
    });
    if (summary) {
      summaryUpdated = true;
      totalCostMicros += await cost.recordText({
        requestId: `${requestId}:summary`,
        model: summary.model || config.textModel,
        usage: summary.usage,
        capability: 'conversation_summary',
        now
      });
    }
  } catch {
    // Summaries are best-effort and must never fail a visitor response.
  }

  await cost.reconcileText({ id: reservation.id, reportedUsdMicros: totalCostMicros, now }).catch(() => {});
  return {
    sessionId: session.id,
    ...(turnId ? { turnId } : {}),
    locale,
    reply,
    actions: uniqueActions,
    sourceLink: source,
    usage: totalUsage,
    costUsdMicros: totalCostMicros,
    summaryUpdated,
    budget: await cost.budget(now),
    rateLimit: { remaining: rate.remaining, resetAt: rate.resetAt },
    budgetBefore: { allowed: true }
  };
  } catch (error) {
    if (reservation && !unsettledProviderCall) await cost.failText({ id: reservation.id, now }).catch(() => {});
    if (claimed && !commitAttempted) await db.releaseFailedChatClaim(claimKey).catch(() => {});
    throw error;
  } finally {
    await db.releaseConversation(session.id, lease).catch(() => {});
  }
}

export async function handleLiveToken({
  db,
  config,
  provider,
  cost,
  recoveryAvailable = false,
  flags,
  ownerHash,
  clientHash,
  body,
  now
}) {
  let rate = null;
  if (config.limits.liveRateLimit > 0) {
    rate = await db.checkRateLimit({
      bucket: `live:${clientHash}`,
      limit: config.limits.liveRateLimit,
      windowMs: config.limits.rateLimitWindowMs,
      now
    });
    if (!rate.allowed) throw tooMany('Too many Live sessions. Please wait before trying again.');
  }
  if (config.limits.globalLiveRateLimit > 0) {
    const globalRate = await db.checkRateLimit({
      bucket: 'live:global',
      limit: config.limits.globalLiveRateLimit,
      windowMs: config.limits.rateLimitWindowMs,
      now
    });
    if (!globalRate.allowed) throw tooMany('Nupa voice is receiving too many requests right now. Please try again shortly.');
  }

  const dayStart = Math.floor(now / 86_400_000) * 86_400_000;
  const tokensToday = await db.countLiveTokensSince(dayStart);
  if (config.limits.maxLiveTokensPerDay > 0 && tokensToday >= config.limits.maxLiveTokensPerDay) {
    throw liveSessionLimit('The daily voice session limit has been reached. Try again after the daily reset.', dayStart + 86_400_000);
  }

  const locale = body.locale === 'fr' || body.locale === 'en' ? body.locale : 'auto';
  let session;
  let newConsent = null;
  if (body.sessionId) {
    session = await getOwnedSession({ db, sessionId: body.sessionId, ownerHash, now });
    requireCurrentConsent(session, config);
  } else {
    newConsent = normalizeConsent(body.consent);
    if ((config.betaAccessRequired || config.publicAccess) && !newConsent) throw badRequest('Confirm that you are 18 or older and agree to the current Terms and Privacy Policy', 'CONSENT_REQUIRED');
  }

  const storedSeconds = Number(await db.getControl('live_session_seconds'));
  const requestedSeconds = Number.isFinite(storedSeconds) && storedSeconds > 0 ? storedSeconds : config.limits.liveSessionSeconds;
  const sessionSeconds = Math.min(config.limits.maxLiveSessionSeconds, Math.max(60, Math.round(requestedSeconds)));
  const reservationUsdMicros = Math.max(
    config.limits.liveTokenReservationUsdMicros,
    Math.ceil((sessionSeconds / 60) * config.limits.liveTokenReservationPerMinuteUsdMicros)
  );

  if (!session) {
    session = await createSessionForOwner({ db, ownerHash, locale, state: newConsent ? { consent: newConsent } : {}, now, ttlMs: config.limits.sessionTtlMs });
  }
  const reservation = await cost.reserveLive({
    ownerHash,
    sessionId: session.id,
    reservedUsdMicros: reservationUsdMicros,
    now,
    expiresAt: now + config.limits.liveTokenHoldMs,
    tokenLifetimeMs: sessionSeconds * 1000
  });
  let lease;
  try {
    lease = await db.acquireLiveSessionLease({
      sessionId: session.id,
      ownerHash,
      tokenId: reservation.reservationId,
      now,
      expiresAt: now + sessionSeconds * 1000,
      maxConcurrent: config.limits.maxConcurrentLiveSessions,
      maxPerOwner: config.limits.maxLiveSessionsPerOwner
    });
  } catch (error) {
    await db.failLiveToken({ id: reservation.reservationId, now }).catch(() => {});
    throw error;
  }
  if (!lease) {
    await db.failLiveToken({ id: reservation.reservationId, now }).catch(() => {});
    throw liveSessionLimit('Voice capacity is currently full. A previous provider token or another visitor is still counted toward the Live limit; try again after a retained token expires.');
  }
  const activeSessions = typeof db.countLiveSessionLeases === 'function'
    ? await db.countLiveSessionLeases({ now }).catch(() => 1)
    : 1;
  const setup = await buildLiveSetup({ db, config, flags, session, locale, body, now, recoveryAvailable });
  const { contextWindowCompression, tools, systemInstruction, voice, detected } = setup;
  const { triggerTokens, slidingWindow: { targetTokens } } = contextWindowCompression;
  const tokenBudget = concurrentTokenBudget({
    tierTpm: config.limits.liveInputTpmTierLimit,
    softLimit: config.limits.liveInputTpmSoftLimit,
    hardLimit: config.limits.liveInputTpmHardLimit,
    activeSessions,
    maxConcurrent: config.limits.maxConcurrentLiveSessions
  });
  const reservationId = reservation.reservationId;
  let token;
  try {
    token = await provider.mintToken({
      systemInstruction,
      tools,
      voice,
      contextWindowCompression,
      expireMs: sessionSeconds * 1000,
      newSessionExpireMs: config.limits.liveTokenNewSessionTtlSeconds * 1000
    });
  } catch (error) {
    await db.failLiveToken({ id: reservationId, now }).catch(() => {});
    await db.deleteLiveSessionLease(session.id, reservationId).catch(() => {});
    await db.logEvent({
      level: 'warning',
      event: 'live.token.failed',
      detail: {
        sessionId: session.id,
        model: config.liveModel,
        stage: 'mint',
        errorName: String(error?.name || '').slice(0, 64),
        errorCode: String(error?.code || '').slice(0, 64),
        status: Number(error?.status) || null
      },
      now
    }).catch(() => {});
    throw error;
  }

  await db.logEvent({
    level: 'info',
    event: 'live.token.issued',
    detail: {
      sessionId: session.id,
      model: config.liveModel,
      reservationUsdMicros,
      contextTriggerTokens: Number(triggerTokens),
      contextTargetTokens: Number(targetTokens),
      activeLiveSessions: tokenBudget.activeSessions
    },
    now
  });

  return {
    sessionId: session.id,
    token: token.token,
    model: token.model,
    expiresAt: token.expiresAt,
    newSessionExpiresAt: token.newSessionExpiresAt,
    reservationId,
    reservationUsdMicros,
    sessionSeconds,
    config: {
      responseModalities: ['AUDIO'],
      systemInstruction,
      tools: [{ functionDeclarations: tools }],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
      contextWindowCompression
    },
    tokenBudget: {
      tierTpm: tokenBudget.tierTpm,
      softLimit: tokenBudget.softLimit,
      hardLimit: tokenBudget.hardLimit,
      activeSessions: tokenBudget.activeSessions,
      maxConcurrent: tokenBudget.maxConcurrent,
      contextTriggerTokens: Number(triggerTokens),
      contextTargetTokens: Number(targetTokens)
    },
    locale: detected,
    rateLimit: rate
      ? { remaining: rate.remaining, resetAt: rate.resetAt }
      : { remaining: null, resetAt: null, unlimited: true }
  };
}

export async function buildLiveSetup({ db, config, flags, session, locale, body, now, recoveryAvailable = false }) {
  const messages = await db.listMessages(session.id, 64);
  const portfolioContext = normalizePortfolioContext(body.portfolioContext);
  const brief = buildConversationBrief({ session, messages, maxMessages: 6,
    query: [messages.findLast(({ role }) => role === 'user')?.content, portfolioContext?.projectId, portfolioContext?.chapterId].filter(Boolean).join(' ') });
  const latestUserText = messages.findLast((message) => message.role === 'user')?.content || '';
  const detected = detectLocale(latestUserText, locale);
  let visitor = session.state?.visitor || null;
  for (const item of messages.filter((message) => message.role === 'user').slice(-6)) {
    visitor = updateVisitorProfile(visitor, { userText: item.content, context: portfolioContext, locale: detected, now });
  }
  const overrides = normalizeOverrides(await db.listKnowledgeOverrides());
  const grounding = buildGroundingContext({ query: latestUserText, portfolioContext, overrides, mode: 'live' });
  const baseSystemInstruction = buildSystemPrompt({
    persona: flags.persona,
    context: grounding.text,
    brief,
    locale: detected,
    mode: 'live',
    operatorStyle: true,
    portfolioContext: contextInstruction(portfolioContext),
    visitor
  });
  let schedulingClock = `Current server UTC time: ${new Date(now).toISOString()}.`;
  try {
    const timezone = (await readPolicy(db)).timezone;
    const localNow = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: timezone
    }).format(now);
    schedulingClock += ` Business-local date and time: ${localNow} (${timezone}). For a requested calendar day, pass that exact YYYY-MM-DD as localDate; the service resolves and verifies slots in this configured timezone. If a relative date is ambiguous, ask one short clarification instead of guessing.`;
  } catch {
    schedulingClock += ' Do not guess a business-local date or timezone; ask one brief clarification if needed.';
  }
  const systemInstruction = `${baseSystemInstruction}\n\nSCHEDULING CLOCK\n${schedulingClock}`;
  const triggerTokens = Math.max(8_000, Number(config.limits.liveContextTriggerTokens) || 32_000);
  const targetTokens = Math.min(triggerTokens - 1_000, Math.max(4_000, Number(config.limits.liveContextTargetTokens) || 16_000));
  return {
    systemInstruction,
    tools: getLiveToolDeclarations({
      exclude: recoveryAvailable ? [] : ['offerAppointmentRecoveryWorkflow']
    }),
    voice: config.liveVoice,
    detected,
    contextWindowCompression: {
      triggerTokens: String(triggerTokens),
      slidingWindow: { targetTokens: String(targetTokens) }
    }
  };
}

export async function handleLiveTurn({
  db,
  config,
  cost,
  ownerHash,
  body,
  now,
  requestId
}) {
  const session = await getOwnedSession({ db, sessionId: body.sessionId, ownerHash, now });
  requireCurrentConsent(session, config);
  if (!body.reservationId) throw badRequest('reservationId is required');
  const userText = String(body.userText || '').replace(/\s+/g, ' ').trim().slice(0, config.limits.maxMessageChars);
  const assistantText = String(body.assistantText || '').replace(/\s+/g, ' ').trim().slice(0, 4000);
  if (!userText && !assistantText) throw badRequest('A live turn needs at least one transcript');
  if (body.turnId) {
    const claimed = await db.claimAction({
      key: `live-turn:${session.id}:${body.turnId}`,
      type: 'live_turn',
      now
    });
    if (!claimed) return { duplicate: true, sessionId: session.id, costUsdMicros: 0 };
  }
  const usage = body.usage || {};
  const observedOutput = body.observedOutput === true;
  const hasActivity = Boolean(userText || assistantText || observedOutput || Object.keys(usage).length);
  const locale = body.locale === 'fr' || body.locale === 'en' ? body.locale : detectLocale(userText, session.locale);
  const visitor = updateVisitorProfile(session.state?.visitor, { userText, assistantText, locale, now });
  const usdMicros = await cost.recordLive({
    requestId: `${requestId}:live`,
    model: config.liveModel,
    usage,
    now,
    reservationId: body.reservationId || null,
    ownerHash,
    sessionId: session.id
  });
  if (hasActivity) {
    await db.logEvent({
      level: 'info',
      event: 'live.activity',
      detail: {
        sessionId: session.id,
        reservationId: body.reservationId || null,
        observedOutput,
        hasUsage: Object.keys(usage).length > 0
      },
      now
    }).catch(() => {});
  }
  await appendTurn({
    db,
    session,
    userText,
    assistantText,
    locale,
    meta: { source: 'live', usage },
    usage: { prompt: Number(usage.textInput || 0) + Number(usage.audioInput || 0), output: Number(usage.audioOutput || 0) },
    visitor,
    now,
    ttlMs: config.limits.sessionTtlMs
  });
  return {
    sessionId: session.id,
    locale,
    duplicate: false,
    costUsdMicros: usdMicros,
    budget: await cost.budget(now)
  };
}
