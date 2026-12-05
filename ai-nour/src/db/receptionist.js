import { CONSENT_VERSION } from '../privacy/consent.js';

export const HOLD_MS = 120_000;
export const APPLYING_STALE_MS = 5 * 60_000;
const activeOp = "(state IN ('applying','uncertain') OR (state='held' AND expires_at>?))";
const activeBooking = "status IN ('reserved','confirmed','calendar_pending')";

export function receptionistDb(d1) {
  const sql = (statement, ...values) => d1.prepare(statement).bind(...values);
  const op = (owner, key) => sql('SELECT * FROM crm_operations WHERE owner_hash=? AND request_key=?', owner, key).first();

  async function issue({ token, owner, session, action, key, hash, expires }) {
    await d1.batch([
      sql('DELETE FROM crm_confirmations WHERE owner_hash=? AND session_id=? AND action=? AND request_key=? AND claim_id IS NULL', owner, session, action, key),
      sql('INSERT INTO crm_confirmations(token_hash,owner_hash,session_id,action,request_key,details_hash,expires_at) VALUES(?,?,?,?,?,?,?)', token, owner, session, action, key, hash, expires)
    ]);
  }

  async function revoke({ token, owner, session, action, key, now }) {
    return sql('DELETE FROM crm_confirmations WHERE token_hash=? AND owner_hash=? AND session_id=? AND action=? AND request_key=? AND claim_id IS NULL AND expires_at>?', token, owner, session, action, key, now).run();
  }

  async function claim({ token, owner, session, action, key, hash, confirmationHash, target, bookingId, contactId, start, end, buffer, revision, inquiry, bookingDetails, now }) {
    const id = crypto.randomUUID();
    const guard = action === 'inquiry' ? `AND NOT EXISTS (SELECT 1 FROM crm_operations WHERE owner_hash=? AND action='inquiry' AND details_hash=? AND created_at>? AND state IN ('held','applying','done'))`
      : action === 'booking' ? `AND NOT EXISTS (SELECT 1 FROM bookings WHERE inquiry_id=? AND ${activeBooking} AND end_utc>?)
          AND NOT EXISTS (SELECT 1 FROM crm_operations WHERE action='booking' AND inquiry_id=? AND ${activeOp})`
        : `AND EXISTS (SELECT 1 FROM bookings WHERE id=? AND owner_hash=? AND revision=? AND status='confirmed' AND start_utc>?)
          AND NOT EXISTS (SELECT 1 FROM crm_operations WHERE target_id=? AND ${activeOp})`;
    const bindings = action === 'inquiry' ? [owner, hash, now - HOLD_MS] : action === 'booking' ? [inquiry, now, inquiry, now] : [target, owner, revision, now, target, now];
    const interval = start === null ? '' : `AND NOT EXISTS (SELECT 1 FROM bookings WHERE id<>? AND ${activeBooking}
          AND start_utc < ? + MAX(buffer_ms,?) AND end_utc > ? - MAX(buffer_ms,?))
        AND NOT EXISTS (SELECT 1 FROM crm_operations WHERE ${activeOp}
          AND start_utc < ? + MAX(buffer_ms,?) AND end_utc > ? - MAX(buffer_ms,?))`;
    const result = await d1.batch([
      sql(`UPDATE crm_confirmations SET claim_id=? WHERE token_hash=? AND owner_hash=? AND session_id=? AND action=? AND request_key=? AND details_hash=? AND claim_id IS NULL AND expires_at>?
           AND EXISTS (SELECT 1 FROM sessions WHERE id=? AND owner_hash=? AND expires_at>?)`, id, token, owner, session, action, key, confirmationHash, now, session, owner, now),
       sql(`INSERT INTO crm_operations(id,owner_hash,request_key,action,details_hash,target_id,state,start_utc,end_utc,buffer_ms,expires_at,created_at,booking_id,inquiry_id,contact_id,booking_details)
            SELECT ?,?,?,?,?,?,'held',?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM crm_confirmations WHERE token_hash=? AND claim_id=?)
            ${guard} ${interval} ON CONFLICT(owner_hash,request_key) DO NOTHING`, id, owner, key, action, hash, target, start, end, buffer, now + HOLD_MS, now, action === 'booking' ? bookingId : action === 'inquiry' ? null : target, inquiry || null, contactId || null, bookingDetails ? JSON.stringify(bookingDetails) : null, token, id, ...bindings,
         ...(start === null ? [] : [target, end, buffer, start, buffer, now, end, buffer, start, buffer]))
    ]);
    return { valid: result[0].meta.changes === 1, inserted: result[1].meta.changes === 1, row: await op(owner, key) };
  }

  const begin = (id, now, contactId) => sql(`UPDATE crm_operations SET state='applying',last_checked_at=? WHERE id=? AND state='held' AND expires_at>?
    AND (? IS NULL OR (SELECT COUNT(*) FROM consent_current WHERE contact_id=? AND scope IN ('store','contact') AND status='granted' AND (expires_at IS NULL OR expires_at>?))=2)`, now, id, now, contactId, contactId, now).run();
  const touchApplying = (id, now) => sql("UPDATE crm_operations SET last_checked_at=? WHERE id=? AND state='applying'", now, id).run();
  const settle = (id, state, outcome, now, from) => sql("UPDATE crm_operations SET state=?,outcome=?,finished_at=?,booking_details=CASE WHEN ? IN ('done','failed') THEN NULL ELSE booking_details END WHERE id=? AND state=?", state, outcome, now, state, id, from).run();

  async function saveInquiry({ opId, owner, id, contactId, details, consent, consentEvidence, now, jobs }) {
    const { fullName, email, organization, locale, summary, inquiryType } = details;
    const evidence = JSON.stringify({
      version: consentEvidence.version,
      action: consentEvidence.action,
      acceptedAt: now,
      locale
    });
    await d1.batch([
      sql(`INSERT INTO contacts(id,owner_hash,full_name,email,organization,locale,source,consent_status,created_at,updated_at) VALUES(?,?,?,?,?,?,'receptionist-v1.7','granted',?,?)`, contactId, owner, fullName, email, organization, locale, now, now),
      ...Object.entries(consent).filter(([, granted]) => granted).map(([scope]) => sql("INSERT INTO consents(id,contact_id,scope,status,captured_at,source,evidence) VALUES(?,?,?,'granted',?,'receptionist-v1.7',?)", crypto.randomUUID(), contactId, scope, now, evidence)),
      sql("INSERT INTO inquiries(id,owner_hash,contact_id,inquiry_type,summary,created_at,updated_at,source) VALUES(?,?,?,?,?,?,?,'receptionist-v1.7')", id, owner, contactId, inquiryType, summary, now, now),
      ...jobs, done(opId, id, now)
    ]);
  }

  const done = (id, outcome, now, from = 'applying') => sql("UPDATE crm_operations SET state='done',outcome=?,finished_at=?,last_checked_at=?,booking_details=NULL WHERE id=? AND state=?", outcome, now, now, id, from);
  const getOperation = (id) => sql('SELECT * FROM crm_operations WHERE id=?', id).first();
  const listUncertain = (limit = 50) => sql("SELECT id,action,state,created_at,finished_at,last_checked_at,reconcile_attempts,calendar_event_id FROM crm_operations WHERE state='uncertain' ORDER BY created_at LIMIT ?", limit).all();
  async function noteReconcile(id, now) {
    return sql("UPDATE crm_operations SET reconcile_attempts=reconcile_attempts+1,last_checked_at=? WHERE id=? AND state='uncertain' AND reconcile_attempts<20", now, id).run();
  }
  async function setEventId(id, eventId, timezone, meetRequired, now) {
    return sql("UPDATE crm_operations SET calendar_event_id=?,calendar_timezone=?,meet_required=?,last_checked_at=? WHERE id=? AND state='applying'", eventId, timezone, Number(meetRequired), now, id).run();
  }
  const markSettled = (id, state, outcome, now) => sql("UPDATE crm_operations SET state=?,outcome=?,finished_at=?,last_checked_at=?,booking_details=CASE WHEN ? IN ('done','failed') THEN NULL ELSE booking_details END WHERE id=? AND state='uncertain'", state, outcome, now, now, state, id).run();
  async function saveBooking({ action, opId, id, owner, inquiry, contactId, start, end, buffer, timezone, eventId, meet, now, jobs, fromState = 'applying', bookingDetails = null }) {
    const mutation = action === 'booking'
      ? sql(`INSERT INTO bookings(id,owner_hash,slot_key,start_utc,end_utc,status,calendar_event_id,meet_link,created_at,updated_at,inquiry_id,contact_id,timezone,buffer_ms,revision) VALUES(?,?,?,?,?,'confirmed',?,?,?,?,?,?,?,?,1)`, id, owner, `${start}-${end}`, start, end, eventId, meet, now, now, inquiry, contactId, timezone, buffer)
      : action === 'reschedule'
        ? sql('UPDATE bookings SET start_utc=?,end_utc=?,slot_key=?,timezone=?,buffer_ms=?,updated_at=?,revision=revision+1 WHERE id=? AND owner_hash=?', start, end, `${start}-${end}`, timezone, buffer, now, id, owner)
        : sql("UPDATE bookings SET status='cancelled',updated_at=?,revision=revision+1 WHERE id=? AND owner_hash=?", now, id, owner);
    const bookingRecords = action === 'booking' && bookingDetails ? (() => {
      const evidence = JSON.stringify({ version: CONSENT_VERSION, action: 'confirm_booking', acceptedAt: now, locale: bookingDetails.locale });
      return [
        sql("INSERT INTO contacts(id,owner_hash,full_name,email,organization,locale,source,consent_status,created_at,updated_at) VALUES(?,?,?,?,?,?,'receptionist-v1.7','granted',?,?)", contactId, owner, bookingDetails.fullName, bookingDetails.email, bookingDetails.organization, bookingDetails.locale, now, now),
        ...['store', 'contact', 'transactional_email'].map((scope) => sql("INSERT INTO consents(id,contact_id,scope,status,captured_at,source,evidence) VALUES(?,?,?,'granted',?,'receptionist-v1.7',?)", crypto.randomUUID(), contactId, scope, now, evidence)),
        sql("INSERT INTO inquiries(id,owner_hash,contact_id,inquiry_type,summary,created_at,updated_at,source) VALUES(?,?,?,'general','Meeting booking',?,?,'receptionist-v1.7')", inquiry, owner, contactId, now, now)
      ];
    })() : [];
    await d1.batch([
      ...bookingRecords,
      mutation,
      sql("UPDATE email_jobs SET status='cancelled',next_attempt_at=NULL,updated_at=? WHERE appointment_id=? AND status='queued'", now, id),
      sql("UPDATE email_jobs SET status='uncertain',uncertain_at=?,error='APPOINTMENT_CHANGED_DURING_SEND',next_attempt_at=NULL,updated_at=? WHERE appointment_id=? AND status='sending'", now, now, id),
      ...jobs,
      done(opId, id, now, fromState)
    ]);
  }

  const busy = (from, to, now) => sql(`SELECT start_utc,end_utc,buffer_ms FROM bookings WHERE ${activeBooking} AND start_utc-buffer_ms<? AND end_utc+buffer_ms>?
    UNION ALL SELECT start_utc,end_utc,buffer_ms FROM crm_operations WHERE ${activeOp} AND start_utc-buffer_ms<? AND end_utc+buffer_ms>?`, to, from, now, to, from).all();

  async function withdraw({ owner, contactId, scopes, now }) {
    const slots = scopes.map(() => '?').join(',');
    const results = await d1.batch([
      sql(`UPDATE consents SET status='withdrawn' WHERE contact_id=? AND scope IN (${slots}) AND status='granted' AND EXISTS (SELECT 1 FROM contacts WHERE id=? AND owner_hash=?)`, contactId, ...scopes, contactId, owner),
      sql(`UPDATE email_jobs SET status='cancelled',next_attempt_at=NULL,updated_at=? WHERE status='queued' AND kind NOT LIKE '%_internal' AND ?
         AND EXISTS (SELECT 1 FROM contacts WHERE id=? AND owner_hash=?)
         AND (inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?) OR appointment_id IN (SELECT id FROM bookings WHERE contact_id=?))`, now, Number(scopes.some((s) => s !== 'followup')), contactId, owner, contactId, contactId),
      sql(`UPDATE email_jobs SET status='uncertain',uncertain_at=?,error='CONSENT_CHANGED_DURING_SEND',next_attempt_at=NULL,updated_at=? WHERE status='sending' AND kind NOT LIKE '%_internal' AND ?
         AND EXISTS (SELECT 1 FROM contacts WHERE id=? AND owner_hash=?)
         AND (inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?) OR appointment_id IN (SELECT id FROM bookings WHERE contact_id=?))`, now, now, Number(scopes.some((s) => s !== 'followup')), contactId, owner, contactId, contactId)
    ]);
    return results[0].meta.changes;
  }

  const staleApplying = (now, staleMs) => sql(`UPDATE crm_operations SET
      state=CASE WHEN action='inquiry' THEN 'failed' ELSE 'uncertain' END,
      outcome='worker_interrupted',
      finished_at=CASE WHEN action='inquiry' THEN ? ELSE finished_at END,
      last_checked_at=?,
      booking_details=CASE WHEN action='inquiry' THEN NULL ELSE booking_details END
      WHERE state='applying' AND COALESCE(last_checked_at,created_at)<=?`, now, now, now - staleMs);
  const recoverStaleApplying = (now, staleMs = APPLYING_STALE_MS) => staleApplying(now, staleMs).run();

  async function cleanup(now, staleMs = APPLYING_STALE_MS) {
    await d1.batch([
      sql('DELETE FROM crm_confirmations WHERE expires_at<=?', now),
      sql("UPDATE crm_operations SET state='failed',outcome='expired',finished_at=?,booking_details=NULL WHERE state='held' AND expires_at<=?", now, now),
      staleApplying(now, staleMs)
    ]);
  }
  return { op, issue, revoke, claim, begin, touchApplying, settle, getOperation, listUncertain, noteReconcile, setEventId, markSettled, saveInquiry, saveBooking, busy, withdraw, recoverStaleApplying, cleanup };
}
