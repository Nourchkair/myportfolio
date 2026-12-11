import { APPLYING_STALE_MS, receptionistDb } from '../db/receptionist.js';
import { sha256Hex } from '../auth/secure.js';
import { badRequest, conflict, forbidden, notFound, unavailable } from '../http/errors.js';
import { CONSENT_VERSION, sessionHasCurrentConsent, sessionHasCurrentContactConsent } from '../privacy/consent.js';
import { isContactErasureApproved, isContactErasureSuppressed } from '../privacy/erasure.js';
import { productionCapabilityEnabled } from '../controls/receptionist-capabilities.js';
import { readFlags } from '../controls/flags.js';
import { DAY, SCOPES, object, readPolicy, readNotificationPreferences, validateSlot, localSlot, candidateStarts } from './receptionist-policy.js';
import { INTERNAL, NOTICES, outbox } from '../integrations/email/receptionist.js';

const ACTIONS = ['inquiry', 'booking', 'reschedule', 'cancel'];
const TYPES = ['general', 'consulting', 'recruitment', 'partnership', 'media', 'other'];
const ID = /^[a-z0-9_-]{8,80}$/i;
const TOKEN = /^[a-f0-9]{64}$/;
const CONFIRMATION_TTL_MS = 5 * 60_000;
const iso = (time) => new Date(time).toISOString();
const meetLink = (value) => typeof value === 'string' && /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/.test(value) ? value : null;
function bookingEventContent(details = {}) {
  const fullName = typeof details?.fullName === 'string' ? details.fullName.trim().slice(0, 120) : '';
  const organization = typeof details?.organization === 'string' ? details.organization.trim().slice(0, 160) : '';
  const email = typeof details?.email === 'string' ? details.email.trim() : '';
  return {
    summary: fullName ? `Meeting with ${fullName}` : 'Meeting with a visitor',
    description: organization ? `Company or organization: ${organization}` : 'Booked through Nupa',
    attendees: email ? [email] : []
  };
}

const confirmationDigest = (details, policy) => sha256Hex(JSON.stringify([details, ...(details.startUtc === undefined ? [] : [policy.timezone, policy.meet, policy.durationMinutes, policy.weekdays, policy.opens, policy.closes, policy.noticeHours, policy.bufferMinutes, policy.horizonDays, policy.bookingSuspended, policy.unavailableDates, policy.vacationPeriods, policy.scheduleExceptions])]));

function text(value, max) {
  if (typeof value !== 'string' || value.length > max || !value.trim() || /[\p{Cc}\p{Cf}]/u.test(value)) throw badRequest('Invalid inquiry text');
  return value.normalize('NFC').trim().replace(/\s+/g, ' ');
}

function optionalText(value, max) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !value.trim()) return null;
  return text(value, max);
}

function detailsFor(action, input, { requireSubmissionAcceptance = false } = {}) {
  if (action === 'inquiry') {
    const d = object(input, ['fullName', 'email', 'organization', 'locale', 'summary', 'inquiryType', 'submissionAccepted']);
    const email = text(d.email, 254).toLowerCase();
    if (!/^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(email)) throw badRequest('Invalid email address');
    if (!TYPES.includes(d.inquiryType)) throw badRequest('Invalid inquiry type');
    const locale = d.locale === undefined ? 'en' : d.locale;
    if (!['en', 'fr'].includes(locale)) throw badRequest('Invalid inquiry language');
    if (d.submissionAccepted !== undefined && typeof d.submissionAccepted !== 'boolean') throw badRequest('Invalid inquiry submission authorization');
    if (requireSubmissionAcceptance && d.submissionAccepted !== true) throw badRequest('Submitting the inquiry requires affirmative authorization');
    return {
      fullName: text(d.fullName, 120), email, organization: optionalText(d.organization, 160), locale,
      summary: text(d.summary, 1200), inquiryType: d.inquiryType
    };
  }
  if (action === 'booking') {
    const d = object(input, ['fullName', 'email', 'organization', 'locale', 'startUtc', 'endUtc']);
    const email = text(d.email, 254).toLowerCase();
    if (!/^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(email)) throw badRequest('Invalid email address');
    const locale = d.locale === undefined ? 'en' : d.locale;
    if (!['en', 'fr'].includes(locale)) throw badRequest('Invalid inquiry language');
    if (!Number.isSafeInteger(d.startUtc) || !Number.isSafeInteger(d.endUtc)) throw badRequest('Invalid time');
    return {
      fullName: text(d.fullName, 120), email, organization: optionalText(d.organization, 160), locale,
      startUtc: d.startUtc, endUtc: d.endUtc
    };
  }
  const d = object(input, action === 'reschedule' ? ['appointmentId', 'revision', 'startUtc', 'endUtc'] : ['appointmentId', 'revision']);
  const target = d.appointmentId;
  if (typeof target !== 'string' || !ID.test(target)) throw badRequest('Invalid reference');
  if (!Number.isSafeInteger(d.revision) || d.revision < 0) throw badRequest('Invalid appointment revision');
  if (action !== 'cancel' && (!Number.isSafeInteger(d.startUtc) || !Number.isSafeInteger(d.endUtc))) throw badRequest('Invalid time');
  return { appointmentId: target, revision: d.revision, ...(action === 'reschedule' ? { startUtc: d.startUtc, endUtc: d.endUtc } : {}) };
}

