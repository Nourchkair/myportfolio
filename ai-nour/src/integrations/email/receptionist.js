import { DAY, localParts, readPolicy } from '../../services/receptionist-policy.js';
import { readFlags } from '../../controls/flags.js';
import { readNotificationPreferences } from '../../services/receptionist-policy.js';
import { appointmentCancelled, appointmentConfirmation, appointmentReminder, appointmentRescheduled, inquiryAcknowledgement } from './templates.js';

export const INTERNAL = { inquiry_internal: 'inquiryNotice', booking_internal: 'bookingNotice', reschedule_internal: 'rescheduleNotice', cancel_internal: 'cancelNotice', daily_internal: 'dailySummary' };
const VISITOR = { inquiry_acknowledgement: inquiryAcknowledgement, appointment_confirmation: appointmentConfirmation, appointment_rescheduled: appointmentRescheduled, appointment_cancelled: appointmentCancelled, appointment_reminder_24h: appointmentReminder, appointment_reminder_1h: appointmentReminder };
export const NOTICES = { inquiry: 'inquiry_acknowledgement', booking: 'appointment_confirmation', reschedule: 'appointment_rescheduled', cancel: 'appointment_cancelled' };
const labels = { inquiry_internal: 'Professional inquiry received', booking_internal: 'Appointment confirmed', reschedule_internal: 'Appointment rescheduled', cancel_internal: 'Appointment cancelled' };
export const isSingleAddress = (value) => typeof value === 'string' && /^[a-z0-9_+%.\-]+@[a-z0-9.\-]+\.[a-z]{2,63}$/i.test(value);

export function outbox(d1, { kind, to, key, inquiry = null, appointment = null, revision = null, maxAttempts, now, aggregate = '' }) {
  return d1.prepare(`INSERT INTO email_jobs(id,kind,to_email,subject,body,status,provider,dedupe_key,max_attempts,next_attempt_at,inquiry_id,appointment_id,created_at,updated_at,booking_revision,policy_version)
    VALUES(?,?,?,'',?,'queued','resend',?,?,?,?,?,?,?,?,1) ON CONFLICT DO NOTHING`).bind(crypto.randomUUID(), kind, to, aggregate, key, maxAttempts, now, inquiry, appointment, now, now, revision);
}

