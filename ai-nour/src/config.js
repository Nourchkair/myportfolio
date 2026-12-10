const DEFAULTS = {
  appEnv: 'development',
  textProvider: 'gemini',
  liveProvider: 'gemini',
  textModel: 'gemini-flash-lite-latest',
  liveModel: 'gemini-3.8-live',
  liveVoice: 'Sadachbia',
  dailyCapUsdMicros: 2_000_000,
  monthlyCapUsdMicros: 15_000_000,
  // gemini-flash-lite-latest may resolve to any current Flash-Lite generation.
  // Use the highest current published Flash-Lite paid rates as a conservative ceiling.
  textInputPerMillion: 0.30,
  textOutputPerMillion: 2.50,
  liveTextInputPerMillion: 0.75,
  liveAudioInputPerMillion: 3.00,
  liveAudioOutputPerMillion: 12.00,
  liveTextOutputPerMillion: 4.50,
  rateLimitWindowSeconds: 600,
  apiRateLimit: 300,
  globalApiRateLimit: 3000,
  chatRateLimit: 30,
  liveRateLimit: 12,
  globalChatRateLimit: 60,
  globalLiveRateLimit: 6,
  toolRateLimit: 60,
  globalToolRateLimit: 240,
  ownerRateLimit: 8,
  globalOwnerRateLimit: 60,
  sessionRateLimit: 20,
  sessionReadRateLimit: 120,
  globalSessionRateLimit: 120,
  globalSessionReadRateLimit: 600,
  maxConcurrentLiveSessions: 2,
  maxLiveSessionsPerOwner: 1,
  liveContextTriggerTokens: 32_000,
  liveContextTargetTokens: 16_000,
  liveInputTpmTierLimit: 150_000,
  liveInputTpmSoftLimit: 100_000,
  liveInputTpmHardLimit: 125_000,
  textReservationUsdMicros: 20_000,
  spendReservationHoldMs: 120_000,
  maxMessageChars: 2000,
  maxHistoryMessages: 16,
  summaryTriggerMessages: 20,
  sessionTtlMs: 7 * 86_400_000,
  adminEnabled: true
};

const GOOGLE_OAUTH_SCOPES = Object.freeze([
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.events.freebusy',
  'https://www.googleapis.com/auth/drive.file'
]);