const bookingView = (row) => ({ id: row.id, startUtc: row.start_utc, endUtc: row.end_utc, timezone: row.timezone, revision: row.revision, status: row.change_pending ? 'change_pending' : row.status, meetLink: row.change_pending || row.status !== 'confirmed' ? null : meetLink(row.meet_link) });

export function createCrmService({ db, config, google, clock = Date.now }) {
  const store = receptionistDb(db.raw);
  function requireWrites(capability) {
    if (!config.crmWritesEnabled || !productionCapabilityEnabled(config, capability)) throw forbidden('Receptionist actions are disabled');
  }
  async function requireSession(owner, session, recoveryAppointmentId = null) {
    if (typeof session !== 'string' || !ID.test(session)) throw forbidden('A current, owned session is required');
    const current = await db.getSessionForOwner(session, owner, clock());
    if (!current) throw forbidden('A current, owned session is required');
    if (recoveryAppointmentId) {
      const recovery = await db.raw.prepare(`SELECT 1 FROM appointment_recovery_capabilities
        WHERE session_id=? AND owner_hash=? AND appointment_id=? AND expires_at>? AND revoked_at IS NULL LIMIT 1`)
        .bind(session, owner, recoveryAppointmentId, clock()).first();
      if (!recovery || current.state?.recovery !== true) throw forbidden('A valid appointment recovery capability is required');
      return;
    }
    if (!sessionHasCurrentConsent(current) && !sessionHasCurrentContactConsent(current)) {
      throw forbidden('A current, owned session is required');
    }
  }
  function parse(body, executing) {
    const input = object(body, ['sessionId', 'action', 'requestKey', 'details', ...(executing ? ['confirmationToken'] : [])]);
    if (!ACTIONS.includes(input.action) || typeof input.requestKey !== 'string' || !ID.test(input.requestKey)) throw badRequest('Invalid action or request key');
    if (executing && (typeof input.confirmationToken !== 'string' || !TOKEN.test(input.confirmationToken))) throw forbidden('Confirmation required');
    return { ...input, details: detailsFor(input.action, input.details, { requireSubmissionAcceptance: executing && input.action === 'inquiry' }) };
  }
  async function lookup(owner, action, d) {
    if (action === 'inquiry') return {};
    if (action === 'booking') return {};
    const booking = await db.getBookingForOwner(d.appointmentId, owner);
    if (!booking) throw notFound('Appointment not found');
    return { booking, inquiry: booking.inquiry_id, contactId: booking.contact_id };
  }
  async function prepare({ owner, body, recoveryAppointmentId = null }) {
    const { sessionId, action, requestKey, details } = parse(body, false);
    requireWrites(action === 'inquiry' ? 'inquiries' : action === 'booking' ? 'booking' : 'changes');
    if (recoveryAppointmentId && (!['reschedule', 'cancel'].includes(action) || details.appointmentId !== recoveryAppointmentId)) throw forbidden('Recovery is limited to its verified appointment');
    await requireSession(owner, sessionId, recoveryAppointmentId);
    const capabilities = await readFlags(db);
    const capability = action === 'inquiry' ? 'receptionist_inquiries_enabled' : action === 'booking' ? 'receptionist_booking_enabled' : 'receptionist_changes_enabled';
    if (!capabilities[capability]) throw unavailable('This receptionist action is disabled');
    if ((action === 'booking' || action === 'reschedule') && !capabilities.receptionist_availability_enabled) throw unavailable('Calendar availability is disabled');
    const { booking } = await lookup(owner, action, details);
    const linkedContactId = booking?.contact_id || null;
    if (linkedContactId && await isContactErasureSuppressed(db.raw, linkedContactId)) throw forbidden('This record is under privacy review');
    const policy = await readPolicy(db);
    if (details.startUtc !== undefined) validateSlot(details.startUtc, details.endUtc, policy, clock());
    if (booking && (!policy.selfService || booking.status !== 'confirmed' || booking.revision !== details.revision || booking.start_utc <= clock())) throw conflict('Appointment cannot be changed');
    const token = [...crypto.getRandomValues(new Uint8Array(32))].map((v) => v.toString(16).padStart(2, '0')).join('');
    const expiresAt = clock() + CONFIRMATION_TTL_MS;
    await store.issue({ token: await sha256Hex(token), owner, session: sessionId, action, key: requestKey, hash: await confirmationDigest(details, policy), expires: expiresAt });
    const prepared = { confirmationToken: token, expiresAt, action, requestKey, details, ...(booking ? { appointment: bookingView(booking) } : {}), ...(details.startUtc !== undefined ? { timezone: policy.timezone, durationMinutes: policy.durationMinutes, meet: action === 'booking' ? policy.meet : Boolean(booking?.meet_link) } : {}) };
    return prepared;
  }

  async function freeBusy(from, to) {
    if (!google?.configured || !google.calendar) throw unavailable('Calendar availability cannot be verified');
    if (!(await readFlags(db)).receptionist_availability_enabled) throw unavailable('Calendar availability is disabled');
    if (google.calendarAuthorized && !(await google.calendarAuthorized())) throw unavailable('Calendar permission is incomplete');
    try {
      const blocks = await google.calendar.freeBusy(iso(from), iso(to));
      if (!Array.isArray(blocks)) throw new Error();
      return blocks.map((block) => {
        const startUtc = Date.parse(block.start);
        const endUtc = Date.parse(block.end);
        if (!Number.isFinite(startUtc) || !Number.isFinite(endUtc) || endUtc <= startUtc) throw new Error();
        return { startUtc, endUtc };
      });
    } catch { throw unavailable('Calendar availability cannot be verified'); }
  }
  async function availability({ fromUtc, toUtc }) {
    requireWrites('availability');
    if (!(await readFlags(db)).receptionist_availability_enabled) throw unavailable('Calendar availability is disabled');
    const now = clock();
    const policy = await readPolicy(db);
    if (!Number.isSafeInteger(fromUtc) || !Number.isSafeInteger(toUtc) || fromUtc < now || toUtc <= fromUtc || toUtc > now + policy.horizonDays * DAY) throw badRequest('Invalid availability window');
    const buffer = policy.bufferMinutes * 60_000;
    const busy = [...(await store.busy(fromUtc - buffer, toUtc + buffer, now)).results.map((r) => ({ startUtc: r.start_utc - Math.max(buffer, r.buffer_ms), endUtc: r.end_utc + Math.max(buffer, r.buffer_ms) })), ...(await freeBusy(fromUtc - buffer, toUtc + buffer)).map((r) => ({ startUtc: r.startUtc - buffer, endUtc: r.endUtc + buffer }))];
    const slots = [];
    // Convert local opening-hour slots to zero, one (DST gap), or two (DST fold)
    // UTC instants. Private event data never leaves the FreeBusy projection.
    for (const start of candidateStarts(fromUtc, toUtc, policy)) {
      try { validateSlot(start, start + policy.durationMinutes * 60_000, policy, now); } catch { continue; }
      const end = start + policy.durationMinutes * 60_000;
      if (busy.some((item) => item.startUtc < end && item.endUtc > start)) continue;
      const local = localSlot(start, policy.timezone);
      const localEnd = localSlot(end, policy.timezone);
      slots.push({ startUtc: start, endUtc: end, timezone: policy.timezone, localTime: `${local.date} ${local.time}`, localEndTime: `${localEnd.date} ${localEnd.time}`, utcOffset: local.offset, endUtcOffset: localEnd.offset });
    }
    return { timezone: policy.timezone, durationMinutes: policy.durationMinutes, meet: policy.meet, fromUtc, toUtc, suspended: policy.bookingSuspended, slots };
  }

  async function availabilityForLocalDate(localDate) {
    if (typeof localDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(localDate)) throw badRequest('Invalid local calendar date');
    const midnight = Date.parse(`${localDate}T00:00:00.000Z`);
    if (!Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== localDate) throw badRequest('Invalid local calendar date');
    const policy = await readPolicy(db);
    const now = clock();
    const horizonEnd = now + policy.horizonDays * DAY;
    // The +/-18/42 hour envelope covers all civil time zones and DST day lengths.
    // Candidate generation and filtering use the administrator's actual timezone.
    const fromUtc = Math.max(now, midnight - 18 * 3_600_000);
    const toUtc = Math.min(horizonEnd, midnight + 42 * 3_600_000);
    if (toUtc <= fromUtc) throw badRequest('Local date is outside the booking horizon');
    const result = await availability({ fromUtc, toUtc });
    return { ...result, slots: result.slots.filter((slot) => slot.localTime.startsWith(`${localDate} `)) };
  }

  async function selectAvailabilitySlot(startUtc) {
    const now = clock();
    if (!Number.isSafeInteger(startUtc) || startUtc < now) return null;
    const policy = await readPolicy(db);
    const horizonEnd = now + policy.horizonDays * DAY;
    if (startUtc >= horizonEnd) return null;
    const toUtc = Math.min(horizonEnd, startUtc + DAY);
    if (toUtc <= startUtc) return null;
    const current = await availability({ fromUtc: startUtc, toUtc });
    const selected = current.slots.find((slot) => slot.startUtc === startUtc);
    return selected ? { ...selected, durationMinutes: current.durationMinutes, meet: current.meet } : null;
  }

  function result(row) {
    if (row.state === 'done') return { status: 'done', ...(row.action === 'inquiry' ? { inquiryId: row.outcome } : { appointmentId: row.outcome }) };
    if (row.state === 'failed' || (row.state === 'held' && row.expires_at <= clock())) return { status: 'failed', reason: row.outcome || 'expired' };
    return { status: 'pending', confirmed: false };
  }

  function operationSummary(row) {
    return { operationId: row.id, action: row.action, status: row.state, createdAt: Number(row.created_at), lastCheckedAt: row.last_checked_at ? Number(row.last_checked_at) : null, attempts: Number(row.reconcile_attempts || 0), hasCalendarEvent: Boolean(row.calendar_event_id), startUtc: row.start_utc === null ? null : Number(row.start_utc), endUtc: row.end_utc === null ? null : Number(row.end_utc) };
  }

  async function uncertainOperations() {
    await store.recoverStaleApplying(clock(), APPLYING_STALE_MS);
    return (await store.listUncertain(50)).results.map(operationSummary);
  }

  async function reconcileOperation({ operationId }) {
    requireWrites('reconciliation');
    if (!(await readFlags(db)).google_writes_enabled || !productionCapabilityEnabled(config, 'calendar_writes')) throw unavailable('Calendar reconciliation is disabled with Google writes');
    if (!google?.configured || !google.calendar) throw unavailable('Calendar reconciliation is unavailable');
    await store.recoverStaleApplying(clock(), APPLYING_STALE_MS);
    const op = await store.getOperation(operationId);
    if (!op) throw notFound('Operation not found');
    if (op.contact_id && await isContactErasureApproved(db.raw, op.contact_id)) throw conflict('Resolve the privacy review before Calendar reconciliation');
    if (op.state !== 'uncertain') return { operation: operationSummary(op), result: result(op) };
    const noted = await store.noteReconcile(op.id, clock());
    if (noted.meta.changes !== 1) throw conflict('Reconciliation attempt limit reached or operation is changing');
    const linkedBooking = op.booking_id ? await db.getBookingForOwner(op.booking_id, op.owner_hash) : null;
    const eventId = op.calendar_event_id || (op.action === 'booking' ? op.id.replaceAll('-', '') : linkedBooking?.calendar_event_id);
    if (!eventId) return { operation: operationSummary(await store.getOperation(op.id)), result: { status: 'pending', reason: 'calendar_event_unavailable' } };
    const policy = await readPolicy(db);
    const find = async () => google.calendar.findEvent ? google.calendar.findEvent(eventId) : { found: true, event: await google.calendar.getEvent(eventId) };
    let located;
    try { located = await find(); } catch { return { operation: operationSummary(await store.getOperation(op.id)), result: { status: 'pending', reason: 'calendar_unavailable' } }; }

    if (op.action === 'booking' && !located.found) {
      try {
        let pendingDetails = {};
        try { pendingDetails = JSON.parse(op.booking_details || '{}'); } catch {}
        await google.calendar.createEvent({
          id: eventId, ...bookingEventContent(pendingDetails), start: iso(Number(op.start_utc)), end: iso(Number(op.end_utc)),
          timeZone: op.calendar_timezone || policy.timezone, withMeet: Boolean(op.meet_required)
        });
      } catch {
        // A duplicate-ID response means the first create may have succeeded;
        // subsequent lookup resolves it without creating a second event.
      }

      try { located = await find(); } catch { return { operation: operationSummary(await store.getOperation(op.id)), result: { status: 'pending', reason: 'calendar_unavailable' } }; }
    }

    if (op.action === 'booking' && located.found && located.event?.status === 'cancelled') {
      await store.markSettled(op.id, 'failed', 'calendar_event_cancelled', clock());
      return { operation: operationSummary(await store.getOperation(op.id)), result: { status: 'failed', reason: 'calendar_event_cancelled' } };
    }

    if (op.action === 'cancel') {
      if (located.found && located.event?.status !== 'cancelled') {
        try { await google.calendar.cancel(eventId, { strict: true, sendUpdates: config.google?.calendarInvitesEnabled ? 'all' : 'none' }); } catch {}
        try { located = await find(); } catch { return { operation: operationSummary(await store.getOperation(op.id)), result: { status: 'pending', reason: 'calendar_unavailable' } }; }
      }
      if (located.found && located.event?.status !== 'cancelled') return { operation: operationSummary(await store.getOperation(op.id)), result: { status: 'pending', reason: 'calendar_event_still_active' } };
    } else {
      const expectedStart = Number(op.start_utc);
      const expectedEnd = Number(op.end_utc);
      const matches = (event) => event?.status !== 'cancelled' && Date.parse(event?.start?.dateTime || event?.start?.date) === expectedStart && Date.parse(event?.end?.dateTime || event?.end?.date) === expectedEnd;
      if (op.action === 'reschedule' && located.found && !matches(located.event)) {
        const booking = await db.getBookingForOwner(op.booking_id, op.owner_hash);
        const original = booking && Date.parse(located.event?.start?.dateTime || located.event?.start?.date) === Number(booking.start_utc)
          && Date.parse(located.event?.end?.dateTime || located.event?.end?.date) === Number(booking.end_utc);
        if (original) {
          try { await google.calendar.reschedule(eventId, iso(expectedStart), iso(expectedEnd), op.calendar_timezone || policy.timezone, { sendUpdates: config.google?.calendarInvitesEnabled ? 'all' : 'none' }); } catch {}
          try { located = await find(); } catch { return { operation: operationSummary(await store.getOperation(op.id)), result: { status: 'pending', reason: 'calendar_unavailable' } }; }
        }
      }
      if (!located.found || !matches(located.event)) return { operation: operationSummary(await store.getOperation(op.id)), result: { status: 'pending', reason: 'calendar_state_unverified' } };
      let meet = meetLink(located.event.meetLink);
      if (op.meet_required && !meet) {
        // Three bounded status reads and the same conference request key make
        // repeated operator checks idempotent without inserting another event.
        for (let i = 0; i < 3 && !meet; i += 1) {
          if ((located.event.conferenceStatus === 'failure' || !located.event.conferenceStatus) && google.calendar.requestMeet) {
            try { await google.calendar.requestMeet(eventId, eventId); } catch {}
          }
          try { located = await find(); } catch { break; }
          meet = meetLink(located.event?.meetLink);
          if (located.event?.conferenceStatus === 'failure') break;
        }
        if (!meet) return { operation: operationSummary(await store.getOperation(op.id)), result: { status: 'pending', reason: 'meet_provisioning' } };
      }
    }

    let pendingBookingDetails = null;
    if (op.action === 'booking' && op.booking_details) {
      try { pendingBookingDetails = JSON.parse(op.booking_details); } catch {}
    }
    const contact = pendingBookingDetails && op.contact_id
      ? { id: op.contact_id, owner_hash: op.owner_hash, email: pendingBookingDetails.email }
      : op.contact_id ? await db.getContact(op.contact_id) : null;
    if (!contact || contact.owner_hash !== op.owner_hash) return { operation: operationSummary(await store.getOperation(op.id)), result: { status: 'pending', reason: 'contact_unavailable' } };
    const booking = op.booking_id ? await db.getBookingForOwner(op.booking_id, op.owner_hash) : null;
    const revision = (Number(booking?.revision) || 0) + 1;
    const meet = op.action === 'cancel' ? null : meetLink(located.event?.meetLink);
    const jobs = await notificationJobs({ action: op.action, operation: op, policy, inquiryId: op.inquiry_id, appointmentId: op.booking_id, revision, contact, visitorOptIn: true, consentGrantPending: Boolean(pendingBookingDetails) });
    await store.saveBooking({
      action: op.action, opId: op.id, id: op.booking_id, owner: op.owner_hash, inquiry: op.inquiry_id, contactId: op.contact_id,
      start: op.start_utc, end: op.end_utc, buffer: Number(booking?.buffer_ms) || policy.bufferMinutes * 60_000,
      timezone: op.calendar_timezone || booking?.timezone || policy.timezone, eventId, meet, now: clock(), jobs, fromState: 'uncertain', bookingDetails: pendingBookingDetails
    });
    return { operation: operationSummary(await store.getOperation(op.id)), result: { status: 'done', appointmentId: op.booking_id } };
  }

  async function status({ owner, body, recoveryAppointmentId = null }) {
    const { sessionId, requestKey } = object(body, ['sessionId', 'requestKey']);
    await requireSession(owner, sessionId, recoveryAppointmentId);
    if (typeof requestKey !== 'string' || !ID.test(requestKey)) throw badRequest('Invalid request key');
    const row = await store.op(owner, requestKey);
    if (!row) throw notFound('Operation not found');
    if (recoveryAppointmentId && (!['reschedule', 'cancel'].includes(row.action) || row.target_id !== recoveryAppointmentId)) throw notFound('Operation not found');
    return result(row);
  }

  async function revoke({ owner, body, recoveryAppointmentId = null }) {
    const input = object(body, ['sessionId', 'action', 'requestKey', 'confirmationToken']);
    if (!ACTIONS.includes(input.action) || typeof input.requestKey !== 'string' || !ID.test(input.requestKey)
      || typeof input.confirmationToken !== 'string' || !TOKEN.test(input.confirmationToken)) throw badRequest('Invalid confirmation reference');
    if (recoveryAppointmentId && (!['reschedule', 'cancel'].includes(input.action))) throw forbidden('Recovery is limited to its verified appointment');
    await requireSession(owner, input.sessionId, recoveryAppointmentId);
    const removed = await store.revoke({
      token: await sha256Hex(input.confirmationToken), owner, session: input.sessionId,
      action: input.action, key: input.requestKey, now: clock()
    });
    return { revoked: (removed.meta?.changes || 0) === 1 };
  }

  async function notificationJobs({ action, operation, policy, inquiryId = null, appointmentId = null, revision = null, contact = null, visitorOptIn = false, consentGrantPending = false }) {
    const internalKind = `${action}_internal`;
    const params = { inquiry: inquiryId, appointment: appointmentId, revision, maxAttempts: config.email.maxAttempts, now: clock() };
    const [controls, preferences] = await Promise.all([readFlags(db), readNotificationPreferences(db)]);
    const preference = { inquiry: 'inquiryImmediate', booking: 'bookingImmediate', reschedule: 'reschedulingImmediate', cancel: 'cancellationImmediate' }[action];
    let eligible = Boolean(controls.receptionist_transactional_emails_enabled && preferences[preference] && visitorOptIn && contact?.email);
    if (eligible && contact?.id && !consentGrantPending) eligible = Boolean(await db.raw.prepare("SELECT 1 FROM consent_current WHERE contact_id=? AND scope='transactional_email' AND status='granted' AND (expires_at IS NULL OR expires_at>?)").bind(contact.id, clock()).first());
    return [
      ...(controls.receptionist_owner_notifications_enabled && preferences[preference] && policy[INTERNAL[internalKind]] && config.email.internalTo ? [outbox(db.raw, { ...params, kind: internalKind, to: config.email.internalTo, key: `internal:${operation.id}` })] : []),
      ...(eligible ? [outbox(db.raw, { ...params, kind: NOTICES[action], to: contact.email, key: `visitor:${operation.id}` })] : []),
    ];
  }

  async function execute({ owner, body, flags, recoveryAppointmentId = null }) {
    const { sessionId, action, requestKey, details, confirmationToken } = parse(body, true);
    requireWrites(action === 'inquiry' ? 'inquiries' : action === 'booking' ? 'booking' : 'changes');
    if (recoveryAppointmentId && (!['reschedule', 'cancel'].includes(action) || details.appointmentId !== recoveryAppointmentId)) throw forbidden('Recovery is limited to its verified appointment');
    await requireSession(owner, sessionId, recoveryAppointmentId);
    const capabilities = await readFlags(db);
    const capability = action === 'inquiry' ? 'receptionist_inquiries_enabled' : action === 'booking' ? 'receptionist_booking_enabled' : 'receptionist_changes_enabled';
    if (!capabilities[capability]) throw unavailable('This receptionist action is disabled');
    if ((action === 'booking' || action === 'reschedule') && !capabilities.receptionist_availability_enabled) throw unavailable('Calendar availability is disabled');
    const { booking, inquiry, contactId } = await lookup(owner, action, details);
    if (contactId && await isContactErasureSuppressed(db.raw, contactId)) throw forbidden('This record is under privacy review');
    const policy = await readPolicy(db);
    if (booking && !policy.selfService) throw forbidden('Self-service is disabled');
    const start = details.startUtc ?? null;
    const end = details.endUtc ?? null;
    const buffer = policy.bufferMinutes * 60_000;
    const target = booking?.id || crypto.randomUUID();
    const plannedContactId = action === 'booking' ? crypto.randomUUID() : contactId;
    const plannedInquiryId = action === 'booking' ? crypto.randomUUID() : inquiry;
    const hash = await sha256Hex(JSON.stringify(details));
    const confirmationHash = await confirmationDigest(details, policy);
    const token = await sha256Hex(confirmationToken);
    const now = clock();
    const claimed = await store.claim({ token, owner, session: sessionId, action, key: requestKey, hash, confirmationHash, target, bookingId: target, contactId: plannedContactId, start, end, buffer, revision: details.revision, inquiry: plannedInquiryId, bookingDetails: action === 'booking' ? { fullName: details.fullName, email: details.email, organization: details.organization, locale: details.locale } : null, now });
    if (!claimed.valid) throw forbidden('Invalid, expired, or already used confirmation');
    if (!claimed.row || claimed.row.details_hash !== hash || claimed.row.action !== action) throw conflict('Operation conflicts with an existing request or appointment');
    if (!claimed.inserted) return { ...result(claimed.row), duplicate: true };
    const op = claimed.row;
    const operationContactId = op.contact_id || contactId;
    const operationInquiryId = op.inquiry_id || inquiry;
    let contact;
    try {
      if (booking && booking.revision !== details.revision) throw conflict('Appointment has changed');
      if (start !== null) validateSlot(start, end, policy, now);
      if (action !== 'inquiry' && (!capabilities.google_writes_enabled || !productionCapabilityEnabled(config, 'calendar_writes') || !google?.configured || !google.calendar || (booking && !booking.calendar_event_id))) throw unavailable('Calendar writes are disabled or unavailable');
      if (action !== 'inquiry' && google.calendarAuthorized && !(await google.calendarAuthorized())) throw unavailable('Calendar permission is incomplete');
      if (contactId) contact = await db.getContact(contactId);
       if (action !== 'inquiry' && action !== 'booking' && action !== 'cancel' && contact?.owner_hash !== owner) throw forbidden('Contact is unavailable');
      if (start !== null) {
        // FreeBusy does not identify events. If the previous event overlaps the
        // padded new slot, reject instead of subtracting a potentially merged block.
        // Recheck immediately before mutation. Google and D1 cannot participate
        // in one transaction; deterministic event IDs make create retries safe.
        const blocks = await freeBusy(start - buffer, end + buffer);
        if (blocks.some((b) => b.startUtc < end + buffer && b.endUtc > start - buffer)) throw conflict('That time is unavailable');
      }
      if ((await store.begin(op.id, clock(), action === 'booking' || action === 'cancel' ? null : contactId ?? null)).meta.changes !== 1) throw conflict('Reservation expired or required consent is no longer active');
    } catch (error) {
      await store.settle(op.id, 'failed', error.code || 'UNAVAILABLE', clock(), 'held');
      throw error;
    }
    if (action === 'inquiry') {
      const jobs = await notificationJobs({ action, operation: op, policy, inquiryId: target, visitorOptIn: true, contact: { email: details.email } });
      if ((await store.touchApplying(op.id, clock())).meta.changes !== 1) return result(await store.getOperation(op.id));
      await store.saveInquiry({ opId: op.id, owner, id: target, contactId: crypto.randomUUID(), details, consent: { store: true, contact: true, transactional_email: true, followup: false }, consentEvidence: { version: CONSENT_VERSION, action: 'submit_inquiry' }, now: clock(), jobs });
      return { status: 'done', inquiryId: target };
    }
    let calendarWriteStarted = false;
    try {
      let eventId = booking?.calendar_event_id;
      let meet = meetLink(booking?.meet_link);
      if (action === 'booking') {
        eventId = op.id.replaceAll('-', '');
        if ((await store.setEventId(op.id, eventId, policy.timezone, policy.meet, clock())).meta.changes !== 1) return result(await store.getOperation(op.id));
        const finalBlocks = await freeBusy(start - buffer, end + buffer);
        if (finalBlocks.some((b) => b.startUtc < end + buffer && b.endUtc > start - buffer)) throw conflict('That time is no longer available');
        if ((await store.touchApplying(op.id, clock())).meta.changes !== 1) return result(await store.getOperation(op.id));
        calendarWriteStarted = true;
        const event = await google.calendar.createEvent({ id: eventId, ...bookingEventContent(details), start: iso(start), end: iso(end), timeZone: policy.timezone, withMeet: policy.meet });
        meet = meetLink(event?.meetLink);
        if (event?.id !== eventId || Date.parse(event.start?.dateTime) !== start || Date.parse(event.end?.dateTime) !== end || (policy.meet && (!meet || event.conferenceStatus === 'pending'))) throw new Error();
      } else if (action === 'reschedule') {
        if ((await store.setEventId(op.id, eventId, policy.timezone, Boolean(booking?.meet_link), clock())).meta.changes !== 1) return result(await store.getOperation(op.id));
        const finalBlocks = await freeBusy(start - buffer, end + buffer);
        if (finalBlocks.some((b) => b.startUtc < end + buffer && b.endUtc > start - buffer)) throw conflict('That time is no longer available');
        if ((await store.touchApplying(op.id, clock())).meta.changes !== 1) return result(await store.getOperation(op.id));
        calendarWriteStarted = true;
        const event = await google.calendar.reschedule(eventId, iso(start), iso(end), policy.timezone, { sendUpdates: config.google?.calendarInvitesEnabled ? 'all' : 'none' });
        if (event?.id !== eventId || Date.parse(event.start?.dateTime) !== start || Date.parse(event.end?.dateTime) !== end) throw new Error();
      } else {
        if ((await store.setEventId(op.id, eventId, policy.timezone, Boolean(booking?.meet_link), clock())).meta.changes !== 1) return result(await store.getOperation(op.id));
        if ((await store.touchApplying(op.id, clock())).meta.changes !== 1) return result(await store.getOperation(op.id));
        calendarWriteStarted = true;
        if (await google.calendar.cancel(eventId, { strict: true, sendUpdates: config.google?.calendarInvitesEnabled ? 'all' : 'none' }) !== true) throw new Error();
      }
      const bookingContact = action === 'booking'
        ? { id: operationContactId, owner_hash: owner, email: details.email }
        : contact;
      const jobs = await notificationJobs({ action, operation: op, policy, inquiryId: operationInquiryId, appointmentId: target, revision: (booking?.revision ?? 0) + 1, contact: bookingContact, visitorOptIn: true, consentGrantPending: action === 'booking' });
      if ((await store.touchApplying(op.id, clock())).meta.changes !== 1) return { status: 'pending', confirmed: false };
      await store.saveBooking({ action, opId: op.id, id: target, owner, inquiry: operationInquiryId, contactId: operationContactId, start, end, buffer, timezone: policy.timezone, eventId, meet, now: clock(), jobs, bookingDetails: action === 'booking' ? details : null });
      return { status: 'done', appointmentId: target };
    } catch (error) {
      if (!calendarWriteStarted) {
        await store.settle(op.id, 'failed', error?.code || 'CALENDAR_PRECHECK_FAILED', clock(), 'applying');
        throw error;
      }
      await store.settle(op.id, 'uncertain', 'calendar_outcome_unknown', clock(), 'applying');
      return { status: 'pending', confirmed: false };
    }
  }

  async function withdraw({ owner, body }) {
    const { sessionId, contactId, scopes } = object(body, ['sessionId', 'contactId', 'scopes']);
    await requireSession(owner, sessionId);
    if (typeof contactId !== 'string' || !ID.test(contactId) || !Array.isArray(scopes) || !scopes.length || scopes.length > SCOPES.length || scopes.some((s) => !SCOPES.includes(s))) throw badRequest('Invalid consent withdrawal');
    if ((await db.getContact(contactId))?.owner_hash !== owner) throw notFound('Contact not found');
    await store.withdraw({ owner, contactId, scopes: [...new Set(scopes)], now: clock() });
    return { ok: true };
  }

  async function recoveryCapability(capability) {
    if (!config.crmWritesEnabled || !config.email.sendEnabled || !productionCapabilityEnabled(config, 'appointment_recovery') || !productionCapabilityEnabled(config, 'transactional_email')) throw forbidden('Appointment recovery is disabled');
    const flags = await readFlags(db);
    const policy = await readPolicy(db);
    if (!flags.receptionist_appointment_recovery_enabled || !flags.receptionist_changes_enabled || !policy.selfService) {
      throw forbidden('Appointment recovery is disabled');
    }
    if (typeof capability !== 'string' || !TOKEN.test(capability)) throw forbidden('A valid appointment recovery capability is required');
    const tokenHash = await sha256Hex(capability);
    const row = await db.raw.prepare(`SELECT cap.token_hash,cap.appointment_id,cap.owner_hash,cap.session_id,cap.expires_at,b.contact_id
      FROM appointment_recovery_capabilities cap JOIN bookings b ON b.id=cap.appointment_id
      WHERE cap.token_hash=? AND cap.expires_at>? AND cap.revoked_at IS NULL
        AND (SELECT COUNT(*) FROM consent_current cc WHERE cc.contact_id=b.contact_id
          AND cc.scope IN ('store','contact','transactional_email') AND cc.status='granted'
          AND (cc.expires_at IS NULL OR cc.expires_at>?))=3`)
      .bind(tokenHash, clock(), clock()).first();
    if (!row) throw forbidden('A valid appointment recovery capability is required');
    if (await isContactErasureSuppressed(db.raw, row.contact_id)) throw forbidden('Appointment recovery is unavailable');
    return row;
  }

  async function recoveredAppointment({ capability }) {
    const recovery = await recoveryCapability(capability);
    const booking = await db.getBookingForOwner(recovery.appointment_id, recovery.owner_hash);
    if (!booking) throw notFound('Appointment not found');
    return bookingView(booking);
  }

  async function prepareRecovered({ capability, action, requestKey, details }) {
    const recovery = await recoveryCapability(capability);
    if (!['reschedule', 'cancel'].includes(action) || details?.appointmentId !== recovery.appointment_id) throw forbidden('Recovery is limited to its verified appointment');
    return prepare({
      owner: recovery.owner_hash,
      recoveryAppointmentId: recovery.appointment_id,
      body: { sessionId: recovery.session_id, action, requestKey, details }
    });
  }

  async function executeRecovered({ capability, action, requestKey, details, confirmationToken }) {
    const recovery = await recoveryCapability(capability);
    if (!['reschedule', 'cancel'].includes(action) || details?.appointmentId !== recovery.appointment_id) throw forbidden('Recovery is limited to its verified appointment');
    return execute({
      owner: recovery.owner_hash,
      recoveryAppointmentId: recovery.appointment_id,
      body: { sessionId: recovery.session_id, action, requestKey, details, confirmationToken }
    });
  }

  async function recoveredStatus({ capability, requestKey }) {
    const recovery = await recoveryCapability(capability);
    return status({
      owner: recovery.owner_hash,
      recoveryAppointmentId: recovery.appointment_id,
      body: { sessionId: recovery.session_id, requestKey }
    });
  }

  async function revokeRecovered({ capability, action, requestKey, confirmationToken }) {
    const recovery = await recoveryCapability(capability);
    if (!['reschedule', 'cancel'].includes(action)) throw forbidden('Recovery is limited to its verified appointment');
    return revoke({
      owner: recovery.owner_hash,
      recoveryAppointmentId: recovery.appointment_id,
      body: { sessionId: recovery.session_id, action, requestKey, confirmationToken }
    });
  }

  return { prepare, execute, status, revoke, withdraw, availability, availabilityForLocalDate, selectAvailabilitySlot, uncertainOperations, reconcileOperation, cleanup: () => store.cleanup(clock(), APPLYING_STALE_MS),
    recoveredAppointment, prepareRecovered, executeRecovered, recoveredStatus, revokeRecovered,
    listInquiries: async (owner) => (await db.listInquiries({ ownerHash: owner })).map((r) => ({ id: r.id, contactId: r.contact_id, type: r.inquiry_type, status: r.status })),
    listAppointments: async (owner) => (await db.listBookingsForOwner(owner)).map(bookingView) };
}
