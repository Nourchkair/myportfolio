import { DAY, localParts, readPolicy } from '../../services/receptionist-policy.js';
import { readFlags } from '../../controls/flags.js';
import { readNotificationPreferences } from '../../services/receptionist-policy.js';
import { decryptRecoveryCode } from '../../services/appointment-recovery-crypto.js';
import { productionCapabilityEnabled } from '../../controls/receptionist-capabilities.js';
import { isContactErasureSuppressed } from '../../privacy/erasure.js';
import { appointmentCancelled, appointmentConfirmation, appointmentRecoveryVerification, appointmentReminder, appointmentRescheduled, inquiryAcknowledgement, internalAppointment, internalInquiry } from './templates.js';
import { calendarAttachment } from './calendar-invite.js';

export const INTERNAL = { inquiry_internal: 'inquiryNotice', booking_internal: 'bookingNotice', reschedule_internal: 'rescheduleNotice', cancel_internal: 'cancelNotice', daily_internal: 'dailySummary' };
const VISITOR = { inquiry_acknowledgement: inquiryAcknowledgement, appointment_confirmation: appointmentConfirmation, appointment_rescheduled: appointmentRescheduled, appointment_cancelled: appointmentCancelled, appointment_reminder_24h: appointmentReminder, appointment_reminder_1h: appointmentReminder };
export const NOTICES = { inquiry: 'inquiry_acknowledgement', booking: 'appointment_confirmation', reschedule: 'appointment_rescheduled', cancel: 'appointment_cancelled' };
const labels = { inquiry_internal: 'Professional inquiry received', booking_internal: 'Appointment confirmed', reschedule_internal: 'Appointment rescheduled', cancel_internal: 'Appointment cancelled' };
export const isSingleAddress = (value) => typeof value === 'string' && /^[a-z0-9_+%.\-]+@[a-z0-9.\-]+\.[a-z]{2,63}$/i.test(value);

export function outbox(d1, { kind, to, key, inquiry = null, appointment = null, revision = null, recoveryChallengeId = null, maxAttempts, now, aggregate = '' }) {
  return d1.prepare(`INSERT INTO email_jobs(id,kind,to_email,subject,body,status,provider,dedupe_key,max_attempts,next_attempt_at,inquiry_id,appointment_id,created_at,updated_at,booking_revision,policy_version,recovery_challenge_id)
    VALUES(?,?,?,'',?,'queued','resend',?,?,?,?,?,?,?,?,1,?) ON CONFLICT DO NOTHING`).bind(crypto.randomUUID(), kind, to, aggregate, key, maxAttempts, now, inquiry, appointment, now, now, revision, recoveryChallengeId);
}

