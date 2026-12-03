import { receptionistDb } from '../db/receptionist.js';
import { sha256Hex } from '../auth/secure.js';
import { badRequest, conflict, forbidden, notFound, unavailable } from '../http/errors.js';
import { sessionHasCurrentConsent } from '../privacy/consent.js';
import { DAY, SCOPES, object, readPolicy, validateSlot } from './receptionist-policy.js';
import { INTERNAL, NOTICES, outbox } from '../integrations/email/receptionist.js';

const ACTIONS = ['inquiry', 'booking', 'reschedule', 'cancel'];
const TYPES = ['general', 'consulting', 'recruitment', 'partnership', 'media', 'other'];
const ID = /^[a-z0-9_-]{8,80}$/i;
const TOKEN = /^[a-f0-9]{64}$/;
const iso = (time) => new Date(time).toISOString();
const meetLink = (value) => typeof value === 'string' && /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/.test(value) ? value : null;
const confirmationDigest = (details, policy) => sha256Hex(JSON.stringify([details, ...(details.startUtc === undefined ? [] : [policy.timezone, policy.meet, policy.durationMinutes, policy.weekdays, policy.opens, policy.closes, policy.noticeHours, policy.bufferMinutes, policy.horizonDays])]));

function text(value, max) {
  if (typeof value !== 'string' || value.length > max || !value.trim() || /[\p{Cc}\p{Cf}]/u.test(value)) throw badRequest('Invalid inquiry text');
  return value.normalize('NFC').trim().replace(/\s+/g, ' ');
}

function detailsFor(action, input) {
  if (action === 'inquiry') {
    const d = object(input, ['fullName', 'email', 'summary', 'inquiryType', 'consent']);
    const email = text(d.email, 254).toLowerCase();
    if (!/^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(email)) throw badRequest('Invalid email address');
    if (!TYPES.includes(d.inquiryType)) throw badRequest('Invalid inquiry type');
    const consent = object(d.consent, SCOPES);
    if (SCOPES.some((s) => typeof consent[s] !== 'boolean') || !consent.store || !consent.contact) throw badRequest('Provide separate consent choices; storage and contact are required for an inquiry');
    return { fullName: text(d.fullName, 120), email, summary: text(d.summary, 1200), inquiryType: d.inquiryType, consent: Object.fromEntries(SCOPES.map((s) => [s, consent[s]])) };
  }
  const d = object(input, action === 'booking' ? ['inquiryId', 'startUtc', 'endUtc'] : action === 'reschedule' ? ['appointmentId', 'revision', 'startUtc', 'endUtc'] : ['appointmentId', 'revision']);
  const target = action === 'booking' ? d.inquiryId : d.appointmentId;
  if (typeof target !== 'string' || !ID.test(target)) throw badRequest('Invalid reference');
  if (action !== 'booking' && (!Number.isSafeInteger(d.revision) || d.revision < 0)) throw badRequest('Invalid appointment revision');
  if (action !== 'cancel' && (!Number.isSafeInteger(d.startUtc) || !Number.isSafeInteger(d.endUtc))) throw badRequest('Invalid time');
  if (action === 'booking') return { inquiryId: target, startUtc: d.startUtc, endUtc: d.endUtc };
  return { appointmentId: target, revision: d.revision, ...(action === 'reschedule' ? { startUtc: d.startUtc, endUtc: d.endUtc } : {}) };
}

const bookingView = (row) => ({ id: row.id, inquiryId: row.inquiry_id, startUtc: row.start_utc, endUtc: row.end_utc, timezone: row.timezone, revision: row.revision, status: row.change_pending ? 'change_pending' : row.status, meetLink: row.change_pending || row.status !== 'confirmed' ? null : meetLink(row.meet_link) });