function number(env, key, fallback) {
  const value = Number(env[key]);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

function bool(env, key, fallback) {
  const value = env[key];
  if (value === undefined || value === null || value === '') return fallback;
  return String(value).toLowerCase() === 'true';
}

export function loadConfig(env = {}) {
  const appEnv = env.APP_ENV || DEFAULTS.appEnv;
  const emailProvider = String(env.EMAIL_PROVIDER || 'resend').trim().toLowerCase();
  if (!['resend', 'mock'].includes(emailProvider)) {
    throw new Error(`Unsupported EMAIL_PROVIDER "${emailProvider}". Use "resend" or "mock"; Gmail is not supported.`);
  }
  if (emailProvider === 'mock' && appEnv === 'production') {
    throw new Error('EMAIL_PROVIDER=mock is not allowed in production.');
  }
  const productionCapabilities = String(env.PRODUCTION_RECEPTIONIST_CAPABILITIES || '').split(',').map((value) => value.trim()).filter((value) => value && /^[a-z_]{2,40}$/.test(value));
  const productionActivation = {
    enabled: appEnv === 'production' && bool(env, 'PRODUCTION_RECEPTIONIST_ACTIVATION_ENABLED', false),
    capabilities: [...new Set(productionCapabilities)]
  };
  const privacyDeletionRequested = bool(env, 'PRIVACY_DELETION_ENABLED', false);
  const config = {
    appEnv,
    version: 'phase4-0.4.0',
    prototypeAccessKey: env.PROTOTYPE_ACCESS_KEY || '',
    betaAccessRequired: bool(env, 'BETA_ACCESS_REQUIRED', false),
    publicAccess: bool(env, 'PUBLIC_ACCESS', false),
    publicContactEnabled: bool(env, 'PUBLIC_CONTACT_ENABLED', false),
    adminToken: env.ADMIN_TOKEN || '',
    adminEnabled: bool(env, 'ADMIN_ENABLED', DEFAULTS.adminEnabled),
    crmWritesEnabled: bool(env, 'ENABLE_CRM_WRITES', false),
    productionActivation,
    privacyDeletionEnabled: privacyDeletionRequested
      && (appEnv !== 'production' || (productionActivation.enabled && productionActivation.capabilities.includes('privacy_deletion'))),
    allowedOrigins: String(env.ALLOWED_ORIGINS || 'http://localhost:8768,http://127.0.0.1:8768,http://localhost:8771,http://127.0.0.1:8771,http://localhost:8789,http://127.0.0.1:8789').split(',').map((origin) => origin.trim()).filter(Boolean),
    textProvider: env.TEXT_PROVIDER || DEFAULTS.textProvider,
    liveProvider: env.LIVE_PROVIDER || DEFAULTS.liveProvider,
    textModel: env.TEXT_MODEL || env.GEMINI_TEXT_MODEL || DEFAULTS.textModel,
    liveModel: env.LIVE_MODEL || env.GEMINI_LIVE_MODEL || DEFAULTS.liveModel,
    liveVoice: env.LIVE_VOICE || DEFAULTS.liveVoice,
    voiceGateway: {
      enabled: bool(env, 'VOICE_GATEWAY_ENABLED', false),
      unlimitedLocalTesting: appEnv === 'development' && !bool(env, 'PUBLIC_ACCESS', false)
        && bool(env, 'VOICE_UNLIMITED_LOCAL_TESTING', false),
      automaticEndpointing: bool(env, 'VOICE_AUTOMATIC_ENDPOINTING', appEnv !== 'production'),
      bound: Boolean(env.VOICE_GATEWAY),
      pilotOwnerHash: /^[a-f0-9]{64}$/.test(env.VOICE_GATEWAY_PILOT_OWNER_HASH || '') ? env.VOICE_GATEWAY_PILOT_OWNER_HASH : null,
      pilotUntil: number(env, 'VOICE_GATEWAY_PILOT_UNTIL_MS', 0),
      pilotBudgetMicros: Math.min(500_000, Math.floor(number(env, 'VOICE_GATEWAY_PILOT_BUDGET_USD_MICROS', 0))),
      pilotComparison: bool(env, 'VOICE_GATEWAY_PILOT_COMPARISON', false),
      resetMinuteUtc: Math.min(1439, Math.floor(number(env, 'VOICE_RESET_MINUTE_UTC', 0)))
    },
    gemini: {
      apiKey: env.GEMINI_API_KEY || '',
      baseUrl: env.GEMINI_API_BASE_URL || 'https://generativelanguage.googleapis.com'
    },
    email: {
      provider: emailProvider,
      sendEnabled: bool(env, 'EMAIL_SEND_ENABLED', false)
        && (appEnv !== 'production' || (productionActivation.enabled && productionActivation.capabilities.includes('transactional_email'))),
      queueTestEnabled: bool(env, 'EMAIL_QUEUE_TEST_ENABLED', false),
      queueTestToken: env.EMAIL_QUEUE_TEST_TOKEN || '',
      resendApiKey: env.RESEND_API_KEY || '',
      resendFrom: env.RESEND_FROM || '',
      internalTo: env.EMAIL_INTERNAL_TO || env.ADMIN_EMAIL || '',
      recoverySecret: env.APPOINTMENT_RECOVERY_SECRET || '',
      webhookSecret: env.RESEND_WEBHOOK_SECRET || '',
      maxAttempts: number(env, 'EMAIL_MAX_ATTEMPTS', 5),
      retryBaseMs: number(env, 'EMAIL_RETRY_BASE_SECONDS', 60) * 1000
    },
    google: {
      oauthMode: env.GOOGLE_OAUTH_MODE || 'external-testing',
      clientId: env.GOOGLE_CLIENT_ID || '',
      clientSecret: env.GOOGLE_CLIENT_SECRET || '',
      refreshToken: env.GOOGLE_REFRESH_TOKEN || '',
      oauthRedirectUri: env.GOOGLE_OAUTH_REDIRECT_URI || '',
      oauthHandoffEnabled: bool(env, 'GOOGLE_OAUTH_HANDOFF_ENABLED', false),
      oauthScopes: GOOGLE_OAUTH_SCOPES,
      oauthOwnerEmail: env.GOOGLE_OAUTH_OWNER_EMAIL || env.ADMIN_EMAIL || '',
      oauthHandoffSecret: env.GOOGLE_OAUTH_HANDOFF_SECRET || '',
      oauthOperatorToken: env.GOOGLE_OAUTH_OPERATOR_TOKEN || '',
      spreadsheetId: env.GOOGLE_CRM_SPREADSHEET_ID || '',
      calendarId: env.GOOGLE_CALENDAR_ID || '',
      multiCalendarAvailabilityEnabled: bool(env, 'GOOGLE_MULTI_CALENDAR_AVAILABILITY_ENABLED', false),
      calendarAvailabilityIds: bool(env, 'GOOGLE_MULTI_CALENDAR_AVAILABILITY_ENABLED', false)
        ? [...new Set(String(env.GOOGLE_CALENDAR_AVAILABILITY_IDS || env.GOOGLE_CALENDAR_ID || '').split(',').map((id) => id.trim()).filter(Boolean))]
        : [env.GOOGLE_CALENDAR_ID || ''].filter(Boolean),
      calendarScopes: ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.events.freebusy'],
      knowledgeFolderId: env.GOOGLE_KNOWLEDGE_FOLDER_ID || '',
      backupFolderId: env.GOOGLE_BACKUP_FOLDER_ID || '',
      backupKey: env.BACKUP_ENCRYPTION_KEY || '',
      allowSyntheticWrites: bool(env, 'ALLOW_SYNTHETIC_WRITES', false),
      allowProductionSyntheticWrites: bool(env, 'ALLOW_PRODUCTION_SYNTHETIC_WRITES', false),
      calendarInvitesEnabled: bool(env, 'CALENDAR_INVITES_ENABLED', false),
      crmSheetsSyncEnabled: bool(env, 'CRM_SHEETS_SYNC_ENABLED', true)
    },
    caps: {
      dailyUsdMicros: number(env, 'DAILY_SPEND_CAP_USD_MICROS', DEFAULTS.dailyCapUsdMicros),
      monthlyUsdMicros: number(env, 'MONTHLY_SPEND_CAP_USD_MICROS', DEFAULTS.monthlyCapUsdMicros)
    },
    rates: {
      textInputPerMillion: number(env, 'TEXT_INPUT_USD_PER_MILLION', DEFAULTS.textInputPerMillion),
      textOutputPerMillion: number(env, 'TEXT_OUTPUT_USD_PER_MILLION', DEFAULTS.textOutputPerMillion),
      liveTextInputPerMillion: number(env, 'LIVE_TEXT_INPUT_USD_PER_MILLION', DEFAULTS.liveTextInputPerMillion),
      liveAudioInputPerMillion: number(env, 'LIVE_AUDIO_INPUT_USD_PER_MILLION', DEFAULTS.liveAudioInputPerMillion),
      liveAudioOutputPerMillion: number(env, 'LIVE_AUDIO_OUTPUT_USD_PER_MILLION', DEFAULTS.liveAudioOutputPerMillion),
      liveTextOutputPerMillion: number(env, 'LIVE_TEXT_OUTPUT_USD_PER_MILLION', DEFAULTS.liveTextOutputPerMillion)
    },
    limits: {
      rateLimitWindowMs: number(env, 'RATE_LIMIT_WINDOW_SECONDS', DEFAULTS.rateLimitWindowSeconds) * 1000,
      apiRateLimit: number(env, 'API_RATE_LIMIT', DEFAULTS.apiRateLimit),
      globalApiRateLimit: number(env, 'GLOBAL_API_RATE_LIMIT', DEFAULTS.globalApiRateLimit),
      chatRateLimit: number(env, 'CHAT_RATE_LIMIT', DEFAULTS.chatRateLimit),
      liveRateLimit: number(env, 'LIVE_RATE_LIMIT', DEFAULTS.liveRateLimit),
      globalChatRateLimit: number(env, 'GLOBAL_CHAT_RATE_LIMIT', DEFAULTS.globalChatRateLimit),
      globalLiveRateLimit: number(env, 'GLOBAL_LIVE_RATE_LIMIT', DEFAULTS.globalLiveRateLimit),
      toolRateLimit: number(env, 'TOOL_RATE_LIMIT', DEFAULTS.toolRateLimit),
      globalToolRateLimit: number(env, 'GLOBAL_TOOL_RATE_LIMIT', DEFAULTS.globalToolRateLimit),
      ownerRateLimit: number(env, 'OWNER_RATE_LIMIT', DEFAULTS.ownerRateLimit),
      globalOwnerRateLimit: number(env, 'GLOBAL_OWNER_RATE_LIMIT', DEFAULTS.globalOwnerRateLimit),
      sessionRateLimit: number(env, 'SESSION_RATE_LIMIT', DEFAULTS.sessionRateLimit),
      sessionReadRateLimit: number(env, 'SESSION_READ_RATE_LIMIT', DEFAULTS.sessionReadRateLimit),
      globalSessionRateLimit: number(env, 'GLOBAL_SESSION_RATE_LIMIT', DEFAULTS.globalSessionRateLimit),
      globalSessionReadRateLimit: number(env, 'GLOBAL_SESSION_READ_RATE_LIMIT', DEFAULTS.globalSessionReadRateLimit),
      maxConcurrentLiveSessions: number(env, 'MAX_CONCURRENT_LIVE_SESSIONS', DEFAULTS.maxConcurrentLiveSessions),
      maxLiveSessionsPerOwner: number(env, 'MAX_LIVE_SESSIONS_PER_OWNER', DEFAULTS.maxLiveSessionsPerOwner),
      textReservationUsdMicros: number(env, 'TEXT_RESERVATION_USD_MICROS', DEFAULTS.textReservationUsdMicros),
      spendReservationHoldMs: number(env, 'SPEND_RESERVATION_HOLD_SECONDS', DEFAULTS.spendReservationHoldMs / 1000) * 1000,
      maxMessageChars: number(env, 'MAX_MESSAGE_CHARS', DEFAULTS.maxMessageChars),
      maxHistoryMessages: number(env, 'MAX_HISTORY_MESSAGES', DEFAULTS.maxHistoryMessages),
      summaryTriggerMessages: number(env, 'SUMMARY_TRIGGER_MESSAGES', DEFAULTS.summaryTriggerMessages),
      liveTokenReservationUsdMicros: number(env, 'LIVE_TOKEN_RESERVATION_USD_MICROS', 80_000),
      liveTokenReservationPerMinuteUsdMicros: number(env, 'LIVE_TOKEN_RESERVATION_PER_MINUTE_USD_MICROS', 30_000),
      liveSessionSeconds: number(env, 'LIVE_SESSION_SECONDS', number(env, 'LIVE_TOKEN_TTL_SECONDS', 600)),
      maxLiveSessionSeconds: number(env, 'MAX_LIVE_SESSION_SECONDS', 600),
      liveTokenNewSessionTtlSeconds: number(env, 'LIVE_TOKEN_NEW_SESSION_TTL_SECONDS', 60),
      liveTokenHoldMs: number(env, 'LIVE_TOKEN_HOLD_SECONDS', 900) * 1000,
      liveContextTriggerTokens: number(env, 'LIVE_CONTEXT_TRIGGER_TOKENS', DEFAULTS.liveContextTriggerTokens),
      liveContextTargetTokens: number(env, 'LIVE_CONTEXT_TARGET_TOKENS', DEFAULTS.liveContextTargetTokens),
      liveInputTpmTierLimit: number(env, 'LIVE_INPUT_TPM_TIER_LIMIT', DEFAULTS.liveInputTpmTierLimit),
      liveInputTpmSoftLimit: number(env, 'LIVE_INPUT_TPM_SOFT_LIMIT', DEFAULTS.liveInputTpmSoftLimit),
      liveInputTpmHardLimit: number(env, 'LIVE_INPUT_TPM_HARD_LIMIT', DEFAULTS.liveInputTpmHardLimit),
      maxLiveTokensPerDay: number(env, 'MAX_LIVE_TOKENS_PER_DAY', 12),
      sessionTtlMs: number(env, 'SESSION_TTL_HOURS', 168) * 3_600_000
    }
  };

  const missing = [];
  // Local development may run without the private-beta key; the API still
  // rejects non-loopback requests unless a key or public access is configured.
  if (!config.prototypeAccessKey && !config.betaAccessRequired && !config.publicAccess && appEnv !== 'development') {
    missing.push('PROTOTYPE_ACCESS_KEY');
  }
  if (config.adminEnabled && !config.adminToken) missing.push('ADMIN_TOKEN');
  if (config.textProvider === 'gemini' && !config.gemini.apiKey) missing.push('GEMINI_API_KEY');
  if (config.liveProvider === 'gemini' && !config.gemini.apiKey) missing.push('GEMINI_API_KEY');
  if (missing.length) {
    throw new Error(`Missing required Phase 1 configuration: ${[...new Set(missing)].join(', ')}`);
  }

  if (!config.google.clientId) config.google.configured = false;
  else config.google.configured = Boolean(config.google.clientSecret && config.google.refreshToken);

  return Object.freeze(config);
}