// Only fixed templates and configured internal recipients are eligible, even
// if legacy queue data contains a subject/body. Visitor messages are limited
// to the contact's own address and rechecked for current transactional consent.
export async function approvedMessage(db, config, job, now) {
  if (job.policy_version !== 1 || config.email.provider !== 'resend' || !job.dedupe_key || !isSingleAddress(job.to_email)) return null;
  const d1 = db.raw;
  const internal = Object.hasOwn(INTERNAL, job.kind);
  const [flags, preferences] = await Promise.all([readFlags(db), readNotificationPreferences(db)]);
  if (job.kind === 'appointment_recovery_verification') {
    if (!config.crmWritesEnabled || !config.email.sendEnabled
      || !productionCapabilityEnabled(config, 'appointment_recovery')
      || !productionCapabilityEnabled(config, 'transactional_email')
      || !config.email.recoverySecret || config.email.recoverySecret.length < 32
       || !job.recovery_challenge_id || !flags.receptionist_appointment_recovery_enabled
      || !flags.receptionist_changes_enabled || !flags.receptionist_transactional_emails_enabled) return null;
    const policy = await readPolicy(db);
    if (!policy.selfService) return null;
    const row = await d1.prepare(`SELECT r.id,r.encrypted_code,r.expires_at,r.attempts,r.max_attempts,b.id AS appointment_id,b.contact_id,b.status,b.start_utc,
      c.email,c.locale,cc.status AS email_consent,cc.expires_at AS email_consent_expires
      FROM appointment_recovery_challenges r JOIN bookings b ON b.id=r.appointment_id JOIN contacts c ON c.id=b.contact_id
      LEFT JOIN consent_current cc ON cc.contact_id=c.id AND cc.scope='transactional_email'
      WHERE r.id=? AND r.appointment_id=?`).bind(job.recovery_challenge_id, job.appointment_id).first();
    const activeConsent = await d1.prepare(`SELECT COUNT(*) AS total FROM consent_current WHERE contact_id=?
      AND scope IN ('store','contact','transactional_email') AND status='granted' AND (expires_at IS NULL OR expires_at>?)`)
      .bind(row?.contact_id, now).first();
    if (!row || Number(activeConsent?.total) !== 3 || !row.encrypted_code || row.expires_at <= now || row.attempts >= row.max_attempts || row.status !== 'confirmed'
      || row.start_utc <= now || row.email !== job.to_email || row.email_consent !== 'granted'
      || (row.email_consent_expires !== null && row.email_consent_expires <= now)) return null;
    if (await isContactErasureSuppressed(d1, row.contact_id)) return null;
    const code = await decryptRecoveryCode(config.email.recoverySecret, row.id, row.encrypted_code);
    return appointmentRecoveryVerification({ code, locale: row.locale });
  }
  if (internal) {
    const policy = await readPolicy(db);
    if (!policy[INTERNAL[job.kind]] || !config.email.internalTo || job.to_email !== config.email.internalTo) return null;
    if (job.kind === 'daily_internal') {
      if (!flags.receptionist_activity_summaries_enabled || !productionCapabilityEnabled(config, 'activity_summaries') || !preferences.activitySummaryEnabled) return null;
      if (!/^Period: \d{4}-\d\d-\d\dT[^\n]+ to \d{4}-\d\d-\d\dT[^\n]+\nVisitor sessions: \d+\nText interactions: \d+\nVoice sessions: \d+\nProfessional inquiries: \d+\nConfirmed appointments: \d+\nRescheduled appointments: \d+\nCancelled appointments: \d+\nPending operations at period end: \d+\nFailed notification deliveries: \d+\nAI usage: \d+ input tokens; \d+ output tokens\nEstimated internal AI cost: \$\d+\.\d{4} USD$/.test(job.body)) return null;
      return { subject: 'Nupa — daily activity totals', text: job.body };
    }
    if (!flags.receptionist_owner_notifications_enabled || !productionCapabilityEnabled(config, 'owner_notifications')) return null;
    const actionPreference = { inquiry_internal: 'inquiryImmediate', booking_internal: 'bookingImmediate', reschedule_internal: 'reschedulingImmediate', cancel_internal: 'cancellationImmediate' }[job.kind];
    if (!actionPreference || !preferences[actionPreference]) return null;
  } else {
    if (!Object.hasOwn(VISITOR, job.kind)) return null;
    if (job.kind.startsWith('appointment_reminder_')) {
      if (!flags.receptionist_reminders_enabled || !productionCapabilityEnabled(config, 'reminders') || !preferences.remindersEnabled) return null;
      const lead = job.kind === 'appointment_reminder_24h' ? 24 : 1;
      if (!preferences.reminderLeadHours.includes(lead)) return null;
    } else {
      const actionPreference = { inquiry_acknowledgement: 'inquiryImmediate', appointment_confirmation: 'bookingImmediate', appointment_rescheduled: 'reschedulingImmediate', appointment_cancelled: 'cancellationImmediate' }[job.kind];
      if (!flags.receptionist_transactional_emails_enabled || !productionCapabilityEnabled(config, 'transactional_email') || !actionPreference || !preferences[actionPreference]) return null;
    }
  }
  const booking = job.appointment_id ? await d1.prepare('SELECT * FROM bookings WHERE id=?').bind(job.appointment_id).first() : null;
  const inquiry = job.inquiry_id ? await db.getInquiry(job.inquiry_id) : null;
  if (job.appointment_id && (!booking || booking.revision !== job.booking_revision || booking.status !== (['appointment_cancelled', 'cancel_internal'].includes(job.kind) ? 'cancelled' : 'confirmed'))) return null;
  if (!internal && booking && job.kind !== 'appointment_cancelled' && booking.start_utc <= now) return null;
  if (!internal && booking && await d1.prepare("SELECT 1 FROM crm_operations WHERE target_id=? AND state IN ('applying','uncertain') LIMIT 1").bind(booking.id).first()) return null;
  const contactId = booking?.contact_id || inquiry?.contact_id;
  if (!contactId) return null;
  if (await isContactErasureSuppressed(d1, contactId)) return null;
  const contact = await db.getContact(contactId);
  if (!contact || (!internal && contact.email !== job.to_email)) return null;
  if (internal) {
    const replyTo = isSingleAddress(contact.email) ? contact.email : null;
    const fromName = contact.full_name || null;
    if (job.kind === 'inquiry_internal' && inquiry) {
      return { ...internalInquiry({ contact, inquiry }), replyTo, fromName };
    }
    const event = { booking_internal: 'confirmed', reschedule_internal: 'rescheduled', cancel_internal: 'cancelled' }[job.kind];
    if (event && booking) {
      return { ...internalAppointment({ contact, booking, event }), replyTo, fromName };
    }
    const reference = job.appointment_id || job.inquiry_id || 'not available';
    return { subject: `Nupa — ${labels[job.kind]}`, text: `${labels[job.kind]}. Record reference: ${reference}. Open the private admin dashboard to review the record.` };
  }
  const leadHours = job.kind === 'appointment_reminder_24h' ? 24 : 1;
  if (job.kind.startsWith('appointment_reminder_')) {
    const untilStart = booking.start_utc - now;
    const minimum = (leadHours === 24 ? 23 * 60 : 30) * 60_000;
    const maximum = (leadHours === 24 ? 25 * 60 : 90) * 60_000;
    if (untilStart < minimum || untilStart > maximum) return null;
  }
  const scopes = await d1.prepare(`SELECT COUNT(*) AS total FROM consent_current WHERE contact_id=? AND scope IN ('store','contact','transactional_email') AND status='granted' AND (expires_at IS NULL OR expires_at>?)`).bind(contactId, now).first();
  if (scopes?.total !== 3) return null;
  const template = VISITOR[job.kind]({
    contact,
    inquiry: inquiry ? { ...inquiry, summary: 'See your submitted inquiry.' } : null,
    booking: booking ? {
      id: booking.id,
      revision: booking.revision,
      startUtc: booking.start_utc,
      endUtc: booking.end_utc,
      timezone: booking.timezone,
      meetLink: /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/.test(booking.meet_link || '') ? booking.meet_link : null
    } : null,
    leadHours
  });
  if (booking && ['appointment_confirmation', 'appointment_rescheduled', 'appointment_cancelled'].includes(job.kind) && !config.google?.calendarInvitesEnabled) {
    const cancelled = job.kind === 'appointment_cancelled';
    template.attachments = calendarAttachment({
      id: booking.id, revision: booking.revision,
      startUtc: booking.start_utc, endUtc: booking.end_utc,
      timezone: booking.timezone,
      meetLink: /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/.test(booking.meet_link || '') ? booking.meet_link : null,
      attendeeName: contact.full_name
    }, contact.email, cancelled ? 'CANCEL' : 'REQUEST', now);
  }
  return template;
}