export function createCrmService({ db, config, google, clock = Date.now }) {
  const store = receptionistDb(db.raw);
  function requireWrites() {
    if (!config.crmWritesEnabled || config.appEnv === 'production') throw forbidden('Receptionist actions are disabled');
  }
  async function requireSession(owner, session) {
    if (typeof session !== 'string' || !ID.test(session) || !sessionHasCurrentConsent(await db.getSessionForOwner(session, owner, clock()))) throw forbidden('A current, owned session is required');
  }
  function parse(body, executing) {
    const input = object(body, ['sessionId', 'action', 'requestKey', 'details', ...(executing ? ['confirmationToken'] : [])]);
    if (!ACTIONS.includes(input.action) || typeof input.requestKey !== 'string' || !ID.test(input.requestKey)) throw badRequest('Invalid action or request key');
    if (executing && (typeof input.confirmationToken !== 'string' || !TOKEN.test(input.confirmationToken))) throw forbidden('Confirmation required');
    return { ...input, details: detailsFor(input.action, input.details) };
  }
  async function lookup(owner, action, d) {
    if (action === 'inquiry') return {};
    if (action === 'booking') {
      const inquiry = await db.getInquiry(d.inquiryId);
      if (inquiry?.owner_hash !== owner) throw notFound('Inquiry not found');
      return { inquiry: inquiry.id, contactId: inquiry.contact_id };
    }
    const booking = await db.getBookingForOwner(d.appointmentId, owner);
    if (!booking) throw notFound('Appointment not found');
    return { booking, inquiry: booking.inquiry_id, contactId: booking.contact_id };
  }
  async function prepare({ owner, body }) {
    requireWrites();
    const { sessionId, action, requestKey, details } = parse(body, false);
    await requireSession(owner, sessionId);
    const { booking } = await lookup(owner, action, details);
    const policy = await readPolicy(db);
    if (details.startUtc !== undefined) validateSlot(details.startUtc, details.endUtc, policy, clock());
    if (booking && (!policy.selfService || booking.status !== 'confirmed' || booking.revision !== details.revision || booking.start_utc <= clock())) throw conflict('Appointment cannot be changed');
    const token = [...crypto.getRandomValues(new Uint8Array(32))].map((v) => v.toString(16).padStart(2, '0')).join('');
    const expiresAt = clock() + 120_000;
    await store.issue({ token: await sha256Hex(token), owner, session: sessionId, action, key: requestKey, hash: await confirmationDigest(details, policy), expires: expiresAt });
    return { confirmationToken: token, expiresAt, action, requestKey, details, ...(booking ? { appointment: bookingView(booking) } : {}), ...(details.startUtc !== undefined ? { timezone: policy.timezone, meet: action === 'booking' ? policy.meet : Boolean(booking?.meet_link) } : {}) };
  }

  async function freeBusy(from, to) {
    if (!google?.configured || !google.calendar) throw unavailable('Calendar availability cannot be verified');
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
    requireWrites();
    const now = clock();
    const policy = await readPolicy(db);
    if (!Number.isSafeInteger(fromUtc) || !Number.isSafeInteger(toUtc) || fromUtc < now || toUtc <= fromUtc || toUtc > now + policy.horizonDays * DAY) throw badRequest('Invalid availability window');
    const buffer = policy.bufferMinutes * 60_000;
    const busy = [...(await store.busy(fromUtc - buffer, toUtc + buffer, now)).results.map((r) => ({ startUtc: r.start_utc - Math.max(buffer, r.buffer_ms), endUtc: r.end_utc + Math.max(buffer, r.buffer_ms) })), ...(await freeBusy(fromUtc - buffer, toUtc + buffer)).map((r) => ({ startUtc: r.startUtc - buffer, endUtc: r.endUtc + buffer }))];
    return { timezone: policy.timezone, fromUtc, toUtc, busy: busy.map((r) => ({ startUtc: Math.max(fromUtc, r.startUtc), endUtc: Math.min(toUtc, r.endUtc) })).filter((r) => r.startUtc < r.endUtc) };
  }

  function result(row) {
    if (row.state === 'done') return { status: 'done', ...(row.action === 'inquiry' ? { inquiryId: row.outcome } : { appointmentId: row.outcome }) };
    if (row.state === 'failed' || (row.state === 'held' && row.expires_at <= clock())) return { status: 'failed', reason: row.outcome || 'expired' };
    return { status: 'pending', confirmed: false };
  }

  async function status({ owner, body }) {
    const { sessionId, requestKey } = object(body, ['sessionId', 'requestKey']);
    await requireSession(owner, sessionId);
    if (typeof requestKey !== 'string' || !ID.test(requestKey)) throw badRequest('Invalid request key');
    const row = await store.op(owner, requestKey);
    if (!row) throw notFound('Operation not found');
    return result(row);
  }

  async function execute({ owner, body, flags }) {
    requireWrites();
    const { sessionId, action, requestKey, details, confirmationToken } = parse(body, true);
    await requireSession(owner, sessionId);
    const { booking, inquiry, contactId } = await lookup(owner, action, details);
    const policy = await readPolicy(db);
    if (booking && !policy.selfService) throw forbidden('Self-service is disabled');
    const start = details.startUtc ?? null;
    const end = details.endUtc ?? null;
    const buffer = policy.bufferMinutes * 60_000;
    const target = booking?.id || crypto.randomUUID();
    const hash = await sha256Hex(JSON.stringify(details));
    const confirmationHash = await confirmationDigest(details, policy);
    const token = await sha256Hex(confirmationToken);
    const now = clock();
    const claimed = await store.claim({ token, owner, session: sessionId, action, key: requestKey, hash, confirmationHash, target, start, end, buffer, revision: details.revision, inquiry, now });
    if (!claimed.valid) throw forbidden('Invalid, expired, or already used confirmation');
    if (!claimed.row || claimed.row.details_hash !== hash || claimed.row.action !== action) throw conflict('Operation conflicts with an existing request or appointment');
    if (!claimed.inserted) return { ...result(claimed.row), duplicate: true };
    const op = claimed.row;
    function jobs({ inquiryId, appointment = null, revision = null, address, optedIn }) {
      const internal = `${action}_internal`;
      const params = { inquiry: inquiryId, appointment, revision, maxAttempts: config.email.maxAttempts, now: clock() };
      return [
        ...(policy[INTERNAL[internal]] && config.email.internalTo ? [outbox(db.raw, { ...params, kind: internal, to: config.email.internalTo, key: `internal:${op.id}` })] : []),
        ...(optedIn && address && config.email.approvedVisitors?.includes(address) ? [outbox(db.raw, { ...params, kind: NOTICES[action], to: address, key: `visitor:${op.id}` })] : [])
      ];
    }
    let contact;
    try {
      if (booking && booking.revision !== details.revision) throw conflict('Appointment has changed');
      if (start !== null) validateSlot(start, end, policy, now);
      if (action !== 'inquiry' && (!flags?.google_writes_enabled || !google?.configured || !google.calendar || (booking && !booking.calendar_event_id))) throw unavailable('Calendar writes are disabled or unavailable');
      if (contactId) contact = await db.getContact(contactId);
      if (action !== 'inquiry' && action !== 'cancel' && contact?.owner_hash !== owner) throw forbidden('Contact is unavailable');
      if (start !== null) {
        // FreeBusy does not identify events. If the previous event overlaps the
        // padded new slot, reject instead of subtracting a potentially merged block.
        const blocks = await freeBusy(start - buffer, end + buffer);
        if (blocks.some((b) => b.startUtc < end + buffer && b.endUtc > start - buffer)) throw conflict('That time is unavailable');
      }
      if ((await store.begin(op.id, clock(), action === 'cancel' ? null : contactId ?? null)).meta.changes !== 1) throw conflict('Reservation expired or required consent is no longer active');
    } catch (error) {
      await store.settle(op.id, 'failed', error.code || 'UNAVAILABLE', clock(), 'held');
      throw error;
    }
    if (action === 'inquiry') {
      await store.saveInquiry({ opId: op.id, owner, id: target, contactId: crypto.randomUUID(), details, now: clock(), jobs: jobs({ inquiryId: target, address: details.email, optedIn: details.consent.transactional_email }) });
      return { status: 'done', inquiryId: target };
    }
    try {
      let eventId = booking?.calendar_event_id;
      let meet = meetLink(booking?.meet_link);
      if (action === 'booking') {
        eventId = op.id.replaceAll('-', '');
        const event = await google.calendar.createEvent({ id: eventId, summary: 'Nupa appointment', start: iso(start), end: iso(end), timeZone: policy.timezone, withMeet: policy.meet });
        meet = meetLink(event?.meetLink);
        if (event?.id !== eventId || Date.parse(event.start?.dateTime) !== start || Date.parse(event.end?.dateTime) !== end || (policy.meet && !meet)) throw new Error();
      } else if (action === 'reschedule') {
        const event = await google.calendar.reschedule(eventId, iso(start), iso(end), policy.timezone);
        if (event?.id !== eventId || Date.parse(event.start?.dateTime) !== start || Date.parse(event.end?.dateTime) !== end) throw new Error();
      } else if (await google.calendar.cancel(eventId, { strict: true }) !== true) throw new Error();
      await store.saveBooking({ action, opId: op.id, id: target, owner, inquiry, contactId, start, end, buffer, timezone: policy.timezone, eventId, meet, now: clock(), jobs: jobs({ inquiryId: inquiry, appointment: target, revision: (booking?.revision ?? 0) + 1, address: contact?.email, optedIn: contact && (await db.raw.prepare("SELECT 1 FROM consent_current WHERE contact_id=? AND scope='transactional_email' AND status='granted' AND (expires_at IS NULL OR expires_at>?)").bind(contact.id, clock()).first()) }) });
      return { status: 'done', appointmentId: target };
    } catch {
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

  return { prepare, execute, status, withdraw, availability, cleanup: () => store.cleanup(clock()),
    listInquiries: async (owner) => (await db.listInquiries({ ownerHash: owner })).map((r) => ({ id: r.id, contactId: r.contact_id, type: r.inquiry_type, status: r.status })),
    listAppointments: async (owner) => (await db.listBookingsForOwner(owner)).map(bookingView) };
}