// Only fixed templates and configured recipients are eligible, even if legacy
// queue data contains a subject/body. Visitor delivery requires an operator-
// verified address until there is a first-party mailbox verification flow.
export async function approvedMessage(db, config, job, now) {
  if (job.policy_version !== 1 || config.email.provider !== 'resend' || !job.dedupe_key || !isSingleAddress(job.to_email)) return null;
  const d1 = db.raw;
  const internal = Object.hasOwn(INTERNAL, job.kind);
  const [flags, preferences] = await Promise.all([readFlags(db), readNotificationPreferences(db)]);
  if (internal) {
    const policy = await readPolicy(db);
    if (!policy[INTERNAL[job.kind]] || !config.email.internalTo || job.to_email !== config.email.internalTo) return null;
    if (job.kind === 'daily_internal') {
      if (!flags.receptionist_activity_summaries_enabled || !preferences.activitySummaryEnabled) return null;
      if (!/^Inquiries: \d+\nBookings: \d+\nReschedules: \d+\nCancellations: \d+$/.test(job.body)) return null;
      return { subject: 'Nupa — daily activity totals', text: job.body };
    }
    if (!flags.receptionist_owner_notifications_enabled) return null;
    const actionPreference = { inquiry_internal: 'inquiryImmediate', booking_internal: 'bookingImmediate', reschedule_internal: 'reschedulingImmediate', cancel_internal: 'cancellationImmediate' }[job.kind];
    if (!actionPreference || !preferences[actionPreference]) return null;
  } else {
    if (!Object.hasOwn(VISITOR, job.kind) || !config.email.approvedVisitors?.includes(job.to_email)) return null;
    if (job.kind.startsWith('appointment_reminder_')) {
      if (!flags.receptionist_reminders_enabled || !preferences.remindersEnabled) return null;
      const lead = job.kind === 'appointment_reminder_24h' ? 24 : 1;
      if (!preferences.reminderLeadHours.includes(lead)) return null;
    } else {
      const actionPreference = { inquiry_acknowledgement: 'inquiryImmediate', appointment_confirmation: 'bookingImmediate', appointment_rescheduled: 'reschedulingImmediate', appointment_cancelled: 'cancellationImmediate' }[job.kind];
      if (!flags.receptionist_transactional_emails_enabled || !actionPreference || !preferences[actionPreference]) return null;
    }
  }
  const booking = job.appointment_id ? await d1.prepare('SELECT * FROM bookings WHERE id=?').bind(job.appointment_id).first() : null;
  const inquiry = job.inquiry_id ? await db.getInquiry(job.inquiry_id) : null;
  if (job.appointment_id && (!booking || booking.revision !== job.booking_revision || booking.status !== (['appointment_cancelled', 'cancel_internal'].includes(job.kind) ? 'cancelled' : 'confirmed'))) return null;
  if (!internal && booking && job.kind !== 'appointment_cancelled' && booking.start_utc <= now) return null;
  if (!internal && booking && await d1.prepare("SELECT 1 FROM crm_operations WHERE target_id=? AND state IN ('applying','uncertain') LIMIT 1").bind(booking.id).first()) return null;
  const contactId = booking?.contact_id || inquiry?.contact_id;
  if (!contactId) return null;
  const contact = await db.getContact(contactId);
  if (!contact || (!internal && contact.email !== job.to_email)) return null;
  if (internal) return { subject: `Nupa — ${labels[job.kind]}`, text: `${labels[job.kind]}. Open the private dashboard for details.` };
  const leadHours = job.kind === 'appointment_reminder_24h' ? 24 : 1;
  if (job.kind.startsWith('appointment_reminder_') && booking.start_utc - now < (leadHours === 24 ? 23 * 60 : 30) * 60_000) return null;
  const scopes = await d1.prepare(`SELECT COUNT(*) AS total FROM consent_current WHERE contact_id=? AND scope IN ('store','contact','transactional_email') AND status='granted' AND (expires_at IS NULL OR expires_at>?)`).bind(contactId, now).first();
  if (scopes?.total !== 3) return null;
  return VISITOR[job.kind]({ contact, inquiry: inquiry ? { ...inquiry, summary: 'See your submitted inquiry.' } : null, booking: booking ? { startUtc: booking.start_utc, timezone: booking.timezone, meetLink: /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/.test(booking.meet_link || '') ? booking.meet_link : null } : null, leadHours });
}

export async function queueDaily(db, config, now) {
  const policy = await readPolicy(db);
  const [flags, preferences] = await Promise.all([readFlags(db), readNotificationPreferences(db)]);
  if (!flags.receptionist_activity_summaries_enabled || !preferences.activitySummaryEnabled || !policy.dailySummary || !config.email.internalTo) return;
  const local = localParts(now, preferences.activitySummaryTimezone);
  const [hour, minute] = preferences.activitySummaryTime.split(':').map(Number);
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(local.weekday) + 1;
  if (Number(local.hour) !== hour || Number(local.minute) !== minute || (preferences.activitySummaryFrequency === 'weekly' && weekday !== preferences.activitySummaryDay)) return;
  // Report only aggregate counts for the preceding 24 hours or 7 days. The
  // local date in the idempotency key keeps cron retries safe across DST.
  const end = now;
  const period = preferences.activitySummaryFrequency === 'weekly' ? 7 * DAY : DAY;
  const { results } = await db.raw.prepare("SELECT action,COUNT(*) AS total FROM crm_operations WHERE state='done' AND finished_at>=? AND finished_at<? GROUP BY action").bind(end - period, end).all();
  const counts = new Map(results.map((r) => [r.action, r.total]));
  const frequency = preferences.activitySummaryFrequency;
  await outbox(db.raw, { kind: 'daily_internal', to: config.email.internalTo, key: `summary:${frequency}:${local.year}-${local.month}-${local.day}`, maxAttempts: config.email.maxAttempts, now, aggregate: ['Inquiries', 'Bookings', 'Reschedules', 'Cancellations'].map((label, i) => `${label}: ${counts.get(['inquiry', 'booking', 'reschedule', 'cancel'][i]) || 0}`).join('\n') }).run();
}
