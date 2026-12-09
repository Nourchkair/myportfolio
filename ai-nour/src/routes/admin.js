import { json, readJson } from '../http/json.js';
import { requireAdmin, sha256Hex, timingSafeEqual } from '../auth/secure.js';
import { BOOLEAN_FLAGS, readFlags, setBooleanFlag, setPersona } from '../controls/flags.js';
import { getCorpusMeta, listChunks, search } from '../knowledge/retrieval.js';
import { badRequest, forbidden } from '../http/errors.js';
import { DAY, readNotificationPreferences, readPolicy, validateNotificationPreferences, validatePolicy } from '../services/receptionist-policy.js';
import { productionCapabilityEnabled } from '../controls/receptionist-capabilities.js';
import { googleSyntheticWritesAllowed } from '../controls/google-synthetic.js';

const notificationTemplates = [
  { id: 'inquiry_acknowledgement', status: 'approved', audience: 'visitor', editable: false },
  { id: 'appointment_confirmation', status: 'approved', audience: 'visitor', editable: false },
  { id: 'appointment_rescheduled', status: 'approved', audience: 'visitor', editable: false },
  { id: 'appointment_cancelled', status: 'approved', audience: 'visitor', editable: false },
  { id: 'appointment_reminder_24h', status: 'approved', audience: 'visitor', editable: false },
  { id: 'appointment_reminder_1h', status: 'approved', audience: 'visitor', editable: false },
  { id: 'appointment_recovery_verification', status: 'approved', audience: 'visitor', editable: false },
  { id: 'operator_activity_notice', status: 'approved', audience: 'operator', editable: false },
  { id: 'daily_activity_summary', status: 'approved', audience: 'operator', editable: false }
];

export function receptionistIntegrationHealth({ config, flags, googleStatus, d1Operational }) {
  const g = googleStatus || {};
  const configured = Boolean(config.google.clientId && config.google.clientSecret && config.google.refreshToken);
  const snapshotAge = Number(g.ageMs);
  const snapshotFresh = g.checked === true && Number.isFinite(snapshotAge) && snapshotAge >= 0 && snapshotAge <= 60_000;
  const oauthObserved = snapshotFresh && Boolean(g.token);
  const tokenError = oauthObserved ? g.token?.error : null;
  const authorizationExpired = tokenError === 'GOOGLE_AUTH_REQUIRED';
  const calendarConfigured = Boolean(config.google.calendarId);
  const authorized = oauthObserved && Boolean(g.token?.ok);
  const calendarAuthorized = oauthObserved && Boolean(g.calendarAuthorization?.ok);
  const resendConfigured = Boolean(config.email.provider === 'resend' && config.email.resendApiKey && config.email.resendFrom);
  const emailFeatureEnabled = flags.receptionist_transactional_emails_enabled || flags.receptionist_owner_notifications_enabled || flags.receptionist_reminders_enabled || flags.receptionist_activity_summaries_enabled || flags.receptionist_appointment_recovery_enabled;
  const calendarState = !flags.receptionist_availability_enabled ? 'disabled'
    : !calendarConfigured ? 'unavailable'
      : authorizationExpired ? 'authorization_expired'
        : !oauthObserved ? 'unverified'
          : !authorized ? (configured ? 'unavailable' : 'unverified')
          : !calendarAuthorized ? 'missing_permission'
            : g.calendar?.ok ? 'operational' : 'unavailable';
  const oauthState = !configured ? (config.google.clientId ? 'unavailable' : 'disabled')
    : authorizationExpired ? 'authorization_expired'
      : !oauthObserved ? 'unverified'
        : !authorized ? 'unavailable'
        : g.calendarAuthorization?.ok ? 'operational' : 'missing_permission';
  return {
    googleOAuth: {
      state: oauthState, configured, authorized: authorized ? 'authorized' : authorizationExpired ? 'authorization_expired' : 'unverified',
      oauthMode: config.google.oauthMode, grantedScopes: oauthObserved ? g.token?.scopes || [] : [],
      requiredCalendarScopes: g.calendarAuthorization?.requiredScopes || config.google.calendarScopes,
      missingCalendarScopes: oauthObserved ? g.calendarAuthorization?.missingScopes || [] : [],
      refreshTokenHealth: authorized ? 'refresh check succeeded; long-term token durability unverified' : authorizationExpired ? 'authorization expired or revoked' : 'unverified',
      lastCheckedAt: oauthObserved ? Number(g.checkedAt) || null : null,
      snapshotAgeMs: oauthObserved ? Number(g.ageMs) || 0 : null,
      nextAction: authorizationExpired
        ? 'Owner reauthorization is required before relying on Google-backed workflows.'
        : 'External/Testing refresh tokens may expire after seven days; use the approved owner reauthorization procedure when Google access is unavailable.'
    },
    calendar: { state: calendarState, configured: calendarConfigured, availabilityCheck: oauthObserved ? g.calendar?.availabilityCheck || 'not run' : 'not run', eventDetailsExposed: false },
    googleMeet: { state: !config.google.calendarId ? 'unavailable' : !flags.receptionist_booking_enabled ? 'disabled' : 'unverified', reason: 'No Calendar write or Meet creation health test was run' },
    resend: {
      state: !emailFeatureEnabled ? 'disabled' : !resendConfigured ? 'unavailable' : config.email.sendEnabled ? 'unverified' : 'disabled',
      configured: resendConfigured, operational: 'unverified', deliveryEnabled: Boolean(config.email.sendEnabled), recipientConfigured: Boolean(config.email.internalTo),
      reason: config.email.sendEnabled ? 'Provider delivery has not been probed' : 'Delivery is disabled by server configuration'
    },
    appointmentRecovery: {
      enabled: Boolean(flags.receptionist_appointment_recovery_enabled),
      state: !flags.receptionist_appointment_recovery_enabled ? 'disabled' : !config.email.recoverySecret || config.email.recoverySecret.length < 32 ? 'unavailable' : 'configured_not_delivery_verified',
      secretConfigured: Boolean(config.email.recoverySecret && config.email.recoverySecret.length >= 32),
      productionEligible: false
    },
    d1: { state: d1Operational ? 'operational' : 'unavailable', configured: true, operational: Boolean(d1Operational) },
    googleSheets: {
      state: !config.google.spreadsheetId ? 'disabled' : !config.google.crmSheetsSyncEnabled ? 'disabled'
        : !oauthObserved ? 'unverified' : g.sheets?.ok ? 'operational' : 'unavailable',
      configured: Boolean(config.google.spreadsheetId), syncEnabled: Boolean(config.google.crmSheetsSyncEnabled), verified: oauthObserved && Boolean(g.sheets?.ok)
    }
  };
}