export async function queueDaily(db, config, now) {
  const policy = await readPolicy(db);
  const [flags, preferences] = await Promise.all([readFlags(db), readNotificationPreferences(db)]);
  if (!flags.receptionist_activity_summaries_enabled || !productionCapabilityEnabled(config, 'activity_summaries') || !preferences.activitySummaryEnabled || !policy.dailySummary || !config.email.internalTo) return;
  const local = localParts(now, preferences.activitySummaryTimezone);
  const [hour, minute] = preferences.activitySummaryTime.split(':').map(Number);
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(local.weekday) + 1;
  if (Number(local.hour) !== hour || Number(local.minute) !== minute || (preferences.activitySummaryFrequency === 'weekly' && weekday !== preferences.activitySummaryDay)) return;
  // Report only aggregate counts for the preceding 24 hours or 7 days. The
  // local date in the idempotency key keeps cron retries safe across DST.
  const end = now;
  const period = preferences.activitySummaryFrequency === 'weekly' ? 7 * DAY : DAY;
  const counts = await db.raw.prepare(`SELECT
    (SELECT COUNT(*) FROM sessions WHERE created_at>=? AND created_at<? AND COALESCE(json_extract(state_json,'$.recovery'),0)!=1) AS visitor_sessions,
    (SELECT COUNT(*) FROM session_messages WHERE role='user' AND created_at>=? AND created_at<? AND COALESCE(json_extract(meta_json,'$.source'),'text')!='live_gateway') AS text_interactions,
    (SELECT COUNT(DISTINCT session_id) FROM session_messages WHERE role='user' AND created_at>=? AND created_at<? AND json_extract(meta_json,'$.source')='live_gateway') AS voice_sessions,
    (SELECT COUNT(*) FROM inquiries WHERE created_at>=? AND created_at<?) AS inquiries,
    (SELECT COUNT(*) FROM crm_operations WHERE action='booking' AND state='done' AND finished_at>=? AND finished_at<?) AS bookings,
    (SELECT COUNT(*) FROM crm_operations WHERE action='reschedule' AND state='done' AND finished_at>=? AND finished_at<?) AS reschedules,
    (SELECT COUNT(*) FROM crm_operations WHERE action='cancel' AND state='done' AND finished_at>=? AND finished_at<?) AS cancellations,
    (SELECT COUNT(*) FROM crm_operations WHERE created_at<? AND (state IN ('applying','uncertain') OR (state='held' AND expires_at>?))) AS pending,
    (SELECT COUNT(*) FROM email_jobs WHERE status IN ('failed','dead_letter','bounced','complained','uncertain') AND updated_at>=? AND updated_at<?) AS failed_deliveries,
    (SELECT COALESCE(SUM(input_tokens),0) FROM cost_events WHERE created_at>=? AND created_at<?) AS input_tokens,
    (SELECT COALESCE(SUM(output_tokens),0) FROM cost_events WHERE created_at>=? AND created_at<?) AS output_tokens,
    (SELECT COALESCE(SUM(usd_micros),0) FROM cost_events WHERE created_at>=? AND created_at<?) AS cost_micros`)
    .bind(
      ...Array.from({ length: 7 }, () => [end - period, end]).flat(),
      end, end,
      ...Array.from({ length: 4 }, () => [end - period, end]).flat()
    ).first();
  const value = (key) => Number(counts?.[key] || 0);
  const frequency = preferences.activitySummaryFrequency;
  const aggregate = [
    `Period: ${new Date(end - period).toISOString()} to ${new Date(end).toISOString()}`,
    `Visitor sessions: ${value('visitor_sessions')}`,
    `Text interactions: ${value('text_interactions')}`,
    `Voice sessions: ${value('voice_sessions')}`,
    `Professional inquiries: ${value('inquiries')}`,
    `Confirmed appointments: ${value('bookings')}`,
    `Rescheduled appointments: ${value('reschedules')}`,
    `Cancelled appointments: ${value('cancellations')}`,
    `Pending operations at period end: ${value('pending')}`,
    `Failed notification deliveries: ${value('failed_deliveries')}`,
    `AI usage: ${value('input_tokens')} input tokens; ${value('output_tokens')} output tokens`,
    `Estimated internal AI cost: $${(value('cost_micros') / 1_000_000).toFixed(4)} USD`
  ].join('\n');
  await outbox(db.raw, { kind: 'daily_internal', to: config.email.internalTo, key: `summary:${frequency}:${local.year}-${local.month}-${local.day}`, maxAttempts: config.email.maxAttempts, now, aggregate }).run();
}
