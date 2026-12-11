import { IntegrationError } from '../errors.js';
import { timingSafeEqual } from '../../auth/secure.js';
import { readFlags } from '../../controls/flags.js';
import { readNotificationPreferences } from '../../services/receptionist-policy.js';
import { productionCapabilityEnabled } from '../../controls/receptionist-capabilities.js';
import { isContactErasureSuppressed } from '../../privacy/erasure.js';
import { approvedMessage, isSingleAddress, outbox, queueDaily } from './receptionist.js';
import {
  appointmentCancelled,
  appointmentConfirmation,
  appointmentRecoveryVerification,
  appointmentReminder,
  appointmentRescheduled,
  inquiryAcknowledgement,
  internalAppointment,
  internalInquiry
} from './templates.js';

const encoder = new TextEncoder();
const QUEUE_TEST_DEDUPE_KEY = 'owner-worker-queue-test-v1';
const QUEUE_TEST_SUBJECT = 'Nupa Worker queue delivery test';
const QUEUE_TEST_TEXT = 'This one-time message verifies the protected production Worker queue and Resend delivery. No action is required.';

function header(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') return headers.get(name) || '';
  return headers[name] || headers[name.toLowerCase()] || '';
}

function base64ToBytes(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

async function hmacBase64(secret, value) {
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return bytesToBase64(new Uint8Array(signature));
}

function backoffMs(baseMs, attempt) {
  return Math.min(Math.max(baseMs, 1000) * 2 ** Math.max(0, attempt - 1), 6 * 3_600_000);
}

export function createEmailService({ config, fetchImpl = fetch, clock = Date.now }) {
  const provider = config.email.provider;

  async function deliver({ to, subject, text, html = null, attachments = null, dedupeKey = null, allowQueueTest = false, replyTo = null, fromName = null }) {
    if (!config.email.sendEnabled && !(allowQueueTest && config.email.queueTestEnabled)) return { status: 'dry_run', provider, id: null };
    if (provider === 'resend') {
      if (!config.email.resendApiKey || !config.email.resendFrom) {
        throw new IntegrationError('RESEND_NOT_CONFIGURED', 'Resend is not configured');
      }
      const address = String(config.email.resendFrom).match(/<([^>]+)>/)?.[1] || config.email.resendFrom;
      const displayName = String(fromName || '').replace(/[<>\r\n"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      const from = displayName && address ? `${displayName} via Nupa <${address}>` : config.email.resendFrom;
      let response;
      try {
        response = await fetchImpl('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.email.resendApiKey}`,
            'content-type': 'application/json',
            ...(dedupeKey ? { 'Idempotency-Key': String(dedupeKey).slice(0, 256) } : {})
          },
          body: JSON.stringify({
            from,
            to: [to],
            subject,
            text,
            ...(replyTo ? { reply_to: [replyTo] } : {}),
            ...(html ? { html } : {}),
            ...(attachments?.length ? { attachments } : {})
          })
        });
      } catch {
        throw new IntegrationError('RESEND_OUTCOME_UNCERTAIN', 'Resend outcome is unknown', { details: { uncertain: true } });
      }
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const code = body?.name || body?.error?.name || `HTTP_${response.status}`;
        const uncertain = response.status === 408 || response.status >= 500;
        throw new IntegrationError(uncertain ? 'RESEND_OUTCOME_UNCERTAIN' : 'RESEND_SEND_FAILED', `Resend send ${uncertain ? 'outcome is unknown' : 'failed'}: ${code}`, {
          status: response.status === 429 ? 429 : 502,
          details: { providerStatus: response.status, providerCode: code, uncertain, retryable: response.status === 429 }
        });
      }
      return { status: 'accepted', provider, id: body.id || null };
    }
    if (provider === 'mock') {
      if (String(to).includes('fail')) throw new IntegrationError('MOCK_EMAIL_FAILED', 'Synthetic email failure');
      return { status: 'accepted', provider: 'mock', id: `mock-${crypto.randomUUID()}` };
    }
    throw new IntegrationError('EMAIL_PROVIDER_UNKNOWN', `Unknown email provider: ${provider}`);
  }

  async function enqueue({
    db,
    kind,
    to,
    subject,
    text,
    html = null,
    dedupeKey = null,
    inquiryId = null,
    appointmentId = null,
    recoveryChallengeId = null,
    now
  }) {
    if (!to) return null;
    const id = crypto.randomUUID();
    const result = await db.addEmailJob({
      id,
      kind,
      toEmail: to,
      subject: subject || '',
      body: text || '',
      html,
      status: 'queued',
      provider,
      dedupeKey,
      maxAttempts: config.email.maxAttempts,
      nextAttemptAt: now,
      inquiryId,
      appointmentId,
      recoveryChallengeId,
      now
    });
    return result?.created === false ? { id, queued: false } : { id, queued: true };
  }

  async function send({ to, subject, text, html = null, attachments = null, dedupeKey = null, replyTo = null, fromName = null }) {
    return deliver({ to, subject, text, html, attachments, dedupeKey, replyTo, fromName });
  }

  async function processQueued({ db, limit = 10, now = Date.now() }) {
    if (!config.email.sendEnabled) return [];
    const jobs = await db.listDueEmailJobs({ now, limit });
    const results = [];
    for (const job of jobs) {
      const claimed = await db.claimEmailJob({ id: job.id, now });
      if (!claimed) continue;
      const attempts = Number(job.attempts || 0) + 1;
      try {
        const message = await approvedMessage(db, config, job, clock());
        if (!message) {
          await db.markEmailJobFailure({ id: job.id, status: 'cancelled', error: 'DELIVERY_NOT_AUTHORIZED', now });
          results.push({ id: job.id, status: 'cancelled', attempts });
          continue;
        }
        if ((await db.getEmailJob(job.id))?.status !== 'sending') continue;
        const result = await deliver({
          to: job.to_email,
          ...message,
          dedupeKey: job.dedupe_key || null
        });
        if (result.status === 'accepted') await db.markEmailJobAccepted({
          id: job.id,
          providerMessageId: result.id || null,
          now
        });
        else await db.markEmailJobFailure({ id: job.id, status: 'failed', error: result.status.toUpperCase(), nextAttemptAt: null, now });
        results.push({ id: job.id, status: result.status, attempts });
      } catch (error) {
        if (error?.details?.uncertain) {
          await db.markEmailJobFailure({ id: job.id, status: 'uncertain', error: 'SEND_OUTCOME_UNKNOWN', nextAttemptAt: null, now });
          results.push({ id: job.id, status: 'uncertain', attempts });
          continue;
        }
        const retryable = error?.details?.retryable === true;
        const dead = attempts >= Number(job.max_attempts || config.email.maxAttempts);
        const nextAttemptAt = retryable && !dead ? now + backoffMs(config.email.retryBaseMs, attempts) : null;
        const status = retryable ? dead ? 'dead_letter' : 'queued' : 'failed';
        await db.markEmailJobFailure({
          id: job.id,
          status,
          error: error?.code || 'EMAIL_FAILED',
          nextAttemptAt,
          now
        });
        results.push({ id: job.id, status, attempts, error: error?.code || 'EMAIL_FAILED' });
      }
    }
    return results;
  }

  async function processQueueTest({ db, now = clock() }) {
    if (!config.email.queueTestEnabled || provider !== 'resend' || !config.email.resendApiKey
      || !config.email.resendFrom || !isSingleAddress(config.email.internalTo)) {
      throw new IntegrationError('EMAIL_QUEUE_TEST_UNAVAILABLE', 'The controlled Worker queue test is not configured', { status: 503 });
    }

    let job = await db.getEmailJobByDedupeKey(QUEUE_TEST_DEDUPE_KEY);
    if (!job) {
      await db.addEmailJob({
        id: crypto.randomUUID(),
        kind: 'worker_queue_test',
        toEmail: config.email.internalTo,
        subject: '',
        body: '',
        status: 'queued',
        provider: 'resend',
        dedupeKey: QUEUE_TEST_DEDUPE_KEY,
        maxAttempts: 1,
        nextAttemptAt: now,
        now
      });
      job = await db.getEmailJobByDedupeKey(QUEUE_TEST_DEDUPE_KEY);
    }
    if (!job || job.kind !== 'worker_queue_test' || job.provider !== 'resend' || job.to_email !== config.email.internalTo) {
      throw new IntegrationError('EMAIL_QUEUE_TEST_INVALID', 'The controlled Worker queue test job is invalid', { status: 409 });
    }
    if (job.status !== 'queued') return { id: job.id, status: job.status, attempts: Number(job.attempts || 0) };

    const claimed = await db.claimEmailJob({ id: job.id, now });
    if (!claimed) {
      const current = await db.getEmailJob(job.id);
      return { id: job.id, status: current?.status || 'unknown', attempts: Number(current?.attempts || 0) };
    }

    try {
      const result = await deliver({
        to: config.email.internalTo,
        subject: QUEUE_TEST_SUBJECT,
        text: QUEUE_TEST_TEXT,
        dedupeKey: QUEUE_TEST_DEDUPE_KEY,
        allowQueueTest: true
      });
      if (result.status === 'accepted') {
        await db.markEmailJobAccepted({ id: job.id, providerMessageId: result.id || null, now });
      } else {
        await db.markEmailJobFailure({ id: job.id, status: 'failed', error: result.status.toUpperCase(), nextAttemptAt: null, now });
      }
      return { id: job.id, status: result.status, attempts: Number(job.attempts || 0) + 1 };
    } catch (error) {
      const uncertain = error?.details?.uncertain === true;
      await db.markEmailJobFailure({
        id: job.id,
        status: uncertain ? 'uncertain' : 'failed',
        error: uncertain ? 'SEND_OUTCOME_UNKNOWN' : error?.code || 'EMAIL_FAILED',
        nextAttemptAt: null,
        now
      });
      return {
        id: job.id,
        status: uncertain ? 'uncertain' : 'failed',
        attempts: Number(job.attempts || 0) + 1,
        error: uncertain ? 'SEND_OUTCOME_UNKNOWN' : error?.code || 'EMAIL_FAILED'
      };
    }
  }

  async function queueTestStatus({ db }) {
    const job = await db.getEmailJobByDedupeKey(QUEUE_TEST_DEDUPE_KEY);
    if (!job) return { status: 'not_created', attempts: 0, accepted: false, delivered: false };
    return {
      status: job.status,
      attempts: Number(job.attempts || 0),
      accepted: Boolean(job.accepted_at || job.provider_message_id),
      delivered: Boolean(job.delivered_at)
    };
  }

  async function scheduleReminders({ db, now = Date.now() }) {
    const [flags, preferences] = await Promise.all([readFlags(db), readNotificationPreferences(db)]);
    if (!flags.receptionist_reminders_enabled || !productionCapabilityEnabled(config, 'reminders') || !preferences.remindersEnabled) return [];
    const windows = [
      { leadHours: 24, from: now + 23 * 3_600_000, to: now + 25 * 3_600_000 },
      { leadHours: 1, from: now + 30 * 60_000, to: now + 90 * 60_000 }
    ].filter((window) => preferences.reminderLeadHours.includes(window.leadHours));
    const queued = [];
    for (const window of windows) {
      const rows = await db.listBookingsForReminder({ from: window.from, to: window.to, now });
      for (const row of rows) {
        if (await isContactErasureSuppressed(db.raw, row.contact_id)) continue;
        const result = await outbox(db.raw, {
          kind: `appointment_reminder_${window.leadHours}h`, to: row.email,
          key: `reminder:${window.leadHours}:${row.id}:${row.revision}`,
          inquiry: row.inquiry_id, appointment: row.id, revision: row.revision, maxAttempts: config.email.maxAttempts, now
        }).run();
        if (result.meta.changes) queued.push({ appointmentId: row.id, leadHours: window.leadHours });
      }
    }
    return queued;
  }

  async function verifyWebhook({ rawBody, headers, secret = config.email.webhookSecret, now = Date.now() }) {
    if (!secret) throw new IntegrationError('RESEND_WEBHOOK_NOT_CONFIGURED', 'Resend webhook secret is not configured');
    const id = header(headers, 'svix-id');
    const timestamp = Number(header(headers, 'svix-timestamp'));
    const signatureHeader = header(headers, 'svix-signature');
    if (!id || !timestamp || !signatureHeader) throw new IntegrationError('RESEND_WEBHOOK_INVALID', 'Missing webhook signature headers');
    if (Math.abs(now / 1000 - timestamp) > 300) throw new IntegrationError('RESEND_WEBHOOK_STALE', 'Webhook timestamp is outside the replay window');
    const key = base64ToBytes(String(secret).replace(/^whsec_/, ''));
    const expected = await hmacBase64(key, `${id}.${timestamp}.${rawBody}`);
    const provided = signatureHeader.split(' ').map((part) => part.split(',')[1]).filter(Boolean);
    if (!provided.some((value) => timingSafeEqual(value, expected))) {
      throw new IntegrationError('RESEND_WEBHOOK_INVALID', 'Webhook signature is invalid');
    }
    try {
      return JSON.parse(rawBody);
    } catch {
      throw new IntegrationError('RESEND_WEBHOOK_INVALID', 'Webhook payload is not valid JSON');
    }
  }

  async function recordEvent({ db, event, svixId, now = Date.now() }) {
    const type = String(event?.type || '').toLowerCase();
    const emailId = event?.data?.email_id || event?.data?.email?.id || event?.data?.id || null;
    const recorded = await db.recordEmailEvent({ id: svixId, eventType: type, emailId, now });
    if (!recorded) return { applied: false, duplicate: true, type, emailId };
    const status = {
      'email.delivered': 'delivered',
      'email.bounced': 'bounced',
      'email.complained': 'complained',
      'email.failed': 'failed',
      'email.sent': 'accepted',
      'email.delivery_delayed': null
    }[type] ?? null;
    if (emailId) await db.applyEmailDelivery({ providerMessageId: emailId, status, eventType: type, now });
    return { applied: true, duplicate: false, type, emailId };
  }

  return {
    send,
    enqueue,
    processQueued,
    processQueueTest,
    queueTestStatus,
    scheduleReminders,
    queueDaily: ({ db, now }) => queueDaily(db, config, now),
    verifyWebhook,
    recordEvent,
    templates: {
      inquiryAcknowledgement,
      internalInquiry,
      appointmentConfirmation,
      appointmentRescheduled,
      appointmentCancelled,
      appointmentReminder,
      appointmentRecoveryVerification,
      internalAppointment
    },
    provider,
    sendEnabled: config.email.sendEnabled
  };
}