export function registerAdminRoutes(router, services) {
  const { db, config, cost, google, email, crm, crmSheets, recovery, privacy } = services;
  const requireEmailQueueTestToken = (request) => {
    const expected = config.email.queueTestToken ? `Bearer ${config.email.queueTestToken}` : '';
    if (!config.email.queueTestEnabled || !expected || !timingSafeEqual(request.headers.get('authorization') || '', expected)) {
      throw forbidden('The controlled Worker queue test is unavailable');
    }
  };
  const reconciliationEnabled = async () => config.crmWritesEnabled && productionCapabilityEnabled(config, 'reconciliation')
    && productionCapabilityEnabled(config, 'calendar_writes') && (await readFlags(db)).google_writes_enabled;

  router.get('/api/admin/receptionist', async ({ request }) => {
    requireAdmin(request, config);
    return json({ policy: await readPolicy(db), provider: 'resend', recipientConfigured: Boolean(config.email.internalTo), reconciliationEnabled: await reconciliationEnabled() });
  });

  router.get('/api/admin/receptionist/overview', async ({ request }) => {
    requireAdmin(request, config);
    const now = Date.now();
    const [counts, queues, recoveryCounts] = await Promise.all([
      db.receptionistOverview(now),
      db.receptionistOperationalHealth(now),
      recovery?.statistics ? recovery.statistics(now).catch(() => ({})) : {}
    ]);
    const attention = [];
    const addAttention = (code, count, action) => {
      if (count > 0) attention.push({ code, count, action });
    };
    addAttention('CALENDAR_OPERATION_APPLYING', queues.calendar.applying, 'Review pending Calendar operations before retrying.');
    addAttention('CALENDAR_OPERATION_UNCERTAIN', queues.calendar.uncertain, 'Verify Calendar state, then use the controlled reconciliation workflow.');
    addAttention('EMAIL_DELIVERY_UNCERTAIN', queues.email.uncertain, 'Review delivery status before retrying to avoid duplicate messages.');
    addAttention('EMAIL_DELIVERY_FAILED', queues.email.failed + queues.email.bounced + queues.email.complained, 'Review the delivery queue and consent before any manual retry.');
    addAttention('SPEND_RESERVATION_EXPIRED', queues.spendReservations.expired_held + queues.voiceReservations.expired_held, 'Reconcile expired reservations before treating their budget as available.');
    addAttention('RECOVERY_CHALLENGE_LOCKED', Number(recoveryCounts.locked_24h || 0), 'Review aggregate recovery abuse signals; do not disclose appointment matches.');
    return json({
      source: 'D1 aggregate records',
      generatedAt: now,
      counts,
      operations: { ...queues, appointmentRecovery: recoveryCounts },
      attention
    });
  });

  router.get('/api/admin/receptionist/health', async ({ request }) => {
    requireAdmin(request, config);
    const flags = await readFlags(db);
    let googleStatus = null;
    let d1Operational = false;
    try { googleStatus = await google?.statusSnapshot?.(); } catch {}
    try { await db.getControls(); d1Operational = true; } catch {}
    return json({ generatedAt: Date.now(), integrations: receptionistIntegrationHealth({ config, flags, googleStatus, d1Operational }) });
  });

  router.get('/api/admin/receptionist/notifications', async ({ request }) => {
    requireAdmin(request, config);
    const previewContact = (language) => ({ full_name: language === 'fr' ? 'Visiteur synthétique' : 'Synthetic Visitor', locale: language });
    const previewBooking = { id: '4f6d9a31-b4d8-4ca5-bb04-1e6cb6c51040', revision: 1, startUtc: Date.UTC(2026, 11, 21, 15), endUtc: Date.UTC(2026, 11, 21, 15, 20), timezone: 'America/Toronto', meetLink: 'https://meet.google.com/demo-nupa-room' };
    const templatePreviews = {};
    for (const language of email?.templates ? ['en', 'fr'] : []) {
      const prefix = `${language}:`;
      const templates = email.templates;
      const items = {
        inquiry_acknowledgement: templates.inquiryAcknowledgement({ contact: previewContact(language), inquiry: { summary: language === 'fr' ? 'Aperçu de demande synthétique.' : 'Synthetic inquiry preview.' } }),
        appointment_confirmation: templates.appointmentConfirmation({ contact: previewContact(language), booking: previewBooking }),
        appointment_rescheduled: templates.appointmentRescheduled({ contact: previewContact(language), booking: { ...previewBooking, revision: 2 } }),
        appointment_cancelled: templates.appointmentCancelled({ contact: previewContact(language), booking: { ...previewBooking, revision: 2 } }),
        appointment_reminder_24h: templates.appointmentReminder({ contact: previewContact(language), booking: previewBooking, leadHours: 24 }),
        appointment_reminder_1h: templates.appointmentReminder({ contact: previewContact(language), booking: previewBooking, leadHours: 1 }),
        appointment_recovery_verification: templates.appointmentRecoveryVerification({ code: '123456', locale: language })
      };
      for (const [id, item] of Object.entries(items)) templatePreviews[`${prefix}${id}`] = { subject: item.subject, text: item.text };
    }
    if (email?.templates) templatePreviews['en:daily_activity_summary'] = {
      subject: 'Nupa — daily activity totals',
      text: 'Period: [reporting window]\nVisitor sessions: [count]\nText interactions: [count]\nVoice sessions: [count]\nProfessional inquiries: [count]\nConfirmed appointments: [count]\nRescheduled appointments: [count]\nCancelled appointments: [count]\nPending operations at period end: [count]\nFailed notification deliveries: [count]\nAI usage: [recorded input/output tokens]\nEstimated internal AI cost: [USD estimate]'
    };
    if (email?.templates) templatePreviews['en:operator_activity_notice'] = {
      subject: 'Nupa — appointment activity',
      text: 'A receptionist action was confirmed. Record reference: [synthetic appointment/inquiry reference]. Open the private admin dashboard to review the record. Visitor contact details and message content are omitted.'
    };
    return json({
      preferences: await readNotificationPreferences(db), flags: await readFlags(db),
      delivery: { provider: config.email.provider, enabled: Boolean(config.email.sendEnabled), internalRecipientConfigured: Boolean(config.email.internalTo), senderConfigured: Boolean(config.email.resendApiKey && config.email.resendFrom) },
      templates: notificationTemplates,
      templatePreviews
    });
  });

  router.get('/api/admin/receptionist/recovery', async ({ request }) => {
    requireAdmin(request, config);
    return json({ generatedAt: Date.now(), statistics: recovery?.statistics ? await recovery.statistics() : {}, configured: Boolean(config.email.recoverySecret && config.email.recoverySecret.length >= 32), enabled: Boolean((await readFlags(db)).receptionist_appointment_recovery_enabled) });
  });

  router.patch('/api/admin/receptionist/notifications', async ({ request }) => {
    requireAdmin(request, config);
    const preferences = validateNotificationPreferences({ ...(await readNotificationPreferences(db)), ...await readJson(request) });
    const now = Date.now();
    await db.setControl('receptionist_notifications', JSON.stringify(preferences), now);
    await db.audit({ actor: 'admin-token', action: 'receptionist.notifications.update', detail: { keys: Object.keys(preferences), reminderLeadHours: preferences.reminderLeadHours, activitySummaryFrequency: preferences.activitySummaryFrequency, activitySummaryDay: preferences.activitySummaryDay, activitySummaryTime: preferences.activitySummaryTime, activitySummaryTimezone: preferences.activitySummaryTimezone }, now });
    return json({ preferences, templates: notificationTemplates, deliveryEnabled: Boolean(config.email.sendEnabled) });
  });

  router.get('/api/admin/receptionist/privacy', async ({ request }) => {
    requireAdmin(request, config);
    const policy = await readPolicy(db);
    const retentionPolicy = privacy ? await privacy.retentionPolicy() : null;
    const retentionCleanup = privacy ? await privacy.retentionStatus() : null;
    const automaticRetentionEnabled = Boolean(config.privacyDeletionEnabled && retentionPolicy?.approved);
    return json({
      inventory: await db.receptionistPrivacyInventory(),
      retention: { days: policy.retentionDays, state: policy.retentionDays === null ? 'unset' : 'proposed_not_enforced', enforced: false },
      retentionPolicy,
      retentionCleanup,
      deletion: {
        available: automaticRetentionEnabled,
        mode: automaticRetentionEnabled ? 'automatic_age_based_and_explicit_admin_task' : 'disabled',
        scope: 'nupa_database_only',
        automaticRetentionEnabled,
        automaticDeleteRequiresPerRecordApproval: false,
        ownerApprovalRequired: true,
        ownerApprovalAppliesToExplicitRequests: true,
        environmentEnabled: Boolean(config.privacyDeletionEnabled)
      }
    });
  });

  router.post('/api/admin/receptionist/privacy/retention-preview', async ({ request }) => {
    requireAdmin(request, config);
    const body = await readJson(request);
    if (!body || Object.keys(body).some((key) => key !== 'retentionDays') || !Number.isInteger(body.retentionDays) || body.retentionDays < 1 || body.retentionDays > 3650) throw badRequest('Provide a proposed retention period from 1 to 3650 days');
    const now = Date.now();
    const records = await db.receptionistRetentionPreview(now - body.retentionDays * DAY);
    await db.audit({ actor: 'admin-token', action: 'receptionist.retention.preview', detail: { proposedDays: body.retentionDays, deletionPerformed: false, recordCounts: records }, now });
    return json({ proposedDays: body.retentionDays, recordsOlderThanCutoff: records, deletionPerformed: false, ownerApprovalRequired: true, retentionPolicyChanged: false });
  });

  router.patch('/api/admin/receptionist/privacy/retention-policy', async ({ request }) => {
    requireAdmin(request, config);
    const policy = await privacy.proposeRetention(await readJson(request));
    await db.audit({ actor: 'admin-token', action: 'privacy.retention.propose', detail: { schedule: policy.schedule, enforcementEnabled: false }, now: Date.now() });
    return json({ retentionPolicy: policy, enforcementEnabled: false });
  });

  router.post('/api/admin/receptionist/privacy/retention-policy/approve', async ({ request }) => {
    requireAdmin(request, config);
    const body = await readJson(request);
    if (!body || Object.keys(body).some((key) => key !== 'confirmation')) throw badRequest('Invalid retention approval fields');
    return json({ retentionPolicy: await privacy.approveRetention(body), enforcementEnabled: Boolean(config.privacyDeletionEnabled) });
  });

  router.get('/api/admin/receptionist/privacy/deletions', async ({ request }) => {
    requireAdmin(request, config);
    const retentionPolicy = await privacy.retentionPolicy();
    return json({
      deletionEnabled: Boolean(config.privacyDeletionEnabled && retentionPolicy.approved),
      environmentEnabled: Boolean(config.privacyDeletionEnabled),
      retentionPolicyApproved: Boolean(retentionPolicy.approved),
      cases: await privacy.listCases(100)
    });
  });

  router.post('/api/admin/receptionist/privacy/deletions/:id/approve', async ({ request, params }) => {
    requireAdmin(request, config);
    const body = await readJson(request);
    if (!body || Object.keys(body).some((key) => key !== 'confirmation')) throw badRequest('Invalid deletion approval fields');
    return json(await privacy.approveDeletion({ id: params.id, confirmation: body.confirmation }));
  });

  router.post('/api/admin/receptionist/privacy/deletions/:id/reject', async ({ request, params }) => {
    requireAdmin(request, config);
    const body = await readJson(request);
    if (!body || Object.keys(body).some((key) => !['reasonCode'].includes(key))) throw badRequest('Invalid deletion review fields');
    return json(await privacy.rejectDeletion({ id: params.id, reasonCode: body.reasonCode || 'OWNER_REVIEW_DECLINED' }));
  });

  router.post('/api/admin/receptionist/privacy/deletions/:id/process', async ({ request, params }) => {
    requireAdmin(request, config);
    const body = await readJson(request);
    if (!body || Object.keys(body).length) throw badRequest('Processing does not accept options');
    return json(await privacy.processCase(params.id));
  });

  router.post('/api/admin/receptionist/privacy/deletions/:id/tasks/:taskId/outcome', async ({ request, params }) => {
    requireAdmin(request, config);
    const body = await readJson(request);
    if (!body || Object.keys(body).some((key) => !['outcome', 'confirmation'].includes(key))) throw badRequest('Invalid external verification fields');
    return json(await privacy.recordManualOutcome({ caseId: params.id, taskId: params.taskId, outcome: body.outcome, confirmation: body.confirmation }));
  });

  router.get('/api/admin/receptionist/operations', async ({ request }) => {
    requireAdmin(request, config);
    return json({ operations: await crm.uncertainOperations(), reconciliationEnabled: await reconciliationEnabled() });
  });

  router.post('/api/admin/receptionist/operations/:id/reconcile', async ({ request, params }) => {
    requireAdmin(request, config);
    const result = await crm.reconcileOperation({ operationId: params.id });
    await db.audit({ actor: 'admin-token', action: 'receptionist.operation.reconcile', detail: { operationId: result.operation.operationId, state: result.operation.status, outcome: result.result.status }, now: Date.now() });
    return json(result);
  });

  router.patch('/api/admin/receptionist', async ({ request }) => {
    requireAdmin(request, config);
    const policy = validatePolicy(await readJson(request));
    const now = Date.now();
    await db.setControl('receptionist_policy', JSON.stringify(policy), now);
    await db.audit({ actor: 'admin-token', action: 'receptionist.policy.update', detail: { bookingSuspended: policy.bookingSuspended, unavailableDateCount: policy.unavailableDates.length, vacationPeriodCount: policy.vacationPeriods.length, scheduleExceptionCount: policy.scheduleExceptions.length }, now });
    return json({ policy, provider: 'resend', recipientConfigured: Boolean(config.email.internalTo), reconciliationEnabled: await reconciliationEnabled() });
  });

  router.get('/api/admin/status', async ({ request }) => {
    requireAdmin(request, config);
    const [flags, budget, sessions, events, activeSessionCount] = await Promise.all([
      readFlags(db),
      cost.budget(),
      db.listSessions(10),
      db.listOpsEvents(10),
      db.countActiveSessions(Date.now())
    ]);
    return json({
      ok: true,
      version: config.version,
      environment: config.appEnv,
      models: { text: config.textModel, live: config.liveModel, voice: config.liveVoice },
      providers: { text: config.textProvider, live: config.liveProvider },
      flags,
      budget,
      corpus: getCorpusMeta(),
      counts: { sessions: sessions.length, activeSessions: activeSessionCount, recentEvents: events.length },
      google: {
        configured: Boolean(config.google.configured),
        spreadsheet: Boolean(config.google.spreadsheetId),
        calendar: Boolean(config.google.calendarId),
        knowledgeFolder: Boolean(config.google.knowledgeFolderId),
        backupFolder: Boolean(config.google.backupFolderId),
        allowSyntheticWrites: config.google.allowSyntheticWrites,
        oauthMode: config.google.oauthMode,
        durability: 'Google integrations are optional. If authorization expires, CRM/Calendar/Drive endpoints fail closed; Gmail is not integrated. Nupa chat, voice, portfolio, consent and spending controls do not depend on Google authorization.'
      },
      security: {
        betaAccessRequired: config.betaAccessRequired,
        publicAccess: config.publicAccess,
        adminEnabled: config.adminEnabled
      },
      productionActivation: {
        environment: config.appEnv,
        enabled: Boolean(config.productionActivation?.enabled),
        approvedCapabilities: config.productionActivation?.capabilities || [],
        crmWritesConfigured: Boolean(config.crmWritesEnabled),
        emailDeliveryConfigured: Boolean(config.email.sendEnabled),
        privacyDeletionConfigured: Boolean(config.privacyDeletionEnabled),
        note: 'Database feature flags cannot enable a capability absent its separately configured environment approval.'
      },
      email: {
        provider: config.email.provider,
        sendEnabled: config.email.sendEnabled,
        from: config.email.resendFrom,
        webhookConfigured: Boolean(config.email.webhookSecret),
        internalNotifications: Boolean(config.email.internalTo)
      },
      limits: {
        dailyCapUsdMicros: budget.dailyCapUsdMicros,
        monthlyCapUsdMicros: budget.monthlyCapUsdMicros,
        liveSessionSeconds: Number(await db.getControl('live_session_seconds')) || config.limits.liveSessionSeconds,
        maxLiveSessionSeconds: config.limits.maxLiveSessionSeconds,
        maxConcurrentLiveSessions: config.limits.maxConcurrentLiveSessions,
        maxLiveSessionsPerOwner: config.limits.maxLiveSessionsPerOwner,
        chatRateLimit: config.limits.chatRateLimit,
        globalChatRateLimit: config.limits.globalChatRateLimit,
        liveRateLimit: config.limits.liveRateLimit,
        globalLiveRateLimit: config.limits.globalLiveRateLimit,
        maxLiveTokensPerDay: config.limits.maxLiveTokensPerDay
      },
      costs: {
        internalEstimateOnly: true,
        providerBillingApiConnected: false,
        rates: config.rates,
        note: 'Budget figures are internal token-based estimates, not confirmed Google invoices.'
      }
    });
  });

  router.get('/api/admin/flags', async ({ request }) => {
    requireAdmin(request, config);
    return json({ flags: await readFlags(db), allowed: BOOLEAN_FLAGS });
  });

  router.patch('/api/admin/flags', async ({ request }) => {
    requireAdmin(request, config);
    const body = await readJson(request);
    const entries = body?.flags && typeof body.flags === 'object' ? Object.entries(body.flags) : [[body.key, body.value]];
    if (!entries.length || entries.some(([key]) => !BOOLEAN_FLAGS.includes(key))) {
      throw badRequest('Provide a known flag key and boolean value');
    }
    const now = Date.now();
    for (const [key, value] of entries) await setBooleanFlag(db, key, value, now);
    await db.audit({ actor: 'admin-token', action: 'flags.update', detail: Object.fromEntries(entries), now });
    return json({ flags: await readFlags(db) });
  });

  router.get('/api/admin/limits', async ({ request }) => {
    requireAdmin(request, config);
    const budget = await cost.budget();
    return json({
      dailyCapUsdMicros: budget.dailyCapUsdMicros,
      monthlyCapUsdMicros: budget.monthlyCapUsdMicros,
      maxDailyCapUsdMicros: config.caps.dailyUsdMicros,
      maxMonthlyCapUsdMicros: config.caps.monthlyUsdMicros,
      liveSessionSeconds: Number(await db.getControl('live_session_seconds')) || config.limits.liveSessionSeconds,
      maxLiveSessionSeconds: config.limits.maxLiveSessionSeconds,
      maxConcurrentLiveSessions: config.limits.maxConcurrentLiveSessions,
      maxLiveSessionsPerOwner: config.limits.maxLiveSessionsPerOwner,
      chatRateLimit: config.limits.chatRateLimit,
      globalChatRateLimit: config.limits.globalChatRateLimit,
      liveRateLimit: config.limits.liveRateLimit,
      globalLiveRateLimit: config.limits.globalLiveRateLimit
    });
  });

  router.patch('/api/admin/limits', async ({ request }) => {
    requireAdmin(request, config);
    const body = await readJson(request);
    const now = Date.now();
    const updates = {};
    if (body.dailyCapUsdMicros !== undefined) {
      const value = Number(body.dailyCapUsdMicros);
      if (!Number.isFinite(value) || value < 100_000 || value > config.caps.dailyUsdMicros) throw badRequest('Daily cap must be between $0.10 and the approved daily maximum');
      updates.daily_spend_cap_usd_micros = Math.round(value);
    }
    if (body.monthlyCapUsdMicros !== undefined) {
      const value = Number(body.monthlyCapUsdMicros);
      if (!Number.isFinite(value) || value < 100_000 || value > config.caps.monthlyUsdMicros) throw badRequest('Monthly cap must be between $0.10 and the approved monthly maximum');
      updates.monthly_spend_cap_usd_micros = Math.round(value);
    }
    if (body.liveSessionSeconds !== undefined) {
      const value = Number(body.liveSessionSeconds);
      if (!Number.isFinite(value) || value < 60 || value > config.limits.maxLiveSessionSeconds) throw badRequest('Live session duration must be between 60 and the configured maximum');
      updates.live_session_seconds = Math.round(value);
    }
    if (!Object.keys(updates).length) throw badRequest('Provide a spending cap or Live session duration');
    for (const [key, value] of Object.entries(updates)) await db.setControl(key, String(value), now);
    await db.audit({ actor: 'admin-token', action: 'limits.update', detail: updates, now });
    const budget = await cost.budget();
    return json({
      dailyCapUsdMicros: budget.dailyCapUsdMicros,
      monthlyCapUsdMicros: budget.monthlyCapUsdMicros,
      liveSessionSeconds: Number(await db.getControl('live_session_seconds')) || config.limits.liveSessionSeconds,
      maxLiveSessionSeconds: config.limits.maxLiveSessionSeconds,
      maxConcurrentLiveSessions: config.limits.maxConcurrentLiveSessions,
      maxLiveSessionsPerOwner: config.limits.maxLiveSessionsPerOwner,
      chatRateLimit: config.limits.chatRateLimit,
      globalChatRateLimit: config.limits.globalChatRateLimit,
      liveRateLimit: config.limits.liveRateLimit,
      globalLiveRateLimit: config.limits.globalLiveRateLimit
    });
  });

  router.get('/api/admin/persona', async ({ request }) => {
    requireAdmin(request, config);
    const flags = await readFlags(db);
    return json({ persona: flags.persona });
  });

  router.patch('/api/admin/persona', async ({ request }) => {
    requireAdmin(request, config);
    const body = await readJson(request);
    await setPersona(db, body.persona, Date.now());
    await db.audit({ actor: 'admin-token', action: 'persona.update', detail: { length: String(body.persona || '').length }, now: Date.now() });
    return json({ persona: (await readFlags(db)).persona });
  });

  router.get('/api/admin/cost', async ({ request }) => {
    requireAdmin(request, config);
    return json({ budget: await cost.budget(), events: await cost.list(50) });
  });

  router.get('/api/admin/sessions', async ({ request }) => {
    requireAdmin(request, config);
    return json({ sessions: await db.listSessions(50) });
  });

  router.get('/api/admin/sessions/:id', async ({ request, params }) => {
    requireAdmin(request, config);
    const session = await db.getSession(params.id);
    if (!session) throw badRequest('Session not found');
    return json({ session, messages: await db.listMessages(session.id, 100) });
  });

  router.get('/api/admin/knowledge', async ({ request, url }) => {
    requireAdmin(request, config);
    const query = url.searchParams.get('q') || '';
    const overrides = await db.listKnowledgeOverrides();
    const published = overrides
      .filter((item) => item.status === 'published')
      .map((item) => ({
        id: item.chunk_id,
        type: 'override',
        title: item.title || 'Published knowledge override',
        text: item.text || '',
        route: null,
        tags: (() => { try { return JSON.parse(item.tags_json || '[]'); } catch { return []; } })(),
        keywords: []
      }));
    return json({
      corpus: getCorpusMeta(),
      chunks: listChunks(),
      overrides,
      search: query ? search(query, { limit: 8, extraChunks: published }) : []
    });
  });

  router.post('/api/admin/knowledge/overrides', async ({ request }) => {
    requireAdmin(request, config);
    const body = await readJson(request);
    const chunkId = String(body.chunkId || '').trim();
    const title = String(body.title || '').trim();
    const text = String(body.text || '').trim();
    const status = body.status === 'published' ? 'published' : 'draft';
    if (!/^[a-z0-9:_-]{3,100}$/i.test(chunkId)) throw badRequest('A valid chunk id is required');
    if (!title || title.length > 160) throw badRequest('A title of up to 160 characters is required');
    if (text.length < 20 || text.length > 4000) throw badRequest('Override text must be between 20 and 4000 characters');
    const tags = Array.isArray(body.tags) ? body.tags.map((tag) => String(tag).slice(0, 60)).slice(0, 12) : [];
    const now = Date.now();
    await db.upsertKnowledgeOverride({ chunkId, title, text, tags, status, now });
    await db.audit({ actor: 'admin-token', action: 'knowledge.override', detail: { chunkId, status }, now });
    return json({ overrides: await db.listKnowledgeOverrides() });
  });

  router.delete('/api/admin/knowledge/overrides/:id', async ({ request, params }) => {
    requireAdmin(request, config);
    const removed = await db.deleteKnowledgeOverride(params.id);
    if (!removed) throw badRequest('Knowledge override not found');
    await db.audit({ actor: 'admin-token', action: 'knowledge.override.delete', detail: { chunkId: params.id }, now: Date.now() });
    return json({ overrides: await db.listKnowledgeOverrides() });
  });

  router.get('/api/admin/beta-testers', async ({ request }) => {
    requireAdmin(request, config);
    return json({
      betaAccessRequired: config.betaAccessRequired,
      publicAccess: config.publicAccess,
      testers: await db.listBetaTesters(200)
    });
  });

  router.post('/api/admin/beta-testers', async ({ request }) => {
    requireAdmin(request, config);
    const body = await readJson(request);
    const label = String(body.label || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!label) throw badRequest('A label is required');
    const raw = `ainour_beta_${[...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
    const id = crypto.randomUUID();
    const now = Date.now();
    const tester = await db.createBetaTester({
      id,
      label,
      keyPrefix: `${raw.slice(0, 18)}…`,
      keyHash: await sha256Hex(raw),
      now
    });
    await db.audit({ actor: 'admin-token', action: 'beta.tester.create', detail: { id, label }, now });
    return json({ tester, key: raw }, 201);
  });

  router.post('/api/admin/beta-testers/:id/revoke', async ({ request, params }) => {
    requireAdmin(request, config);
    const now = Date.now();
    const revoked = await db.revokeBetaTester(params.id, now);
    if (!revoked) throw badRequest('Beta tester not found or already revoked');
    await db.audit({ actor: 'admin-token', action: 'beta.tester.revoke', detail: { id: params.id }, now });
    return json({ tester: await db.getBetaTester(params.id) });
  });

  router.post('/api/admin/crm/sync', async ({ request }) => {
    requireAdmin(request, config);
    const now = Date.now();
    const result = await crmSheets.sync({ now });
    await db.audit({ actor: 'admin-token', action: 'crm.sheets.sync', detail: { ok: result.ok, totals: result.totals }, now });
    return json(result);
  });

  router.get('/api/admin/bookings', async ({ request }) => {
    requireAdmin(request, config);
    return json({ bookings: await db.listAdminBookings({ period: 'upcoming', status: 'all', now: Date.now(), limit: 100 }) });
  });

  router.get('/api/admin/integrations', async ({ request, url }) => {
    requireAdmin(request, config);
    return json({ google: await google.status({ force: url.searchParams.get('force') === '1' }) });
  });

  router.get('/api/admin/crm', async ({ request }) => {
    requireAdmin(request, config);
    if (!google.configured || !google.sheets) return json({ configured: false, crm: null });
    return json({ configured: true, crm: await google.sheets.crmSummary() });
  });

  router.post('/api/admin/integrations/synthetic', async ({ request }) => {
    requireAdmin(request, config);
    if (!googleSyntheticWritesAllowed(config)) throw forbidden('Synthetic Google writes are disabled');
    const result = await google.syntheticTest();
    await db.audit({ actor: 'admin-token', action: 'google.synthetic_test', detail: result, now: Date.now() });
    return json({ ok: Object.values(result).every((item) => item.ok), result });
  });

  router.get('/api/admin/audit', async ({ request }) => {
    requireAdmin(request, config);
    return json({ audit: await db.listAudit(50), events: await db.listOpsEvents(50) });
  });

  router.get('/api/admin/inquiries', async ({ request }) => {
    requireAdmin(request, config);
    const status = new URL(request.url).searchParams.get('status') || 'all';
    if (!['all', 'new', 'reviewed', 'follow_up', 'resolved'].includes(status)) throw badRequest('Invalid inquiry status filter');
    return json({ inquiries: await db.listAdminInquiries({ status, limit: 100, now: Date.now() }) });
  });

  router.patch('/api/admin/inquiries/:id', async ({ request, params }) => {
    requireAdmin(request, config);
    const body = await readJson(request);
    if (!body || Object.keys(body).some((key) => !['followUpStatus', 'internalNotes'].includes(key))) throw badRequest('Invalid inquiry fields');
    const existing = await db.getInquiry(params.id);
    if (!existing) throw badRequest('Inquiry not found');
    const followUpStatus = body.followUpStatus ?? existing.follow_up_status ?? 'new';
    const internalNotes = body.internalNotes === undefined ? existing.internal_notes : body.internalNotes;
    if (!['new', 'reviewed', 'follow_up', 'resolved'].includes(followUpStatus)) throw badRequest('Invalid inquiry follow-up status');
    if (internalNotes !== null && (typeof internalNotes !== 'string' || internalNotes.length > 4000)) throw badRequest('Internal notes must be 4000 characters or fewer');
    const now = Date.now();
    await db.updateAdminInquiry({ id: params.id, followUpStatus, internalNotes: internalNotes?.trim() || null, now });
    await db.audit({ actor: 'admin-token', action: 'receptionist.inquiry.update', detail: { inquiryId: params.id, followUpStatus, notesLength: internalNotes?.trim().length || 0 }, now });
    return json({ ok: true, inquiry: (await db.listAdminInquiries({ status: 'all', limit: 100, now })).find((item) => item.id === params.id) || null });
  });

  router.get('/api/admin/appointments', async ({ request, url }) => {
    requireAdmin(request, config);
    const period = url.searchParams.get('period') || 'all';
    const status = url.searchParams.get('status') || 'all';
    if (!['all', 'upcoming', 'historical'].includes(period)) throw badRequest('Invalid appointment period filter');
    if (!['all', 'confirmed', 'cancelled', 'rescheduled', 'pending', 'sync_problem'].includes(status)) throw badRequest('Invalid appointment status filter');
    return json({ appointments: await db.listAdminBookings({ period, status, now: Date.now(), limit: 100 }) });
  });

  router.get('/api/admin/email', async ({ request }) => {
    requireAdmin(request, config);
    return json({
      jobs: await db.listAdminEmailJobs(100),
      provider: config.email.provider,
      sendEnabled: config.email.sendEnabled,
      webhookConfigured: Boolean(config.email.webhookSecret)
    });
  });

  router.post('/api/admin/email/queue-test', async ({ request }) => {
    requireEmailQueueTestToken(request);
    const body = await readJson(request, 1024);
    if (!body || Object.keys(body).length !== 1 || body.confirm !== 'send-one-test') throw badRequest('Explicit confirmation is required');
    const result = await email.processQueueTest({ db, now: Date.now() });
    await db.audit({ actor: 'email-queue-test-token', action: 'email.queue_test', detail: { id: result.id, status: result.status }, now: Date.now() });
    return json({ test: result });
  });

  router.get('/api/admin/email/queue-test', async ({ request }) => {
    requireEmailQueueTestToken(request);
    return json({ test: await email.queueTestStatus({ db }) });
  });

  router.post('/api/admin/email/:id/retry', async ({ request, params }) => {
    requireAdmin(request, config);
    if (!config.email.sendEnabled || !productionCapabilityEnabled(config, 'transactional_email')) throw forbidden('Receptionist email processing is disabled');
    const changed = await db.retryEmailJob({ id: params.id, now: Date.now() });
    if (!changed) throw badRequest('Email job is not in a retryable state');
    await db.audit({ actor: 'admin-token', action: 'email.retry', detail: { id: params.id }, now: Date.now() });
    return json({ ok: true, id: params.id });
  });

  router.post('/api/admin/email/reminders', async ({ request }) => {
    requireAdmin(request, config);
    if (!config.email.sendEnabled || !productionCapabilityEnabled(config, 'reminders')) throw forbidden('Receptionist email processing is disabled');
    const queued = await email.scheduleReminders({ db, now: Date.now() });
    await db.audit({ actor: 'admin-token', action: 'email.reminders', detail: { queued: queued.length }, now: Date.now() });
    return json({ ok: true, queued });
  });

  router.post('/api/admin/email/process', async ({ request }) => {
    requireAdmin(request, config);
    if (!config.email.sendEnabled || !productionCapabilityEnabled(config, 'transactional_email')) throw forbidden('Receptionist email processing is disabled');
    const results = await email.processQueued({ db, limit: 10, now: Date.now() });
    await db.audit({ actor: 'admin-token', action: 'email.process', detail: { count: results.length }, now: Date.now() });
    return json({ results, sendEnabled: config.email.sendEnabled, provider: email.provider });
  });
}
