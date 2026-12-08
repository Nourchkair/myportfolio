import { sha256Hex } from '../auth/secure.js';
import { conflict, forbidden, notFound, badRequest } from '../http/errors.js';
import { productionCapabilityEnabled } from '../controls/receptionist-capabilities.js';

const REF = /^[a-z0-9_-]{8,80}$/i;
const RETENTION_KEYS = ['contactsAndInquiriesDays', 'appointmentsAfterEndDays', 'consentEvidenceDays', 'emailMetadataDays'];
const RETENTION_BATCH_SIZE = 100;
const ACTIVE_CASE_SQL = "status IN ('requested','approved','processing','partial')";
const ACTIVE_OPERATION_SQL = "(o.state IN ('applying','uncertain') OR (o.state='held' AND o.expires_at>?))";
export const RETENTION_DEFAULTS = Object.freeze({
  contactsAndInquiriesDays: 365,
  appointmentsAfterEndDays: 365,
  consentEvidenceDays: 730,
  emailMetadataDays: 30
});

function jsonObject(raw) {
  try { const value = JSON.parse(raw || '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; }
  catch { return {}; }
}

function validateRetention(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || Object.keys(input).some((key) => !RETENTION_KEYS.includes(key))
    || RETENTION_KEYS.some((key) => !Number.isInteger(input[key]) || input[key] < 30 || input[key] > 3650)) {
    throw badRequest('Provide all CRM retention periods from 30 to 3650 days');
  }
  return Object.fromEntries(RETENTION_KEYS.map((key) => [key, input[key]]));
}

export async function contactErasureHash(contactId) {
  return sha256Hex(`nupa-erased-subject-v1:${contactId}`);
}

export async function isContactErasureSuppressed(d1, contactId) {
  if (!contactId) return false;
  const subjectHash = await contactErasureHash(contactId);
  return Boolean(await d1.prepare("SELECT 1 FROM privacy_deletion_requests WHERE subject_hash=? AND status!='rejected' LIMIT 1").bind(subjectHash).first());
}

export async function isContactErasureApproved(d1, contactId) {
  if (!contactId) return false;
  const subjectHash = await contactErasureHash(contactId);
  return Boolean(await d1.prepare("SELECT 1 FROM privacy_deletion_requests WHERE subject_hash=? AND status IN ('approved','processing','partial') LIMIT 1").bind(subjectHash).first());
}

export function createPrivacyErasureService({ db, config, google, crmSheets, clock = Date.now }) {
  const d1 = db.raw;
  const now = () => clock();
  const activeCaseSql = ACTIVE_CASE_SQL;

  async function retentionPolicy() {
    const raw = await db.getControl('privacy_retention_schedule');
    const schedule = raw ? validateRetention(jsonObject(raw)) : null;
    const approval = jsonObject(await db.getControl('privacy_retention_approval'));
    const approved = Boolean(schedule && approval.approved === true && JSON.stringify(approval.schedule) === JSON.stringify(schedule));
    return {
      schedule,
      defaults: RETENTION_DEFAULTS,
      state: approved ? 'approved' : raw ? 'proposed_not_approved' : 'unset',
      approved,
      approvedAt: approved ? approval.approvedAt : null,
      storedInD1: Boolean(raw)
    };
  }

  async function proposeRetention(input) {
    const schedule = validateRetention(input);
    await db.setControl('privacy_retention_schedule', JSON.stringify(schedule), now());
    // A changed proposal invalidates an earlier approval.
    await db.setControl('privacy_retention_approval', JSON.stringify({ approved: false }), now());
    return retentionPolicy();
  }

  async function approveRetention({ confirmation }) {
    if (confirmation !== 'APPROVE_RETENTION_POLICY') throw badRequest('Explicit retention-policy approval is required');
    const current = await retentionPolicy();
    if (!current.schedule) throw conflict('Propose retention periods before approving a policy');
    const approvedAt = now();
    const approval = { approved: true, schedule: current.schedule, approvedAt };
    await db.setControl('privacy_retention_approval', JSON.stringify(approval), approvedAt);
    await db.audit({ actor: 'admin-token', action: 'privacy.retention.approve', detail: { schedule: current.schedule }, now: approvedAt });
    return retentionPolicy();
  }

  async function retentionStatus() {
    const value = jsonObject(await db.getControl('privacy_retention_last_run'));
    if (!Number.isSafeInteger(value.runAt)) return null;
    return {
      runAt: value.runAt,
      scope: 'nupa_database_only',
      deleted: Object.fromEntries(['consentEvidence', 'appointments', 'inquiries', 'contactsAnonymized', 'contactsDeleted', 'operations']
        .map((key) => [key, Number.isSafeInteger(value.deleted?.[key]) ? value.deleted[key] : 0]))
    };
  }

  async function runAutomaticRetention({ now: stamp = now(), limit = RETENTION_BATCH_SIZE } = {}) {
    const batchSize = Math.min(RETENTION_BATCH_SIZE, Math.max(1, Number(limit) || RETENTION_BATCH_SIZE));
    if (!config.privacyDeletionEnabled || !productionCapabilityEnabled(config, 'privacy_deletion')) {
      return { enabled: false, reason: 'environment_or_capability_disabled', scope: 'nupa_database_only' };
    }
    const policy = await retentionPolicy();
    if (!policy.approved) return { enabled: false, reason: 'retention_policy_not_approved', scope: 'nupa_database_only' };

    const contactCutoff = stamp - policy.schedule.contactsAndInquiriesDays * 86_400_000;
    const appointmentCutoff = stamp - policy.schedule.appointmentsAfterEndDays * 86_400_000;
    const consentCutoff = stamp - policy.schedule.consentEvidenceDays * 86_400_000;
    const activeOperation = ACTIVE_OPERATION_SQL;
    const bookingEligible = `(
      (b.status='confirmed' AND b.end_utc<=?) OR
      (b.status='cancelled' AND b.updated_at<=?)
    )`;
    const statements = [
      d1.prepare(`DELETE FROM consents WHERE id IN (
        SELECT c.id FROM consents c
        WHERE c.captured_at<?
          AND NOT EXISTS (SELECT 1 FROM privacy_deletion_requests p WHERE p.contact_id=c.contact_id AND ${activeCaseSql})
          AND NOT EXISTS (
            SELECT 1 FROM crm_operations o
            WHERE (
              o.contact_id=c.contact_id
              OR o.inquiry_id IN (SELECT i.id FROM inquiries i WHERE i.contact_id=c.contact_id)
              OR o.booking_id IN (
                SELECT b.id FROM bookings b
                WHERE b.contact_id=c.contact_id OR b.inquiry_id IN (
                  SELECT i.id FROM inquiries i WHERE i.contact_id=c.contact_id
                )
              )
              OR o.target_id IN (
                SELECT i.id FROM inquiries i WHERE i.contact_id=c.contact_id
                UNION SELECT b.id FROM bookings b
                  WHERE b.contact_id=c.contact_id OR b.inquiry_id IN (
                    SELECT i.id FROM inquiries i WHERE i.contact_id=c.contact_id
                  )
              )
            ) AND ${activeOperation}
          )
        ORDER BY c.captured_at,c.id
        LIMIT ?
      )`).bind(consentCutoff, stamp, batchSize),
      d1.prepare(`DELETE FROM bookings WHERE id IN (
        SELECT b.id FROM bookings b
        WHERE ${bookingEligible}
          AND NOT EXISTS (
            SELECT 1 FROM crm_operations o
            WHERE (o.booking_id=b.id OR o.target_id=b.id
              OR (b.inquiry_id IS NOT NULL AND o.inquiry_id=b.inquiry_id)
              OR (b.contact_id IS NOT NULL AND o.contact_id=b.contact_id))
              AND ${activeOperation}
          )
          AND NOT EXISTS (
            SELECT 1 FROM email_jobs e WHERE e.status IN ('queued','sending')
              AND (e.appointment_id=b.id OR (b.inquiry_id IS NOT NULL AND e.inquiry_id=b.inquiry_id))
          )
          AND NOT EXISTS (
            SELECT 1 FROM privacy_deletion_requests p
            WHERE p.contact_id=COALESCE(b.contact_id,(SELECT i.contact_id FROM inquiries i WHERE i.id=b.inquiry_id))
              AND ${activeCaseSql}
          )
        ORDER BY CASE WHEN b.status='cancelled' THEN b.updated_at ELSE b.end_utc END,b.id
        LIMIT ?
      )`).bind(appointmentCutoff, appointmentCutoff, stamp, batchSize),
      d1.prepare(`DELETE FROM inquiries WHERE id IN (
        SELECT i.id FROM inquiries i
        WHERE i.created_at<=?
          AND NOT EXISTS (
            SELECT 1 FROM bookings b
            WHERE b.inquiry_id=i.id OR (i.contact_id IS NOT NULL AND b.contact_id=i.contact_id)
          )
          AND NOT EXISTS (
            SELECT 1 FROM crm_operations o
            WHERE (o.inquiry_id=i.id OR o.target_id=i.id OR (i.contact_id IS NOT NULL AND o.contact_id=i.contact_id))
              AND ${activeOperation}
          )
          AND NOT EXISTS (
            SELECT 1 FROM email_jobs e
            WHERE e.status IN ('queued','sending')
              AND (e.inquiry_id=i.id OR e.appointment_id IN (
                SELECT b.id FROM bookings b WHERE b.inquiry_id=i.id OR (i.contact_id IS NOT NULL AND b.contact_id=i.contact_id)
              ))
          )
          AND NOT EXISTS (
            SELECT 1 FROM privacy_deletion_requests p
            WHERE p.contact_id=i.contact_id AND ${activeCaseSql}
          )
        ORDER BY i.created_at,i.id
        LIMIT ?
      )`).bind(contactCutoff, stamp, batchSize),
      d1.prepare(`UPDATE contacts SET
        owner_hash='',full_name='',email=NULL,phone=NULL,organization=NULL,role=NULL,locale='en',timezone=NULL,
        source='retention-consent-evidence',consent_status='none',updated_at=?
        WHERE id IN (
          SELECT c.id FROM contacts c
          WHERE c.created_at<=? AND c.source!='retention-consent-evidence'
            AND EXISTS (SELECT 1 FROM consents s WHERE s.contact_id=c.id)
            AND NOT EXISTS (SELECT 1 FROM inquiries i WHERE i.contact_id=c.id)
            AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.contact_id=c.id)
            AND NOT EXISTS (
              SELECT 1 FROM crm_operations o
              WHERE (
                o.contact_id=c.id
                OR o.inquiry_id IN (SELECT i.id FROM inquiries i WHERE i.contact_id=c.id)
                OR o.booking_id IN (
                  SELECT b.id FROM bookings b
                  WHERE b.contact_id=c.id OR b.inquiry_id IN (
                    SELECT i.id FROM inquiries i WHERE i.contact_id=c.id
                  )
                )
                OR o.target_id IN (
                  SELECT i.id FROM inquiries i WHERE i.contact_id=c.id
                  UNION SELECT b.id FROM bookings b
                    WHERE b.contact_id=c.id OR b.inquiry_id IN (
                      SELECT i.id FROM inquiries i WHERE i.contact_id=c.id
                    )
                )
              ) AND ${activeOperation}
            )
            AND NOT EXISTS (SELECT 1 FROM privacy_deletion_requests p WHERE p.contact_id=c.id AND ${activeCaseSql})
          ORDER BY c.created_at,c.id
          LIMIT ?
        )`).bind(stamp, contactCutoff, stamp, batchSize),
      d1.prepare(`DELETE FROM contacts WHERE id IN (
        SELECT c.id FROM contacts c
        WHERE c.created_at<=?
          AND NOT EXISTS (SELECT 1 FROM inquiries i WHERE i.contact_id=c.id)
          AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.contact_id=c.id)
          AND NOT EXISTS (SELECT 1 FROM consents s WHERE s.contact_id=c.id)
          AND NOT EXISTS (
            SELECT 1 FROM crm_operations o
            WHERE (
              o.contact_id=c.id
              OR o.inquiry_id IN (SELECT i.id FROM inquiries i WHERE i.contact_id=c.id)
              OR o.booking_id IN (
                SELECT b.id FROM bookings b
                WHERE b.contact_id=c.id OR b.inquiry_id IN (
                  SELECT i.id FROM inquiries i WHERE i.contact_id=c.id
                )
              )
              OR o.target_id IN (
                SELECT i.id FROM inquiries i WHERE i.contact_id=c.id
                UNION SELECT b.id FROM bookings b
                  WHERE b.contact_id=c.id OR b.inquiry_id IN (
                    SELECT i.id FROM inquiries i WHERE i.contact_id=c.id
                  )
              )
            ) AND ${activeOperation}
          )
          AND NOT EXISTS (SELECT 1 FROM privacy_deletion_requests p WHERE p.contact_id=c.id AND ${activeCaseSql})
        ORDER BY c.created_at,c.id
        LIMIT ?
      )`).bind(contactCutoff, stamp, batchSize),
      d1.prepare(`DELETE FROM crm_operations WHERE id IN (
        SELECT o.id FROM crm_operations o
        WHERE o.created_at<=?
          AND NOT ${activeOperation}
          AND (
            (o.booking_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.id=o.booking_id))
            OR (o.inquiry_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM inquiries i WHERE i.id=o.inquiry_id))
            OR (o.action IN ('booking','reschedule','cancel') AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.id=o.target_id))
            OR (o.action='inquiry' AND NOT EXISTS (SELECT 1 FROM inquiries i WHERE i.id=o.target_id))
            OR (o.contact_id IS NOT NULL AND (
              NOT EXISTS (SELECT 1 FROM contacts c WHERE c.id=o.contact_id)
              OR EXISTS (SELECT 1 FROM contacts c WHERE c.id=o.contact_id AND c.source='retention-consent-evidence')
            ))
          )
        ORDER BY o.created_at,o.id
        LIMIT ?
      )`).bind(contactCutoff, stamp, batchSize)
    ];
    const results = await d1.batch(statements);
    const deleted = {
      consentEvidence: Number(results[0]?.meta?.changes || 0),
      appointments: Number(results[1]?.meta?.changes || 0),
      inquiries: Number(results[2]?.meta?.changes || 0),
      contactsAnonymized: Number(results[3]?.meta?.changes || 0),
      contactsDeleted: Number(results[4]?.meta?.changes || 0),
      operations: Number(results[5]?.meta?.changes || 0)
    };
    const report = { runAt: stamp, scope: 'nupa_database_only', schedule: policy.schedule, deleted };
    await db.setControl('privacy_retention_last_run', JSON.stringify(report), stamp);
    return { enabled: true, ...report };
  }

  async function isSuppressed(contactId) {
    if (!contactId) return false;
    return isContactErasureSuppressed(d1, contactId);
  }

  async function requestDeletion({ owner, sessionId, contactId, requestKey }) {
    if (!REF.test(String(contactId || '')) || !REF.test(String(requestKey || '')) || typeof sessionId !== 'string' || !REF.test(sessionId)) {
      throw badRequest('A valid session, contact, and request reference are required');
    }
    const keyHash = await sha256Hex(`nupa-erasure-request-v1:${owner}:${requestKey}`);
    const subjectHash = await contactErasureHash(contactId);
    const existing = await d1.prepare('SELECT id,status,subject_hash,session_id FROM privacy_deletion_requests WHERE request_key_hash=?')
      .bind(keyHash).first();
    if (existing) {
      if (existing.subject_hash !== subjectHash || (existing.session_id && existing.session_id !== sessionId)) throw conflict('Request reference was already used');
      return { requestId: existing.id, status: existing.status, duplicate: true };
    }
    const session = await db.getSessionForOwner(sessionId, owner, now());
    const contact = await db.getContact(contactId);
    if (!session || !contact || contact.owner_hash !== owner) throw notFound('Record not found');
    const active = await d1.prepare(`SELECT id,status FROM privacy_deletion_requests WHERE contact_id=? AND ${activeCaseSql} LIMIT 1`).bind(contactId).first();
    if (active) return { requestId: active.id, status: active.status, duplicate: true };
    const id = crypto.randomUUID();
    const createdAt = now();
    const inserted = await d1.batch([
      d1.prepare(`INSERT INTO privacy_deletion_requests(id,contact_id,subject_hash,owner_hash,session_id,request_key_hash,source,status,created_at,updated_at)
        VALUES(?,?,?,?,?,?,'owner','requested',?,?) ON CONFLICT DO NOTHING`)
        .bind(id, contactId, subjectHash, owner, sessionId, keyHash, createdAt, createdAt),
      d1.prepare(`UPDATE email_jobs SET status='cancelled',next_attempt_at=NULL,updated_at=? WHERE status='queued'
        AND (inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?) OR appointment_id IN
          (SELECT id FROM bookings WHERE contact_id=? OR inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?)))
        AND EXISTS (SELECT 1 FROM privacy_deletion_requests WHERE id=?)`).bind(createdAt, contactId, contactId, contactId, id),
      d1.prepare(`UPDATE email_jobs SET status='uncertain',uncertain_at=?,error='PRIVACY_REQUEST_DURING_SEND',next_attempt_at=NULL,updated_at=?
        WHERE status='sending'
        AND (inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?) OR appointment_id IN
          (SELECT id FROM bookings WHERE contact_id=? OR inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?)))
        AND EXISTS (SELECT 1 FROM privacy_deletion_requests WHERE id=?)`).bind(createdAt, createdAt, contactId, contactId, contactId, id)
    ]);
    if (inserted[0]?.meta?.changes !== 1) {
      const duplicate = await d1.prepare(`SELECT id,status,subject_hash FROM privacy_deletion_requests WHERE request_key_hash=? OR (contact_id=? AND ${activeCaseSql}) ORDER BY created_at DESC LIMIT 1`)
        .bind(keyHash, contactId).first();
      if (duplicate && duplicate.subject_hash === subjectHash) return { requestId: duplicate.id, status: duplicate.status, duplicate: true };
      throw conflict('Deletion request could not be recorded');
    }
    return { requestId: id, status: 'requested', duplicate: false };
  }

  async function caseSnapshot(id) {
    const request = await d1.prepare('SELECT * FROM privacy_deletion_requests WHERE id=?').bind(id).first();
    if (!request) throw notFound('Deletion request not found');
    const contactId = request.contact_id;
    const [inquiries, consents, bookings, emailRows, events, activeOperations, activeSessions] = await Promise.all([
      d1.prepare('SELECT id FROM inquiries WHERE contact_id=?').bind(contactId).all(),
      d1.prepare('SELECT id FROM consents WHERE contact_id=?').bind(contactId).all(),
      d1.prepare('SELECT id,calendar_event_id FROM bookings WHERE contact_id=? OR inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?)').bind(contactId, contactId).all(),
      d1.prepare(`SELECT j.id,j.kind,j.status FROM email_jobs j WHERE
        j.inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?) OR j.appointment_id IN
          (SELECT id FROM bookings WHERE contact_id=? OR inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?))`).bind(contactId, contactId, contactId).all(),
      d1.prepare(`SELECT calendar_event_id FROM crm_operations WHERE calendar_event_id IS NOT NULL AND
        (contact_id=? OR target_id IN (SELECT id FROM inquiries WHERE contact_id=? UNION SELECT id FROM bookings WHERE contact_id=?
          OR inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?)))`).bind(contactId, contactId, contactId, contactId).all(),
      d1.prepare(`SELECT COUNT(*) AS count FROM crm_operations WHERE
        (state IN ('applying','uncertain') OR (state='held' AND expires_at>?)) AND
        (contact_id=? OR target_id IN (SELECT id FROM inquiries WHERE contact_id=? UNION SELECT id FROM bookings WHERE contact_id=?
          OR inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?)))`).bind(now(), contactId, contactId, contactId, contactId).first(),
      d1.prepare(`SELECT
        (SELECT COUNT(*) FROM live_session_leases WHERE session_id=? AND expires_at>?) +
        (SELECT COUNT(*) FROM live_tokens WHERE session_id=? AND status='held' AND expires_at>?) +
        (SELECT COUNT(*) FROM spend_reservations WHERE session_id=? AND status='held' AND expires_at>?) +
        (SELECT COUNT(*) FROM voice_gateway_activations WHERE session_id=? AND settled_at IS NULL AND lease_until>?) AS count`)
        .bind(request.session_id, now(), request.session_id, now(), request.session_id, now(), request.session_id, now()).first()
    ]);
    if (Number(activeOperations?.count || 0) > 0) throw conflict('Resolve or verify pending Calendar operations before approving deletion');
    if (Number(activeSessions?.count || 0) > 0) throw conflict('End active voice and text operations before approving deletion');
    const inquiryIds = (inquiries.results || []).map((row) => row.id);
    const consentIds = (consents.results || []).map((row) => row.id);
    const bookingRows = bookings.results || [];
    const sessionIds = request.session_id && REF.test(request.session_id) ? [request.session_id] : [];
    const jobs = emailRows.results || [];
    const sheetKeys = {
      Contacts: [contactId], Inquiries: inquiryIds, Consent: consentIds,
      Appointments: bookingRows.map((row) => row.id), 'Email Log': jobs.map((row) => row.id)
    };
    const calendarIds = [...new Set([...bookingRows.map((row) => row.calendar_event_id), ...(events.results || []).map((row) => row.calendar_event_id)].filter(Boolean))];
    return { request, sessionIds, inquiryIds, consentIds, bookingIds: bookingRows.map((row) => row.id), emailJobs: jobs,
      sheetKeys, calendarIds, providerCopies: jobs.filter((row) => !String(row.kind).endsWith('_internal') && ['accepted', 'sent', 'delivered', 'bounced', 'complained', 'uncertain', 'sending'].includes(row.status)).length,
      inboxCopies: jobs.filter((row) => String(row.kind).endsWith('_internal') && ['accepted', 'sent', 'delivered', 'bounced', 'complained', 'uncertain', 'sending'].includes(row.status)).length };
  }

  async function approveDeletion({ id, actor = 'admin-token', confirmation }) {
    if (!REF.test(String(id || ''))) throw badRequest('Invalid deletion request reference');
    if (confirmation !== 'DELETE') throw badRequest('Explicit deletion approval is required');
    const snapshot = await caseSnapshot(id);
    if (snapshot.request.status !== 'requested') throw conflict('Deletion request is no longer awaiting review');
    const stamp = now();
    const hasSheetRows = Object.values(snapshot.sheetKeys).some((ids) => ids.length);
    const sheetsConfigured = Boolean(config.google?.spreadsheetId);
    const tasks = [
      ['diagnostic_logs', 'pending', { sessionIds: snapshot.sessionIds }],
      ['google_sheets', !hasSheetRows ? 'verified' : sheetsConfigured ? 'pending' : 'manual_required', { keys: snapshot.sheetKeys }],
      ['google_calendar', snapshot.calendarIds.length ? 'pending' : 'verified', { eventIds: snapshot.calendarIds }],
      ['resend_retention', snapshot.providerCopies ? 'manual_required' : 'verified', { copyCount: snapshot.providerCopies }],
      ['admin_inbox', snapshot.inboxCopies ? 'manual_required' : 'verified', { copyCount: snapshot.inboxCopies }],
      ['d1_records', 'pending', { contactId: snapshot.request.contact_id, ownerHash: snapshot.request.owner_hash, sessionIds: snapshot.sessionIds }]
    ];
    const results = await d1.batch([
      d1.prepare(`UPDATE privacy_deletion_requests SET status='approved',approved_at=?,approved_by=?,updated_at=?
        WHERE id=? AND status='requested'`).bind(stamp, actor, stamp, id),
      ...tasks.map(([target, status, payload]) => d1.prepare(`INSERT INTO privacy_deletion_tasks(id,request_id,target,status,payload_json,attempts,outcome_code,created_at,updated_at,verified_at)
        SELECT ?,?,?,?, ?,0,?,?,?,? WHERE EXISTS (SELECT 1 FROM privacy_deletion_requests WHERE id=? AND status='approved')
        ON CONFLICT(request_id,target) DO NOTHING`).bind(crypto.randomUUID(), id, target, status, JSON.stringify(payload), status === 'verified' ? 'NOT_APPLICABLE' : null,
          stamp, stamp, status === 'verified' ? stamp : null, id))
    ]);
    if (results[0]?.meta?.changes !== 1) throw conflict('Deletion request is no longer awaiting review');
    await db.audit({ actor, action: 'privacy.deletion.approve', detail: { requestId: id, targets: tasks.map(([target]) => target) }, now: stamp });
    return getCase(id);
  }

  async function rejectDeletion({ id, actor = 'admin-token', reasonCode = 'OWNER_REVIEW_DECLINED' }) {
    if (!REF.test(String(id || '')) || !/^[A-Z0-9_]{3,64}$/.test(reasonCode)) throw badRequest('Invalid deletion review');
    const stamp = now();
    const result = await d1.prepare(`UPDATE privacy_deletion_requests SET status='rejected',updated_at=?,approved_by=? WHERE id=? AND status='requested'`)
      .bind(stamp, actor, id).run();
    if (result.meta?.changes !== 1) throw notFound('Deletion request not found or already reviewed');
    await db.audit({ actor, action: 'privacy.deletion.reject', detail: { requestId: id, reasonCode }, now: stamp });
    return getCase(id);
  }

  async function getCase(id) {
    const request = await d1.prepare(`SELECT id,source,status,created_at,updated_at,approved_at,approved_by,completed_at,
      CASE WHEN contact_id IS NULL THEN 0 ELSE 1 END AS subject_linked FROM privacy_deletion_requests WHERE id=?`).bind(id).first();
    if (!request) throw notFound('Deletion request not found');
    const tasks = await d1.prepare(`SELECT id,target,status,attempts,outcome_code,created_at,updated_at,verified_at,
      CASE WHEN json_valid(payload_json) THEN json_array_length(json_extract(payload_json,'$.eventIds')) END AS event_count
      FROM privacy_deletion_tasks WHERE request_id=? ORDER BY target`).bind(id).all();
    return { request, tasks: tasks.results || [] };
  }

  async function listCases(limit = 100) {
    const rows = await d1.prepare(`SELECT id,source,status,created_at,updated_at,approved_at,approved_by,completed_at,
      CASE WHEN contact_id IS NULL THEN 0 ELSE 1 END AS subject_linked FROM privacy_deletion_requests ORDER BY created_at DESC LIMIT ?`)
      .bind(Math.min(200, Math.max(1, Number(limit) || 100))).all();
    const cases = [];
    for (const row of rows.results || []) cases.push({ ...row, ...(await getCase(row.id)) });
    return cases;
  }

  async function markTask(task, status, outcomeCode, stamp = now()) {
    await d1.prepare(`UPDATE privacy_deletion_tasks SET status=?,outcome_code=?,updated_at=?,verified_at=?,
      payload_json=CASE WHEN ? IN ('verified','retained_external') THEN '{}' ELSE payload_json END WHERE id=? AND status='running'`)
      .bind(status, outcomeCode, stamp, status === 'verified' ? stamp : null, status, task.id).run();
  }

  async function eraseD1(payload, caseId, stamp) {
    const { contactId, ownerHash, sessionIds = [] } = payload;
    const active = await d1.prepare(`SELECT 1 FROM crm_operations WHERE
      (state IN ('applying','uncertain') OR (state='held' AND expires_at>?)) AND
      (contact_id=? OR target_id IN (SELECT id FROM inquiries WHERE contact_id=? UNION SELECT id FROM bookings WHERE contact_id=?
        OR inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?))) LIMIT 1`).bind(stamp, contactId, contactId, contactId, contactId).first();
    if (active) throw new Error('ACTIVE_CALENDAR_OPERATION');
    const sessionDeletes = sessionIds.flatMap((id) => [
      d1.prepare("DELETE FROM action_ledger WHERE action_type='chat_message' AND action_key LIKE ?").bind(`chat:${id}:%`),
      d1.prepare("DELETE FROM action_ledger WHERE action_type='conversation_lease' AND action_key=?").bind(`conversation:${id}`)
    ]);
    const sessionPlaceholders = sessionIds.map(() => '?').join(',');
    const logDelete = sessionIds.length ? d1.prepare(`DELETE FROM ops_events WHERE json_valid(detail) AND json_extract(detail,'$.sessionId') IN (${sessionPlaceholders})`).bind(...sessionIds) : null;
    const targetInquiries = 'SELECT id FROM inquiries WHERE contact_id=?';
    const targetBookings = 'SELECT id FROM bookings WHERE contact_id=? OR inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?)';
    const activeSession = sessionIds.length ? await d1.prepare(`SELECT
      (SELECT COUNT(*) FROM live_session_leases WHERE session_id=? AND expires_at>?) +
      (SELECT COUNT(*) FROM live_tokens WHERE session_id=? AND status='held' AND expires_at>?) +
      (SELECT COUNT(*) FROM spend_reservations WHERE session_id=? AND status='held' AND expires_at>?) +
      (SELECT COUNT(*) FROM voice_gateway_activations WHERE session_id=? AND settled_at IS NULL AND lease_until>?) AS count`)
      .bind(sessionIds[0], stamp, sessionIds[0], stamp, sessionIds[0], stamp, sessionIds[0], stamp).first() : null;
    if (Number(activeSession?.count || 0) > 0) throw new Error('ACTIVE_SESSION');
    const results = await d1.batch([
      d1.prepare(`UPDATE email_jobs SET status='cancelled',next_attempt_at=NULL,updated_at=? WHERE status='queued' AND
        (inquiry_id IN (${targetInquiries}) OR appointment_id IN (${targetBookings}))`).bind(stamp, contactId, contactId, contactId),
      d1.prepare(`UPDATE email_jobs SET status='uncertain',uncertain_at=?,error='PRIVACY_ERASURE_DURING_SEND',next_attempt_at=NULL,updated_at=? WHERE status='sending' AND
        (inquiry_id IN (${targetInquiries}) OR appointment_id IN (${targetBookings}))`).bind(stamp, stamp, contactId, contactId, contactId),
      ...(logDelete ? [logDelete] : []),
      ...sessionDeletes,
      d1.prepare(`DELETE FROM email_webhook_events WHERE email_id IN (SELECT provider_message_id FROM email_jobs WHERE
        inquiry_id IN (${targetInquiries}) OR appointment_id IN (${targetBookings}))`).bind(contactId, contactId, contactId),
      d1.prepare(`DELETE FROM appointment_recovery_capabilities WHERE appointment_id IN (${targetBookings})`).bind(contactId, contactId),
      d1.prepare(`DELETE FROM appointment_recovery_challenges WHERE appointment_id IN (${targetBookings})`).bind(contactId, contactId),
      d1.prepare('DELETE FROM crm_confirmations WHERE session_id=? AND owner_hash=?').bind(sessionIds[0] || '', ownerHash),
      d1.prepare(`DELETE FROM crm_operations WHERE contact_id=? OR target_id IN
        (SELECT id FROM inquiries WHERE contact_id=? UNION SELECT id FROM bookings WHERE contact_id=? OR inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?))`)
        .bind(contactId, contactId, contactId, contactId),
      d1.prepare(`DELETE FROM email_jobs WHERE inquiry_id IN (${targetInquiries}) OR appointment_id IN (${targetBookings})`).bind(contactId, contactId, contactId),
      d1.prepare('DELETE FROM bookings WHERE contact_id=? OR inquiry_id IN (SELECT id FROM inquiries WHERE contact_id=?)').bind(contactId, contactId),
      d1.prepare('DELETE FROM inquiries WHERE contact_id=?').bind(contactId),
      d1.prepare('DELETE FROM consents WHERE contact_id=?').bind(contactId),
      d1.prepare('DELETE FROM contacts WHERE id=? AND owner_hash=?').bind(contactId, ownerHash),
      ...(sessionIds.length ? [
        d1.prepare(`DELETE FROM live_tokens WHERE session_id IN (${sessionPlaceholders})`).bind(...sessionIds),
        d1.prepare(`DELETE FROM spend_reservations WHERE session_id IN (${sessionPlaceholders})`).bind(...sessionIds),
        d1.prepare(`DELETE FROM voice_gateway_activations WHERE session_id IN (${sessionPlaceholders})`).bind(...sessionIds),
        d1.prepare(`DELETE FROM live_session_leases WHERE session_id IN (${sessionPlaceholders})`).bind(...sessionIds),
        d1.prepare(`DELETE FROM sessions WHERE id IN (${sessionPlaceholders}) AND owner_hash=?`).bind(...sessionIds, ownerHash)
      ] : []),
      d1.prepare(`UPDATE privacy_deletion_requests SET contact_id=NULL,owner_hash=NULL,session_id=NULL,status='processing',updated_at=? WHERE id=?`).bind(stamp, caseId)
    ]);
    return results.length;
  }

  async function executeTask(task, caseId) {
    const payload = jsonObject(task.payload_json);
    const stamp = now();
    if (task.target === 'diagnostic_logs') {
      const ids = Array.isArray(payload.sessionIds) ? payload.sessionIds.filter((id) => typeof id === 'string' && REF.test(id)) : [];
      if (ids.length) await d1.prepare(`DELETE FROM ops_events WHERE json_valid(detail) AND json_extract(detail,'$.sessionId') IN (${ids.map(() => '?').join(',')})`).bind(...ids).run();
      return { status: 'verified', outcome: 'SESSION_DIAGNOSTICS_REMOVED' };
    }
    if (task.target === 'google_calendar') {
      const ids = Array.isArray(payload.eventIds) ? [...new Set(payload.eventIds.filter((id) => typeof id === 'string' && /^[a-z0-9_-]{5,256}$/i.test(id)))] : [];
      for (const eventId of ids) {
        if (!google?.calendar?.findEvent || !google.calendar.cancel) throw new Error('CALENDAR_UNAVAILABLE');
        let located = await google.calendar.findEvent(eventId);
        if (located.found) {
          await google.calendar.cancel(eventId, { sendUpdates: 'none', strict: true });
          located = await google.calendar.findEvent(eventId);
        }
        if (located.found) throw new Error('CALENDAR_DELETE_UNVERIFIED');
      }
      return { status: 'verified', outcome: 'CALENDAR_EVENTS_ABSENT_OR_CANCELLED' };
    }
    if (task.target === 'google_sheets') {
      const keys = payload.keys && typeof payload.keys === 'object' ? payload.keys : {};
      for (const [tab, ids] of Object.entries(keys)) {
        if (!Array.isArray(ids) || !ids.length) continue;
        if (!crmSheets?.deleteRowsByFirstColumn) throw new Error('SHEETS_DELETE_UNAVAILABLE');
        await crmSheets.deleteRowsByFirstColumn(tab, ids);
      }
      return { status: 'verified', outcome: 'SHEET_ROWS_ABSENT' };
    }
    if (task.target === 'd1_records') {
      await eraseD1(payload, caseId, stamp);
      return { status: 'verified', outcome: 'D1_ERASURE_COMMITTED' };
    }
    throw new Error('MANUAL_VERIFICATION_REQUIRED');
  }

  async function processCase(id) {
    if (!config.privacyDeletionEnabled || !productionCapabilityEnabled(config, 'privacy_deletion')) throw forbidden('Deletion enforcement is disabled pending approved policy and environment configuration');
    const policy = await retentionPolicy();
    if (!policy.approved) throw forbidden('The retention policy has not been explicitly approved');
    const request = await d1.prepare('SELECT status FROM privacy_deletion_requests WHERE id=?').bind(id).first();
    if (!request) throw notFound('Deletion request not found');
    if (!['approved', 'processing', 'partial'].includes(request.status)) throw conflict('Deletion request is not approved for processing');
    const stamp = now();
    // Recover a worker crash after a bounded lease. Tasks are idempotent and
    // external deletes are always verified before the task is marked complete.
    await d1.prepare("UPDATE privacy_deletion_tasks SET status='failed',outcome_code='STALE_TASK_RECOVERED',updated_at=? WHERE request_id=? AND status='running' AND updated_at<?")
      .bind(stamp, id, stamp - 15 * 60_000).run();
    await d1.prepare(`UPDATE privacy_deletion_requests SET status='processing',updated_at=? WHERE id=? AND status IN ('approved','partial','processing')`).bind(stamp, id).run();
    const rows = await d1.prepare("SELECT * FROM privacy_deletion_tasks WHERE request_id=? AND status IN ('pending','failed') ORDER BY CASE target WHEN 'diagnostic_logs' THEN 1 WHEN 'google_calendar' THEN 2 WHEN 'google_sheets' THEN 3 WHEN 'd1_records' THEN 4 ELSE 5 END")
      .bind(id).all();
    for (const task of rows.results || []) {
      const claimed = await d1.prepare("UPDATE privacy_deletion_tasks SET status='running',attempts=attempts+1,updated_at=? WHERE id=? AND status IN ('pending','failed')").bind(now(), task.id).run();
      if (claimed.meta?.changes !== 1) continue;
      try {
        const result = await executeTask({ ...task, attempts: Number(task.attempts || 0) + 1 }, id);
        await markTask(task, result.status, result.outcome, now());
      } catch (error) {
        const code = /^[A-Z0-9_]{3,64}$/.test(String(error?.message || '')) ? String(error.message) : 'EXTERNAL_DELETE_UNVERIFIED';
        await markTask(task, 'failed', code, now());
      }
    }
    const states = await d1.prepare('SELECT status FROM privacy_deletion_tasks WHERE request_id=?').bind(id).all();
    const values = (states.results || []).map((row) => row.status);
    const unresolved = values.some((value) => ['pending', 'running', 'failed', 'manual_required'].includes(value));
    const retained = values.includes('retained_external');
    const complete = !unresolved && !retained && values.length > 0 && values.every((value) => value === 'verified');
    const next = complete ? 'completed' : 'partial';
    const finishedAt = complete ? now() : null;
    await d1.prepare('UPDATE privacy_deletion_requests SET status=?,completed_at=?,updated_at=? WHERE id=?')
      .bind(next, finishedAt, now(), id).run();
    await db.audit({ actor: 'privacy-worker', action: 'privacy.deletion.process', detail: { requestId: id, state: next, taskStates: values }, now: now() });
    return getCase(id);
  }

  async function recordManualOutcome({ caseId, taskId, outcome, confirmation }) {
    if (confirmation !== 'VERIFIED') throw badRequest('Explicit verification is required');
    const task = await d1.prepare('SELECT id,target,status,request_id FROM privacy_deletion_tasks WHERE id=? AND request_id=?').bind(taskId, caseId).first();
    if (!task || !['resend_retention', 'admin_inbox', 'google_calendar', 'google_sheets'].includes(task.target)
      || !['manual_required', 'failed'].includes(task.status)) throw notFound('Manual deletion task not found');
    const next = outcome === 'deletion_verified' ? 'verified' : outcome === 'not_recallable' ? 'retained_external' : null;
    if (!next) throw badRequest('Outcome must be deletion_verified or not_recallable');
    const code = next === 'verified' ? 'OPERATOR_VERIFIED_EXTERNAL_DELETION' : 'EXTERNAL_COPY_NOT_RECALLABLE';
    const stamp = now();
    const updated = await d1.prepare("UPDATE privacy_deletion_tasks SET status=?,outcome_code=?,updated_at=?,verified_at=?,payload_json='{}' WHERE id=? AND status IN ('manual_required','failed')")
      .bind(next, code, stamp, next === 'verified' ? stamp : null, taskId).run();
    if (updated.meta?.changes !== 1) throw conflict('External deletion task was already updated');
    await db.audit({ actor: 'admin-token', action: 'privacy.deletion.external_outcome', detail: { requestId: caseId, target: task.target, outcome: code }, now: stamp });
    return getCase(caseId);
  }

  return { retentionPolicy, retentionStatus, proposeRetention, approveRetention, runAutomaticRetention, isSuppressed, requestDeletion, approveDeletion, rejectDeletion, getCase, listCases, processCase, recordManualOutcome };
}
