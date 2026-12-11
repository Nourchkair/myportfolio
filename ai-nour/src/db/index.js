function parseState(value) {
  try { return JSON.parse(value || '{}'); } catch { return {}; }
}

function mapSession(row) {
  if (!row) return null;
  return {
    id: row.id,
    ownerHash: row.owner_hash,
    locale: row.locale,
    summary: row.summary || '',
    state: parseState(row.state_json),
    turnCount: Number(row.turn_count || 0),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    expiresAt: Number(row.expires_at),
    messageCount: row.message_count === undefined ? undefined : Number(row.message_count)
  };
}

function mapMessage(row) {
  return {
    id: row.id,
    sessionId: row.session_id,
    role: row.role,
    content: row.content,
    locale: row.locale,
    createdAt: Number(row.created_at),
    tokenCount: row.token_count === null ? null : Number(row.token_count),
    meta: parseState(row.meta_json)
  };
}

export function createDb(d1) {
  if (!d1) throw new Error('D1 binding is required');

  async function health() {
    const row = await d1.prepare('SELECT 1 AS ok').first();
    return row?.ok === 1;
  }

  async function createSession({ id, ownerHash, locale = 'auto', state = {}, now, expiresAt }) {
    await d1.prepare(
      'INSERT INTO sessions(id,owner_hash,locale,summary,state_json,turn_count,created_at,updated_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?)'
    ).bind(id, ownerHash, locale, '', JSON.stringify(state), 0, now, now, expiresAt).run();
    return getSession(id);
  }

  async function getSession(id) {
    const row = await d1.prepare('SELECT * FROM sessions WHERE id=?').bind(id).first();
    return mapSession(row);
  }

  async function getSessionForOwner(id, ownerHash, now = Date.now()) {
    const row = await d1.prepare(
      `SELECT * FROM sessions WHERE id=? AND owner_hash=? AND expires_at>?
        AND NOT EXISTS (SELECT 1 FROM privacy_deletion_requests WHERE session_id=sessions.id
          AND status IN ('requested','approved','processing','partial'))`
    ).bind(id, ownerHash, now).first();
    return mapSession(row);
  }

  async function updateSession({ id, summary = '', state = {}, turnCount = 0, now, expiresAt }) {
    await d1.prepare(
      `UPDATE sessions SET summary=?, state_json=?, turn_count=?, updated_at=?, expires_at=? WHERE id=?
        AND NOT EXISTS (SELECT 1 FROM privacy_deletion_requests WHERE session_id=sessions.id
          AND status IN ('requested','approved','processing','partial'))`
    ).bind(summary, JSON.stringify(state), turnCount, now, expiresAt, id).run();
  }

  async function updateSessionSummary(id, summary, now) {
    await d1.prepare(`UPDATE sessions SET summary=?, updated_at=? WHERE id=?
      AND NOT EXISTS (SELECT 1 FROM privacy_deletion_requests WHERE session_id=sessions.id
        AND status IN ('requested','approved','processing','partial'))`).bind(summary, now, id).run();
  }

  async function appendMessage({ id, sessionId, role, content, locale = null, createdAt, tokenCount = null, meta = {} }) {
    await d1.prepare(
      `INSERT INTO session_messages(id,session_id,role,content,locale,created_at,token_count,meta_json)
        SELECT ?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM sessions s WHERE s.id=? AND NOT EXISTS
          (SELECT 1 FROM privacy_deletion_requests WHERE session_id=s.id AND status IN ('requested','approved','processing','partial')))`
    ).bind(id, sessionId, role, content, locale, createdAt, tokenCount, JSON.stringify(meta), sessionId).run();
  }

  async function appendGatewayTurn({ sessionId, ownerHash, locale, userText, assistantText, now, expiresAt, deliveryId, lease }) {
    const gate = `(? IS NULL OR EXISTS (SELECT 1 FROM action_ledger WHERE action_key=? AND action_type='conversation_lease' AND payload=? AND created_at>?))`;
    const fence = [lease ?? null, `conversation:${sessionId}`, lease ?? null, now];
    const messages = [['user', userText], ['assistant', assistantText]].flatMap(([role, content], index) => content ? [
      d1.prepare(`
        INSERT INTO session_messages(id,session_id,role,content,locale,created_at,meta_json)
        SELECT ?,id,?,?,?,MAX(?,COALESCE((SELECT MAX(created_at)+1 FROM session_messages WHERE session_id=?),0)),?
        FROM sessions WHERE id=? AND owner_hash=? AND expires_at>? AND ${gate}
          AND NOT EXISTS (SELECT 1 FROM privacy_deletion_requests WHERE session_id=sessions.id AND status IN ('requested','approved','processing','partial'))
      `).bind(role === 'assistant' && deliveryId ? deliveryId : crypto.randomUUID(), role, content, locale, now + index, sessionId,
        JSON.stringify({ source: 'live_gateway', ...(role === 'assistant' && deliveryId ? { delivery: 'unconfirmed' } : {}) }), sessionId, ownerHash, now, ...fence)
    ] : []);
    await d1.batch([
      ...messages,
      d1.prepare(`
        UPDATE sessions SET state_json=json_set(state_json,'$.locale',?,'$.lastTurnAt',?),
          turn_count=turn_count+?, updated_at=MAX(updated_at+1,?), expires_at=MAX(expires_at,?)
          WHERE id=? AND owner_hash=? AND expires_at>? AND ${gate}
            AND NOT EXISTS (SELECT 1 FROM privacy_deletion_requests WHERE session_id=sessions.id AND status IN ('requested','approved','processing','partial'))
      `).bind(locale, now, Number(Boolean(assistantText)), now, expiresAt, sessionId, ownerHash, now, ...fence)
    ]);
  }

  async function confirmGatewayDelivery(sessionId, id) {
    return d1.prepare(`UPDATE session_messages SET meta_json=json_set(meta_json,'$.delivery','estimated_played')
      WHERE session_id=? AND (id=? OR json_extract(meta_json,'$.deliveryId')=?) AND role='assistant'
        AND json_extract(meta_json,'$.delivery')='unconfirmed'`).bind(sessionId, id, id).run();
  }

  async function cancelGatewayDelivery(sessionId, id) {
    return d1.prepare(`UPDATE session_messages SET meta_json=json_set(meta_json,'$.delivery','cancelled')
      WHERE session_id=? AND (id=? OR json_extract(meta_json,'$.deliveryId')=?) AND role='assistant'
        AND json_extract(meta_json,'$.delivery')='unconfirmed'`).bind(sessionId, id, id).run();
  }

  async function listMessages(sessionId, limit = 50) {
    const result = await d1.prepare(
      'SELECT * FROM session_messages WHERE session_id=? ORDER BY created_at DESC, rowid DESC LIMIT ?'
    ).bind(sessionId, limit).all();
    return (result.results || []).map(mapMessage).reverse();
  }

  async function getTextTurn(sessionId, turnId) {
    const result = await d1.prepare('SELECT * FROM session_messages WHERE session_id=? AND id IN (?,?)')
      .bind(sessionId, `${turnId}:user`, `${turnId}:assistant`).all();
    const messages = (result.results || []).map(mapMessage);
    return { user: messages.find((item) => item.role === 'user'), assistant: messages.find((item) => item.role === 'assistant') };
  }

  async function appendTextTurn({ sessionId, turnId, userText, assistantText, locale, usage, meta, visitor, now, expiresAt, lease }) {
    const gate = `(? IS NULL OR EXISTS (SELECT 1 FROM action_ledger WHERE action_key=? AND action_type='conversation_lease' AND payload=? AND created_at>?))
      AND EXISTS (SELECT 1 FROM sessions s WHERE s.id=? AND s.expires_at>? AND NOT EXISTS
        (SELECT 1 FROM privacy_deletion_requests WHERE session_id=s.id AND status IN ('requested','approved','processing','partial')))`;
    const fence = [lease ?? null, `conversation:${sessionId}`, lease ?? null, now, sessionId, now];
    const write = (role, text, timestamp, tokens, metadata) => d1.prepare(`
      INSERT INTO session_messages(id,session_id,role,content,locale,created_at,token_count,meta_json)
      SELECT ?,?,?,?,?,MAX(?,COALESCE((SELECT MAX(created_at)+1 FROM session_messages WHERE session_id=?),0)),?,? WHERE ${gate}
    `).bind(`${turnId}:${role}`, sessionId, role, text, locale, timestamp, sessionId, tokens, JSON.stringify(metadata), ...fence);
    const results = await d1.batch([
      write('user', userText, now, usage.prompt ?? null, {}),
      ...(assistantText ? [write('assistant', assistantText, now + 1, usage.output ?? null, meta)] : []),
      d1.prepare(`UPDATE sessions SET state_json=json_patch(state_json, json(?)),
        turn_count=turn_count+?, updated_at=MAX(updated_at+1,?), expires_at=MAX(expires_at,?) WHERE id=? AND ${gate}`)
        .bind(JSON.stringify({ locale, lastTurnAt: now, ...(visitor ? { visitor } : {}) }), Number(Boolean(assistantText)), now, expiresAt, sessionId, ...fence)
    ]);
    return (results[0]?.meta?.changes || 0) === 1;
  }

  async function listSessions(limit = 50) {
    const result = await d1.prepare(
      'SELECT s.*, (SELECT COUNT(*) FROM session_messages m WHERE m.session_id=s.id) AS message_count FROM sessions s ORDER BY s.updated_at DESC LIMIT ?'
    ).bind(limit).all();
    return (result.results || []).map(mapSession);
  }

  async function deleteExpiredSessions(now) {
    await d1.prepare("DELETE FROM action_ledger WHERE action_type='conversation_lease' AND created_at<=?").bind(now).run();
    await d1.prepare(
      'DELETE FROM session_messages WHERE session_id IN (SELECT id FROM sessions WHERE expires_at < ?)'
    ).bind(now).run();
    const result = await d1.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now).run();
    return result.meta?.changes || 0;
  }

  async function getControls() {
    const result = await d1.prepare('SELECT key,value FROM controls').all();
    return Object.fromEntries((result.results || []).map((row) => [row.key, row.value]));
  }

  async function getControl(key) {
    const row = await d1.prepare('SELECT value FROM controls WHERE key=?').bind(key).first();
    return row?.value;
  }

  async function setControl(key, value, now) {
    await d1.prepare(
      'INSERT INTO controls(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at'
    ).bind(key, String(value), now).run();
  }

  async function getCostSince(since) {
    const row = await d1.prepare(
      'SELECT COALESCE(SUM(usd_micros),0) AS total FROM cost_events WHERE created_at>=?'
    ).bind(since).first();
    return Number(row?.total || 0);
  }

  async function getCostBetween(start, end) {
    const row = await d1.prepare(
      'SELECT COALESCE(SUM(usd_micros),0) AS total FROM cost_events WHERE created_at>=? AND created_at<?'
    ).bind(start, end).first();
    return Number(row?.total || 0);
  }

  async function getCostTotal() {
    const row = await d1.prepare('SELECT COALESCE(SUM(usd_micros),0) AS total FROM cost_events').first();
    return Number(row?.total || 0);
  }

  async function recordCost({ requestId: rid, provider, model, capability, inputTokens = 0, outputTokens = 0, usdMicros, createdAt }) {
    await d1.prepare(
      'INSERT OR IGNORE INTO cost_events(request_id,provider,model,capability,input_tokens,output_tokens,usd_micros,created_at) VALUES(?,?,?,?,?,?,?,?)'
    ).bind(rid, provider, model || null, capability, inputTokens, outputTokens, usdMicros, createdAt).run();
  }

  async function listCostEvents(limit = 50) {
    const result = await d1.prepare('SELECT * FROM cost_events ORDER BY created_at DESC LIMIT ?').bind(limit).all();
    return result.results || [];
  }

  async function checkRateLimit({ bucket, limit, windowMs, now }) {
    const row = await d1.prepare(`
      INSERT INTO rate_limits(bucket,count,window_start) VALUES(?1,1,?2)
      ON CONFLICT(bucket) DO UPDATE SET
        count = CASE WHEN ?2 - rate_limits.window_start >= ?3 THEN 1 ELSE rate_limits.count + 1 END,
        window_start = CASE WHEN ?2 - rate_limits.window_start >= ?3 THEN ?2 ELSE rate_limits.window_start END
      RETURNING count, window_start
    `).bind(bucket, now, windowMs).first();
    const count = Number(row?.count || 1);
    const windowStart = Number(row?.window_start || now);
    return {
      allowed: count <= limit,
      count,
      limit,
      remaining: Math.max(0, limit - count),
      resetAt: windowStart + windowMs
    };
  }

  async function logEvent({ level = 'info', event, detail = {}, now }) {
    await d1.prepare(
      'INSERT INTO ops_events(level,event,detail,created_at) VALUES(?,?,?,?)'
    ).bind(level, event, JSON.stringify(detail), now).run();
  }

  async function listOpsEvents(limit = 50) {
    const result = await d1.prepare('SELECT * FROM ops_events ORDER BY created_at DESC LIMIT ?').bind(limit).all();
    return result.results || [];
  }

  async function createBooking({ id, ownerHash, slotKey, startUtc, endUtc, now, inquiryId = null, contactId = null, timezone = null, idempotencyKey = null }) {
    try {
      await d1.prepare(
        "INSERT INTO bookings(id,owner_hash,slot_key,start_utc,end_utc,status,calendar_event_id,meet_link,created_at,updated_at,inquiry_id,contact_id,timezone,idempotency_key) VALUES(?,?,?,?,?,'reserved',NULL,NULL,?,?,?,?,?,?)"
      ).bind(id, ownerHash, slotKey, startUtc, endUtc, now, now, inquiryId, contactId, timezone, idempotencyKey).run();
      return { ok: true, id };
    } catch (error) {
      const message = String(error?.message || error);
      if (message.includes('idempotency')) return { ok: false, code: 'IDEMPOTENCY_TAKEN' };
      if (message.includes('UNIQUE')) return { ok: false, code: 'SLOT_TAKEN' };
      throw error;
    }
  }

  async function cancelBooking({ id, ownerHash, now }) {
    const result = await d1.prepare(
      "UPDATE bookings SET status='cancelled', updated_at=? WHERE id=? AND owner_hash=? AND status!='cancelled'"
    ).bind(now, id, ownerHash).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function listBookings(limit = 50) {
    const result = await d1.prepare('SELECT * FROM bookings ORDER BY start_utc DESC LIMIT ?').bind(limit).all();
    return result.results || [];
  }

  async function listAdminBookings({ period = 'all', status = 'all', now = Date.now(), limit = 100 } = {}) {
    const filters = [];
    const values = [];
    if (period === 'upcoming') { filters.push("b.status!='cancelled' AND b.start_utc>=?"); values.push(now); }
    if (period === 'historical') { filters.push('b.start_utc<?'); values.push(now); }
    if (status === 'confirmed') filters.push("b.status='confirmed' AND NOT EXISTS (SELECT 1 FROM crm_operations o WHERE o.target_id=b.id AND o.state IN ('applying','uncertain'))");
    if (status === 'cancelled') filters.push("b.status='cancelled'");
    if (status === 'rescheduled') filters.push("b.status='confirmed' AND b.revision>1");
    if (status === 'pending') filters.push("(b.status IN ('reserved','calendar_pending') OR EXISTS (SELECT 1 FROM crm_operations o WHERE o.target_id=b.id AND o.state IN ('applying','uncertain')))");
    if (status === 'sync_problem') filters.push("(b.status_detail IS NOT NULL OR b.status IN ('reserved','calendar_pending') OR EXISTS (SELECT 1 FROM crm_operations o WHERE o.target_id=b.id AND o.state IN ('applying','uncertain')))");
    const order = period === 'upcoming' ? 'ASC' : 'DESC';
    const result = await d1.prepare(`
      SELECT b.id,b.start_utc,b.end_utc,b.timezone,b.status,b.revision,b.status_detail,b.created_at,b.updated_at,
        c.full_name,i.inquiry_type,
        EXISTS (SELECT 1 FROM crm_operations o WHERE o.target_id=b.id AND o.state IN ('applying','uncertain')) AS operation_pending,
        CASE WHEN EXISTS (SELECT 1 FROM crm_operations o WHERE o.target_id=b.id AND o.state IN ('applying','uncertain')) THEN 'pending'
          WHEN b.status_detail IS NOT NULL THEN 'problem'
          WHEN b.calendar_event_id IS NULL THEN 'not_linked'
          ELSE 'linked_not_reverified' END AS calendar_sync_state
      FROM bookings b LEFT JOIN contacts c ON c.id=b.contact_id LEFT JOIN inquiries i ON i.id=b.inquiry_id
      ${filters.length ? `WHERE ${filters.join(' AND ')}` : ''}
      ORDER BY b.start_utc ${order},b.created_at DESC LIMIT ?`).bind(...values, Math.max(1, Math.min(200, Number(limit) || 100))).all();
    return result.results || [];
  }

  async function listAdminInquiries({ status = 'all', limit = 100, now = Date.now() } = {}) {
    const allowedStatuses = ['new', 'reviewed', 'follow_up', 'resolved'];
    const values = [];
    const where = allowedStatuses.includes(status) ? 'WHERE i.follow_up_status=?' : '';
    if (where) values.push(status);
    const result = await d1.prepare(`
      SELECT i.id,i.inquiry_type,i.summary,i.status,i.follow_up_status,i.internal_notes,i.created_at,i.updated_at,i.reviewed_at,i.resolved_at,
        c.full_name,c.email,c.phone,c.organization,c.role,c.locale,
        EXISTS (SELECT 1 FROM consent_current cc WHERE cc.contact_id=c.id AND cc.scope='store' AND cc.status='granted' AND (cc.expires_at IS NULL OR cc.expires_at>?)) AS consent_store,
        EXISTS (SELECT 1 FROM consent_current cc WHERE cc.contact_id=c.id AND cc.scope='contact' AND cc.status='granted' AND (cc.expires_at IS NULL OR cc.expires_at>?)) AS consent_contact,
        EXISTS (SELECT 1 FROM consent_current cc WHERE cc.contact_id=c.id AND cc.scope='transactional_email' AND cc.status='granted' AND (cc.expires_at IS NULL OR cc.expires_at>?)) AS consent_transactional_email,
        EXISTS (SELECT 1 FROM consent_current cc WHERE cc.contact_id=c.id AND cc.scope='followup' AND cc.status='granted' AND (cc.expires_at IS NULL OR cc.expires_at>?)) AS consent_followup
      FROM inquiries i JOIN contacts c ON c.id=i.contact_id ${where}
      ORDER BY i.created_at DESC LIMIT ?`).bind(now, now, now, now, ...values, Math.max(1, Math.min(200, Number(limit) || 100))).all();
    return result.results || [];
  }

  async function updateAdminInquiry({ id, followUpStatus, internalNotes, now }) {
    const result = await d1.prepare(`UPDATE inquiries SET follow_up_status=?,internal_notes=?,updated_at=?,
      reviewed_at=CASE WHEN ? IN ('reviewed','follow_up','resolved') THEN COALESCE(reviewed_at,?) ELSE reviewed_at END,
      resolved_at=CASE WHEN ?='resolved' THEN COALESCE(resolved_at,?) WHEN ?!='resolved' THEN NULL ELSE resolved_at END
      WHERE id=?`).bind(followUpStatus, internalNotes, now, followUpStatus, now, followUpStatus, now, followUpStatus, id).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function receptionistOverview(now = Date.now()) {
    const row = await d1.prepare(`SELECT
      (SELECT COUNT(*) FROM inquiries WHERE follow_up_status='new') AS new_inquiries,
      (SELECT COUNT(*) FROM inquiries WHERE follow_up_status!='resolved') AS unanswered_inquiries,
      (SELECT COUNT(*) FROM bookings WHERE status='confirmed') AS confirmed_appointments,
      (SELECT COUNT(*) FROM bookings WHERE status='cancelled') AS cancelled_appointments,
      (SELECT COUNT(*) FROM bookings WHERE status='confirmed' AND revision>1) AS rescheduled_appointments,
      (SELECT COUNT(*) FROM bookings WHERE status='confirmed' AND start_utc>=?) AS upcoming_appointments,
      (SELECT COUNT(*) FROM crm_operations WHERE state IN ('applying','uncertain')) AS pending_calendar_operations,
      (SELECT COUNT(*) FROM email_jobs WHERE status IN ('failed','dead_letter','bounced','complained','uncertain')) AS failed_notifications,
      (SELECT COUNT(*) FROM sessions WHERE created_at>=? AND COALESCE(json_extract(state_json,'$.recovery'),0)!=1) AS sessions_7d,
      (SELECT COUNT(DISTINCT owner_hash) FROM sessions WHERE created_at>=? AND COALESCE(json_extract(state_json,'$.recovery'),0)!=1) AS visitors_7d,
      (SELECT COUNT(*) FROM inquiries WHERE created_at>=?) AS inquiries_7d,
      (SELECT COUNT(*) FROM bookings WHERE created_at>=?) AS appointments_7d`).bind(now, now - 7 * 86_400_000, now - 7 * 86_400_000, now - 7 * 86_400_000, now - 7 * 86_400_000).first();
    return Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key, Number(value || 0)]));
  }

  async function receptionistOperationalHealth(now = Date.now()) {
    const [email, calendar, spend, voice] = await Promise.all([
      d1.prepare(`SELECT
        SUM(CASE WHEN status='queued' THEN 1 ELSE 0 END) AS queued,
        SUM(CASE WHEN status='sending' THEN 1 ELSE 0 END) AS sending,
        SUM(CASE WHEN status='uncertain' THEN 1 ELSE 0 END) AS uncertain,
        SUM(CASE WHEN status IN ('failed','dead_letter') THEN 1 ELSE 0 END) AS failed,
        SUM(CASE WHEN status='bounced' THEN 1 ELSE 0 END) AS bounced,
        SUM(CASE WHEN status='complained' THEN 1 ELSE 0 END) AS complained,
        MIN(CASE WHEN status IN ('queued','sending','uncertain') THEN created_at END) AS oldest_opened_at
        FROM email_jobs`).first(),
      d1.prepare(`SELECT
        SUM(CASE WHEN state='applying' THEN 1 ELSE 0 END) AS applying,
        SUM(CASE WHEN state='uncertain' THEN 1 ELSE 0 END) AS uncertain,
        MIN(CASE WHEN state IN ('applying','uncertain') THEN created_at END) AS oldest_opened_at
        FROM crm_operations`).first(),
      d1.prepare(`SELECT
        COUNT(*) AS held,
        SUM(CASE WHEN expires_at<=? THEN 1 ELSE 0 END) AS expired_held,
        COALESCE(SUM(reserved_usd_micros),0) AS held_usd_micros
        FROM spend_reservations WHERE status='held'`).bind(now).first(),
      d1.prepare(`SELECT
        COUNT(*) AS held,
        SUM(CASE WHEN expires_at<=? THEN 1 ELSE 0 END) AS expired_held,
        COALESCE(SUM(reserved_usd_micros),0) AS held_usd_micros
        FROM live_tokens WHERE status='held'`).bind(now).first()
    ]);
    const numbers = (row, keys) => Object.fromEntries(keys.map((key) => [key, Number(row?.[key] || 0)]));
    return {
      email: { ...numbers(email, ['queued', 'sending', 'uncertain', 'failed', 'bounced', 'complained']), oldestOpenedAt: Number(email?.oldest_opened_at) || null },
      calendar: { ...numbers(calendar, ['applying', 'uncertain']), oldestOpenedAt: Number(calendar?.oldest_opened_at) || null },
      spendReservations: { ...numbers(spend, ['held', 'expired_held', 'held_usd_micros']) },
      voiceReservations: { ...numbers(voice, ['held', 'expired_held', 'held_usd_micros']) }
    };
  }

  async function receptionistPrivacyInventory() {
    const row = await d1.prepare(`SELECT
      (SELECT COUNT(*) FROM contacts) AS contacts,
      (SELECT COUNT(*) FROM inquiries) AS inquiries,
      (SELECT COUNT(*) FROM bookings) AS appointments,
      (SELECT COUNT(*) FROM consents) AS consent_records,
      (SELECT COUNT(*) FROM email_jobs) AS notification_jobs,
      (SELECT COUNT(*) FROM email_webhook_events) AS email_delivery_events,
      (SELECT COUNT(*) FROM appointment_recovery_challenges) AS recovery_challenges,
      (SELECT COUNT(*) FROM appointment_recovery_capabilities) AS recovery_capabilities,
      (SELECT COUNT(*) FROM sessions) AS sessions,
      (SELECT COUNT(*) FROM session_messages) AS session_messages,
      (SELECT COUNT(*) FROM crm_operations) AS receptionist_operations,
      (SELECT COUNT(*) FROM privacy_deletion_requests) AS deletion_requests,
      (SELECT COUNT(*) FROM privacy_deletion_tasks) AS deletion_tasks,
      (SELECT COUNT(*) FROM privacy_deletion_requests WHERE contact_id IS NULL AND status IN ('completed','partial')) AS deletion_tombstones`).first();
    return Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key, Number(value || 0)]));
  }

  async function receptionistRetentionPreview(cutoff) {
    const row = await d1.prepare(`SELECT
      (SELECT COUNT(*) FROM contacts WHERE created_at<?) AS contacts,
      (SELECT COUNT(*) FROM inquiries WHERE created_at<?) AS inquiries,
      (SELECT COUNT(*) FROM bookings WHERE created_at<?) AS appointments,
      (SELECT COUNT(*) FROM consents WHERE captured_at<?) AS consent_records,
      (SELECT COUNT(*) FROM email_jobs WHERE created_at<?) AS notification_jobs,
      (SELECT COUNT(*) FROM email_webhook_events WHERE created_at<?) AS email_delivery_events,
      (SELECT COUNT(*) FROM appointment_recovery_challenges WHERE created_at<?) AS recovery_challenges,
      (SELECT COUNT(*) FROM appointment_recovery_capabilities WHERE created_at<?) AS recovery_capabilities,
      (SELECT COUNT(*) FROM sessions WHERE created_at<?) AS sessions,
      (SELECT COUNT(*) FROM session_messages WHERE created_at<?) AS session_messages,
      (SELECT COUNT(*) FROM crm_operations WHERE created_at<?) AS receptionist_operations,
      (SELECT COUNT(*) FROM privacy_deletion_requests WHERE created_at<?) AS deletion_requests,
      (SELECT COUNT(*) FROM privacy_deletion_tasks WHERE created_at<?) AS deletion_tasks`).bind(cutoff, cutoff, cutoff, cutoff, cutoff, cutoff, cutoff, cutoff, cutoff, cutoff, cutoff, cutoff, cutoff).first();
    return Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key, Number(value || 0)]));
  }

  async function claimAction({ key, type = 'action', now }) {
    const result = await d1.prepare(
      "INSERT INTO action_ledger(action_key,action_type,status,payload,created_at) VALUES(?,?,'claimed','{}',?) ON CONFLICT(action_key) DO NOTHING"
    ).bind(key, type, now).run();
    return (result.meta?.changes || 0) === 1;
  }

  async function acquireConversation(sessionId, token, now, ttl) {
    const result = await d1.prepare(`INSERT INTO action_ledger(action_key,action_type,status,payload,created_at)
      VALUES(?,'conversation_lease','held',?,?) ON CONFLICT(action_key) DO UPDATE SET
        payload=excluded.payload, created_at=excluded.created_at
      WHERE action_ledger.action_type='conversation_lease' AND action_ledger.created_at<=?`)
      .bind(`conversation:${sessionId}`, token, now + ttl, now).run();
    return (result.meta?.changes || 0) === 1;
  }

  async function releaseConversation(sessionId, token) {
    await d1.prepare("DELETE FROM action_ledger WHERE action_key=? AND action_type='conversation_lease' AND payload=?")
      .bind(`conversation:${sessionId}`, token).run();
  }

  async function releaseFailedChatClaim(key) {
    await d1.prepare("DELETE FROM action_ledger WHERE action_key=? AND action_type='chat_message' AND status='claimed'").bind(key).run();
  }

  async function audit({ actor, action, detail = {}, now }) {
    await d1.prepare(
      'INSERT INTO admin_audit(actor,action,detail,created_at) VALUES(?,?,?,?)'
    ).bind(actor, action, JSON.stringify(detail), now).run();
  }

  async function listAudit(limit = 50) {
    const result = await d1.prepare('SELECT * FROM admin_audit ORDER BY created_at DESC LIMIT ?').bind(limit).all();
    return result.results || [];
  }

  async function listKnowledgeOverrides() {
    const result = await d1.prepare('SELECT * FROM knowledge_overrides ORDER BY updated_at DESC').all();
    return result.results || [];
  }

  async function upsertKnowledgeOverride({ chunkId, title, text, tags, status, now }) {
    await d1.prepare(`
      INSERT INTO knowledge_overrides(chunk_id,title,text,tags_json,status,updated_at)
      VALUES(?,?,?,?,?,?)
      ON CONFLICT(chunk_id) DO UPDATE SET
        title=excluded.title, text=excluded.text, tags_json=excluded.tags_json,
        status=excluded.status, updated_at=excluded.updated_at
    `).bind(chunkId, title || null, text || null, JSON.stringify(tags || []), status || 'draft', now).run();
  }

  async function deleteKnowledgeOverride(chunkId) {
    const result = await d1.prepare('DELETE FROM knowledge_overrides WHERE chunk_id=?').bind(chunkId).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function createBetaTester({ id, label, keyPrefix, keyHash, now }) {
    await d1.prepare(
      "INSERT INTO beta_testers(id,label,key_prefix,key_hash,status,created_at) VALUES(?,?,?,?,'active',?)"
    ).bind(id, label, keyPrefix, keyHash, now).run();
    return getBetaTester(id);
  }

  async function getBetaTester(id) {
    return d1.prepare(
      'SELECT id,label,key_prefix,status,created_at,last_used_at,revoked_at FROM beta_testers WHERE id=?'
    ).bind(id).first();
  }

  async function listBetaTesters(limit = 200) {
    const result = await d1.prepare(
      'SELECT id,label,key_prefix,status,created_at,last_used_at,revoked_at FROM beta_testers ORDER BY created_at DESC LIMIT ?'
    ).bind(limit).all();
    return result.results || [];
  }

  async function findActiveBetaTesterByHash(keyHash, now) {
    const row = await d1.prepare(
      "SELECT id,label,key_prefix,status,created_at,last_used_at FROM beta_testers WHERE key_hash=? AND status='active'"
    ).bind(keyHash).first();
    if (!row) return null;
    if (!row.last_used_at || row.last_used_at < now - 300_000) {
      await d1.prepare(
        "UPDATE beta_testers SET last_used_at=? WHERE id=? AND status='active'"
      ).bind(now, row.id).run();
      row.last_used_at = now;
    }
    return row;
  }

  async function revokeBetaTester(id, now) {
    const result = await d1.prepare(
      "UPDATE beta_testers SET status='revoked', revoked_at=? WHERE id=? AND status='active'"
    ).bind(now, id).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function createContact({ id, ownerHash, fullName, email = null, phone = null, organization = null, role = null, locale = 'en', timezone = null, source = 'portfolio', consentStatus = 'none', now }) {
    await d1.prepare(
      'INSERT INTO contacts(id,owner_hash,full_name,email,phone,organization,role,locale,timezone,source,consent_status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)'
    ).bind(id, ownerHash, fullName, email, phone, organization, role, locale, timezone, source, consentStatus, now, now).run();
    return getContact(id);
  }

  async function getContact(id) {
    return d1.prepare('SELECT * FROM contacts WHERE id=?').bind(id).first();
  }

  async function listContacts(limit = 5000) {
    const result = await d1.prepare('SELECT * FROM contacts ORDER BY created_at DESC LIMIT ?').bind(limit).all();
    return result.results || [];
  }

  async function findContactByEmail(ownerHash, email) {
    if (!email) return null;
    return d1.prepare('SELECT * FROM contacts WHERE owner_hash=? AND lower(email)=lower(?) ORDER BY created_at DESC LIMIT 1').bind(ownerHash, email).first();
  }

  async function createConsent({ id, contactId, scope, status = 'granted', capturedAt, expiresAt = null, source = 'portfolio', evidence = null }) {
    await d1.prepare(
      'INSERT INTO consents(id,contact_id,scope,status,captured_at,expires_at,source,evidence) VALUES(?,?,?,?,?,?,?,?)'
    ).bind(id, contactId, scope, status, capturedAt, expiresAt, source, evidence).run();
  }

  async function listConsents(contactId) {
    const result = await d1.prepare('SELECT * FROM consents WHERE contact_id=? ORDER BY captured_at DESC').bind(contactId).all();
    return result.results || [];
  }

  async function listAllConsents(limit = 5000) {
    const result = await d1.prepare('SELECT * FROM consents ORDER BY captured_at DESC LIMIT ?').bind(limit).all();
    return result.results || [];
  }

  async function createInquiry({ id, ownerHash, contactId, inquiryType = 'general', summary, requestedService = null, budgetRange = null, timeline = null, status = 'new', source = 'portfolio', sourceUrl = null, consentId = null, clientRequestId = null, now }) {
    await d1.prepare(
      'INSERT INTO inquiries(id,owner_hash,contact_id,inquiry_type,summary,requested_service,budget_range,timeline,status,source,source_url,consent_id,client_request_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
    ).bind(id, ownerHash, contactId, inquiryType, summary, requestedService, budgetRange, timeline, status, source, sourceUrl, consentId, clientRequestId, now, now).run();
    return getInquiry(id);
  }

  async function getInquiry(id) {
    return d1.prepare('SELECT * FROM inquiries WHERE id=?').bind(id).first();
  }

  async function findInquiryByClientRequest(ownerHash, clientRequestId) {
    if (!clientRequestId) return null;
    return d1.prepare('SELECT * FROM inquiries WHERE owner_hash=? AND client_request_id=? LIMIT 1').bind(ownerHash, clientRequestId).first();
  }

  async function listInquiries({ ownerHash = null, limit = 50 } = {}) {
    const result = ownerHash
      ? await d1.prepare('SELECT * FROM inquiries WHERE owner_hash=? ORDER BY created_at DESC LIMIT ?').bind(ownerHash, limit).all()
      : await d1.prepare('SELECT * FROM inquiries ORDER BY created_at DESC LIMIT ?').bind(limit).all();
    return result.results || [];
  }

  async function getBookingForOwner(id, ownerHash) {
    return d1.prepare('SELECT * FROM bookings WHERE id=? AND owner_hash=?').bind(id, ownerHash).first();
  }

  async function findBookingByOwnerIdempotency(ownerHash, idempotencyKey) {
    if (!idempotencyKey) return null;
    return d1.prepare('SELECT * FROM bookings WHERE owner_hash=? AND idempotency_key=? LIMIT 1').bind(ownerHash, idempotencyKey).first();
  }

  async function listOverlappingBookings(startUtc, endUtc) {
    const result = await d1.prepare(
      "SELECT * FROM bookings WHERE status IN ('reserved','confirmed','calendar_pending') AND start_utc < ? AND end_utc > ? ORDER BY start_utc"
    ).bind(endUtc, startUtc).all();
    return result.results || [];
  }

  async function listBookingsForOwner(ownerHash, limit = 50) {
    const result = await d1.prepare(`SELECT b.*, EXISTS (SELECT 1 FROM crm_operations o WHERE o.target_id=b.id AND o.state IN ('applying','uncertain')) AS change_pending
      FROM bookings b WHERE b.owner_hash=? ORDER BY b.start_utc DESC LIMIT ?`).bind(ownerHash, limit).all();
    return result.results || [];
  }

  async function updateBookingCalendar({ id, status, calendarEventId = null, meetLink = null, statusDetail = null, now }) {
    await d1.prepare(
      'UPDATE bookings SET status=?, calendar_event_id=?, meet_link=?, status_detail=?, updated_at=? WHERE id=?'
    ).bind(status, calendarEventId, meetLink, statusDetail, now, id).run();
    return d1.prepare('SELECT * FROM bookings WHERE id=?').bind(id).first();
  }

  async function rescheduleBooking({ id, startUtc, endUtc, slotKey, timezone, calendarEventId = null, meetLink = null, status = 'reserved', statusDetail = null, now }) {
    try {
      await d1.prepare(
        'UPDATE bookings SET start_utc=?, end_utc=?, slot_key=?, timezone=?, calendar_event_id=?, meet_link=?, status=?, status_detail=?, updated_at=? WHERE id=?'
      ).bind(startUtc, endUtc, slotKey, timezone, calendarEventId, meetLink, status, statusDetail, now, id).run();
      return { ok: true, booking: await d1.prepare('SELECT * FROM bookings WHERE id=?').bind(id).first() };
    } catch (error) {
      if (String(error?.message || error).includes('UNIQUE')) return { ok: false, code: 'SLOT_TAKEN' };
      throw error;
    }
  }

  async function addEmailJob({ id, kind, toEmail, subject, body, html = null, status = 'queued', provider = 'resend', dedupeKey = null, maxAttempts = 5, nextAttemptAt = null, inquiryId = null, appointmentId = null, recoveryChallengeId = null, now }) {
    const result = await d1.prepare(
      'INSERT OR IGNORE INTO email_jobs(id,kind,to_email,subject,body,html,status,provider,dedupe_key,max_attempts,next_attempt_at,inquiry_id,appointment_id,attempts,created_at,updated_at,policy_version,recovery_challenge_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,1,?)'
    ).bind(id, kind, toEmail, subject, body, html, status, provider, dedupeKey, maxAttempts, nextAttemptAt ?? now, inquiryId, appointmentId, now, now, recoveryChallengeId).run();
    return { id, created: (result.meta?.changes || 0) > 0 };
  }

  async function getEmailJob(id) {
    return d1.prepare('SELECT * FROM email_jobs WHERE id=?').bind(id).first();
  }

  async function getEmailJobByDedupeKey(dedupeKey) {
    return d1.prepare('SELECT * FROM email_jobs WHERE dedupe_key=?').bind(dedupeKey).first();
  }

  async function getEmailJobContactId(id) {
    const row = await d1.prepare(`SELECT COALESCE(i.contact_id,b.contact_id,bi.contact_id) AS contact_id FROM email_jobs j
      LEFT JOIN inquiries i ON i.id=j.inquiry_id
      LEFT JOIN bookings b ON b.id=j.appointment_id
      LEFT JOIN inquiries bi ON bi.id=b.inquiry_id WHERE j.id=?`).bind(id).first();
    return row?.contact_id || null;
  }

  async function listEmailJobs(limit = 50) {
    const result = await d1.prepare('SELECT * FROM email_jobs ORDER BY created_at DESC LIMIT ?').bind(limit).all();
    return result.results || [];
  }

  async function listAdminEmailJobs(limit = 100) {
    const result = await d1.prepare(`SELECT id,kind,status,provider,attempts,max_attempts,created_at,updated_at,next_attempt_at,last_attempt_at,last_event_at,sent_at,accepted_at,delivered_at,bounced_at,uncertain_at,
      CASE WHEN error IS NULL THEN NULL WHEN length(error)<=64 AND error NOT GLOB '*[^A-Z0-9_]*' THEN error ELSE 'DELIVERY_ERROR' END AS error,
      CASE WHEN accepted_at IS NULL THEN 0 ELSE 1 END AS provider_accepted
      FROM email_jobs ORDER BY created_at DESC LIMIT ?`).bind(Math.max(1, Math.min(200, Number(limit) || 100))).all();
    return result.results || [];
  }

  async function listDueEmailJobs({ now, limit = 10 }) {
    const result = await d1.prepare(
      "SELECT * FROM email_jobs WHERE status='queued' AND (next_attempt_at IS NULL OR next_attempt_at<=?) ORDER BY created_at, id LIMIT ?"
    ).bind(now, limit).all();
    return result.results || [];
  }

  async function claimEmailJob({ id, now }) {
    const result = await d1.prepare(
      "UPDATE email_jobs SET status='sending', attempts=attempts+1, last_attempt_at=?, updated_at=? WHERE id=? AND status='queued'"
    ).bind(now, now, id).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function markEmailJobAccepted({ id, providerMessageId = null, now }) {
    await d1.batch([
      d1.prepare("UPDATE email_jobs SET status='accepted', sent_at=?, accepted_at=?, provider_message_id=?, error=NULL, next_attempt_at=NULL, last_event_at=?, updated_at=? WHERE id=? AND status='sending'")
        .bind(now, now, providerMessageId, now, now, id),
      d1.prepare(`UPDATE email_jobs SET
        status=CASE
          WHEN EXISTS (SELECT 1 FROM email_webhook_events WHERE email_id=? AND event_type='email.complained') THEN 'complained'
          WHEN EXISTS (SELECT 1 FROM email_webhook_events WHERE email_id=? AND event_type='email.bounced') THEN 'bounced'
          WHEN EXISTS (SELECT 1 FROM email_webhook_events WHERE email_id=? AND event_type='email.delivered') THEN 'delivered'
          WHEN EXISTS (SELECT 1 FROM email_webhook_events WHERE email_id=? AND event_type='email.failed') THEN 'failed'
          ELSE status END,
        accepted_at=COALESCE(accepted_at,(SELECT MIN(created_at) FROM email_webhook_events
          WHERE email_id=? AND event_type IN ('email.sent','email.delivered','email.bounced','email.complained','email.failed','email.delivery_delayed'))),
        delivered_at=COALESCE(delivered_at,(SELECT MIN(created_at) FROM email_webhook_events WHERE email_id=? AND event_type='email.delivered')),
        bounced_at=COALESCE(bounced_at,(SELECT MIN(created_at) FROM email_webhook_events WHERE email_id=? AND event_type='email.bounced')),
        complained_at=COALESCE(complained_at,(SELECT MIN(created_at) FROM email_webhook_events WHERE email_id=? AND event_type='email.complained')),
        last_event_at=MAX(COALESCE(last_event_at,0),(SELECT COALESCE(MAX(created_at),0) FROM email_webhook_events WHERE email_id=?)),
        updated_at=MAX(updated_at,(SELECT COALESCE(MAX(created_at),updated_at) FROM email_webhook_events WHERE email_id=?))
        WHERE id=? AND status='accepted' AND provider_message_id=?`)
        .bind(providerMessageId, providerMessageId, providerMessageId, providerMessageId, providerMessageId,
          providerMessageId, providerMessageId, providerMessageId, providerMessageId, providerMessageId, id, providerMessageId),
      d1.prepare(`UPDATE appointment_recovery_challenges SET encrypted_code=NULL
        WHERE id=(SELECT recovery_challenge_id FROM email_jobs WHERE id=? AND status IN ('accepted','delivered','bounced','complained','failed'))`).bind(id)
    ]);
  }

  async function markEmailJobFailure({ id, status = 'queued', error = null, nextAttemptAt = null, now }) {
    await d1.prepare(
      "UPDATE email_jobs SET status=?, error=?, next_attempt_at=?, uncertain_at=CASE WHEN ?='uncertain' THEN ? ELSE uncertain_at END, updated_at=? WHERE id=? AND status='sending'"
    ).bind(status, error, nextAttemptAt, status, now, now, id).run();
  }

  async function retryEmailJob({ id, now }) {
    const result = await d1.prepare(
      "UPDATE email_jobs SET status='queued', attempts=0, next_attempt_at=?, error=NULL, updated_at=? WHERE id=? AND status IN ('failed','dead_letter') AND policy_version=1"
    ).bind(now, now, id).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function resetStaleEmailJobs({ before, now }) {
    const result = await d1.prepare(
      "UPDATE email_jobs SET status='uncertain', uncertain_at=?, error='SEND_OUTCOME_UNKNOWN', next_attempt_at=NULL, updated_at=? WHERE status='sending' AND updated_at<?"
    ).bind(now, now, before).run();
    return result.meta?.changes || 0;
  }

  async function cancelEmailJobsForAppointment({ appointmentId, kinds = [], now }) {
    if (!appointmentId || !kinds.length) return 0;
    const placeholders = kinds.map(() => '?').join(',');
    const result = await d1.prepare(
      `UPDATE email_jobs SET status='cancelled', updated_at=? WHERE appointment_id=? AND status='queued' AND kind IN (${placeholders})`
    ).bind(now, appointmentId, ...kinds).run();
    return result.meta?.changes || 0;
  }

  async function recordEmailEvent({ id, eventType, emailId = null, now }) {
    const result = await d1.prepare(
      'INSERT OR IGNORE INTO email_webhook_events(id,event_type,email_id,created_at) VALUES(?,?,?,?)'
    ).bind(id, eventType, emailId, now).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function applyEmailDelivery({ providerMessageId, status = null, eventType, now }) {
    if (!providerMessageId) return false;
    const deliveredAt = eventType === 'email.delivered' ? now : null;
    const bouncedAt = eventType === 'email.bounced' ? now : null;
    const complainedAt = eventType === 'email.complained' ? now : null;
    const result = await d1.prepare(`
      UPDATE email_jobs SET
        status = CASE
          WHEN status='complained' THEN status
          WHEN ?='complained' THEN 'complained'
          WHEN status='bounced' THEN status
          WHEN ?='bounced' THEN 'bounced'
          WHEN status='delivered' THEN status
          WHEN ?='delivered' THEN 'delivered'
          WHEN status='failed' AND ?='accepted' THEN status
          WHEN ? IS NULL THEN status
          ELSE ?
        END,
        accepted_at = CASE WHEN ? IN ('email.sent','email.delivered','email.bounced','email.complained','email.failed','email.delivery_delayed')
          THEN COALESCE(accepted_at, ?) ELSE accepted_at END,
        delivered_at = COALESCE(delivered_at, ?),
        bounced_at = COALESCE(bounced_at, ?),
        complained_at = COALESCE(complained_at, ?),
        last_event_at = ?,
        updated_at = ?
      WHERE provider_message_id = ?
    `).bind(status, status, status, status, status, status, eventType, now, deliveredAt, bouncedAt, complainedAt, now, now, providerMessageId).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function listBookingsForReminder({ from, to, now = Date.now() }) {
    const result = await d1.prepare(`
      SELECT b.*, c.id AS contact_id, c.full_name, c.email, c.locale
      FROM bookings b JOIN contacts c ON c.id=b.contact_id
      WHERE b.status='confirmed' AND b.start_utc>=? AND b.start_utc<=? AND c.email IS NOT NULL
        AND (SELECT COUNT(*) FROM consent_current WHERE contact_id=c.id AND scope IN ('store','contact','transactional_email')
             AND status='granted' AND (expires_at IS NULL OR expires_at>?))=3
      ORDER BY b.start_utc
    `).bind(from, to, now).all();
    return result.results || [];
  }

  async function createLiveTokenReservation({
    id,
    ownerHash,
    sessionId,
    reservedUsdMicros,
    now,
    expiresAt,
    dayStart,
    dayEnd,
    monthStart,
    monthEnd,
    dailyCapUsdMicros,
    monthlyCapUsdMicros,
    maxConcurrent,
    maxPerOwner,
    accountForGateway = false,
    tokenLifetimeMs = 600_000
  }) {
    const result = await d1.prepare(`
      INSERT INTO live_tokens(id,owner_hash,session_id,reserved_usd_micros,status,created_at,expires_at)
      SELECT ?1,?2,?3,?4,'held',?5,?6
      WHERE (
        (SELECT COALESCE(SUM(usd_micros),0) FROM cost_events WHERE created_at>=?7 AND created_at<?13)
        + (SELECT COALESCE(SUM(reserved_usd_micros),0) FROM live_tokens WHERE status='held')
        + (SELECT COALESCE(SUM(reserved_usd_micros),0) FROM spend_reservations WHERE status='held')
        + ?4 <= ?8
      )
      AND (
        (SELECT COALESCE(SUM(usd_micros),0) FROM cost_events WHERE created_at>=?14 AND created_at<?15)
        + (SELECT COALESCE(SUM(reserved_usd_micros),0) FROM live_tokens WHERE status='held')
        + (SELECT COALESCE(SUM(reserved_usd_micros),0) FROM spend_reservations WHERE status='held')
        + ?4 <= ?9
      )
      AND (SELECT COUNT(*) FROM live_tokens WHERE status='held' AND expires_at>?5) < ?10
      AND (SELECT COUNT(*) FROM live_tokens WHERE owner_hash=?2 AND status='held' AND expires_at>?5) < ?11
      AND (SELECT COUNT(*) FROM live_tokens WHERE created_at > (?5 - ?12) AND status IN ('held','reconciled')) < ?10
      ${accountForGateway ? `
        AND (SELECT COUNT(*) FROM voice_gateway_activations WHERE settled_at IS NULL AND lease_until>?5)
          + (SELECT COUNT(*) FROM live_tokens WHERE status='held' AND expires_at>?5) < ?10
        AND NOT EXISTS (SELECT 1 FROM voice_gateway_activations WHERE owner_hash=?2 AND settled_at IS NULL AND lease_until>?5)
      ` : ''}
    `).bind(
      id, ownerHash, sessionId, reservedUsdMicros, now, expiresAt,
      dayStart, dailyCapUsdMicros, monthlyCapUsdMicros, maxConcurrent, maxPerOwner, tokenLifetimeMs,
      dayEnd, monthStart, monthEnd
    ).run();
    return (result.meta?.changes || 0) === 1;
  }

  async function getLiveTokenReservation(id) {
    return d1.prepare('SELECT * FROM live_tokens WHERE id=?').bind(id).first();
  }

  async function getHeldLiveTokenForSession({ ownerHash, sessionId, now }) {
    return d1.prepare(
      "SELECT * FROM live_tokens WHERE owner_hash=? AND session_id=? AND status='held' AND expires_at>? ORDER BY created_at DESC LIMIT 1"
    ).bind(ownerHash, sessionId, now).first();
  }

  async function addLiveTokenReportedUsage({ id, usdMicros, now }) {
    const result = await d1.prepare(
      "UPDATE live_tokens SET reported_usd_micros=COALESCE(reported_usd_micros,0)+? WHERE id=? AND status='held'"
    ).bind(usdMicros, id).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function releaseLiveToken({ id, now }) {
    const result = await d1.prepare(
      "UPDATE live_tokens SET status='reconciled', reconciled_at=? WHERE id=? AND status='held'"
    ).bind(now, id).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function failLiveToken({ id, now }) {
    await d1.prepare("UPDATE live_tokens SET status='failed', reconciled_at=? WHERE id=? AND status='held'").bind(now, id).run();
  }

  async function sumHeldLiveTokens({ since = 0 } = {}) {
    // Count every held reservation until it is explicitly reconciled, failed or
    // settled by the cron. Expired holds are charged conservatively, so they must
    // keep counting against the budget in the meantime.
    const row = await d1.prepare(
      "SELECT COALESCE(SUM(reserved_usd_micros),0) AS total FROM live_tokens WHERE status='held' AND created_at>=?"
    ).bind(since).first();
    return Number(row?.total || 0);
  }

  async function countLiveTokensSince(since) {
    const row = await d1.prepare('SELECT COUNT(*) AS total FROM live_tokens WHERE created_at>=?').bind(since).first();
    return Number(row?.total || 0);
  }

  async function listExpiredLiveTokens({ now, limit = 100 }) {
    const result = await d1.prepare(
      "SELECT * FROM live_tokens WHERE status='held' AND expires_at<=? ORDER BY expires_at LIMIT ?"
    ).bind(now, limit).all();
    return result.results || [];
  }

  async function markLiveTokenExpired({ id, now }) {
    const result = await d1.prepare(
      "UPDATE live_tokens SET status='expired', reconciled_at=? WHERE id=? AND status='held'"
    ).bind(now, id).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function createSpendReservation({
    id,
    kind = 'text',
    ownerHash = null,
    sessionId = null,
    reservedUsdMicros,
    now,
    expiresAt,
    dayStart,
    dayEnd,
    monthStart,
    monthEnd,
    dailyCapUsdMicros,
    monthlyCapUsdMicros
  }) {
    const result = await d1.prepare(`
      INSERT INTO spend_reservations(id,kind,owner_hash,session_id,reserved_usd_micros,status,created_at,expires_at)
      SELECT ?1,?2,?3,?4,?5,'held',?6,?7
      WHERE (
        (SELECT COALESCE(SUM(usd_micros),0) FROM cost_events WHERE created_at>=?8 AND created_at<?11)
        + (SELECT COALESCE(SUM(reserved_usd_micros),0) FROM live_tokens WHERE status='held')
        + (SELECT COALESCE(SUM(reserved_usd_micros),0) FROM spend_reservations WHERE status='held')
        + ?5 <= ?9
      )
      AND (
        (SELECT COALESCE(SUM(usd_micros),0) FROM cost_events WHERE created_at>=?12 AND created_at<?13)
        + (SELECT COALESCE(SUM(reserved_usd_micros),0) FROM live_tokens WHERE status='held')
        + (SELECT COALESCE(SUM(reserved_usd_micros),0) FROM spend_reservations WHERE status='held')
        + ?5 <= ?10
      )
    `).bind(
      id, kind, ownerHash, sessionId, reservedUsdMicros, now, expiresAt,
      dayStart, dailyCapUsdMicros, monthlyCapUsdMicros, dayEnd, monthStart, monthEnd
    ).run();
    return (result.meta?.changes || 0) === 1;
  }

  async function getSpendReservation(id) {
    return d1.prepare('SELECT * FROM spend_reservations WHERE id=?').bind(id).first();
  }

  async function reconcileSpendReservation({ id, reportedUsdMicros, now }) {
    const result = await d1.prepare(
      "UPDATE spend_reservations SET status='reconciled', reported_usd_micros=?, reconciled_at=? WHERE id=? AND status='held'"
    ).bind(reportedUsdMicros, now, id).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function failSpendReservation({ id, now }) {
    const result = await d1.prepare(
      "UPDATE spend_reservations SET status='failed', reconciled_at=? WHERE id=? AND status='held'"
    ).bind(now, id).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function sumHeldSpendReservations({ since = 0 } = {}) {
    const row = await d1.prepare(
      "SELECT COALESCE(SUM(reserved_usd_micros),0) AS total FROM spend_reservations WHERE status='held' AND created_at>=?"
    ).bind(since).first();
    return Number(row?.total || 0);
  }

  async function listExpiredSpendReservations({ now, limit = 100 }) {
    const result = await d1.prepare(
      "SELECT * FROM spend_reservations WHERE status='held' AND kind NOT IN ('live_gateway', 'live_gateway_pilot') AND expires_at<=? ORDER BY expires_at LIMIT ?"
    ).bind(now, limit).all();
    return result.results || [];
  }

  async function markSpendReservationExpired({ id, now }) {
    const result = await d1.prepare(
      "UPDATE spend_reservations SET status='expired', reconciled_at=? WHERE id=? AND status='held'"
    ).bind(now, id).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function countHeldLiveTokens({ now } = {}) {
    const row = await d1.prepare(
      "SELECT COUNT(*) AS total FROM live_tokens WHERE status='held' AND expires_at>?"
    ).bind(now || Date.now()).first();
    return Number(row?.total || 0);
  }

  async function countHeldLiveTokensForOwner({ ownerHash, now } = {}) {
    const row = await d1.prepare(
      "SELECT COUNT(*) AS total FROM live_tokens WHERE owner_hash=? AND status='held' AND expires_at>?"
    ).bind(ownerHash, now || Date.now()).first();
    return Number(row?.total || 0);
  }

  async function countUsableLiveTokens({ since, now = Date.now() } = {}) {
    const cutoff = Number(since) || (now - 600_000);
    const row = await d1.prepare(
      "SELECT COUNT(*) AS total FROM live_tokens WHERE created_at>? AND status IN ('held','reconciled')"
    ).bind(cutoff).first();
    return Number(row?.total || 0);
  }

  async function hasLiveActivityForReservation({ reservationId, now = Date.now() }) {
    if (!reservationId) return false;
    const row = await d1.prepare(
      "SELECT COUNT(*) AS total FROM ops_events WHERE event='live.activity' AND created_at>=? AND detail LIKE ?"
    ).bind(now - 30 * 86_400_000, `%${reservationId}%`).first();
    return Number(row?.total || 0) > 0;
  }

  async function countActiveSessions(now = Date.now()) {
    const row = await d1.prepare('SELECT COUNT(*) AS total FROM sessions WHERE expires_at>?').bind(now).first();
    return Number(row?.total || 0);
  }

  async function acquireLiveSessionLease({ sessionId, ownerHash, tokenId, now, expiresAt, maxConcurrent, maxPerOwner }) {
    const result = await d1.prepare(`
      INSERT INTO live_session_leases(session_id,owner_hash,token_id,created_at,expires_at)
      SELECT ?1,?2,?3,?4,?5
      WHERE (SELECT COUNT(*) FROM live_session_leases WHERE session_id<>?1 AND expires_at>?4) < ?6
        AND (SELECT COUNT(*) FROM live_session_leases WHERE owner_hash=?2 AND session_id<>?1 AND expires_at>?4) < ?7
      ON CONFLICT(session_id) DO UPDATE SET
        owner_hash=excluded.owner_hash,
        token_id=excluded.token_id,
        created_at=excluded.created_at,
        expires_at=excluded.expires_at
    `).bind(sessionId, ownerHash, tokenId, now, expiresAt, maxConcurrent, maxPerOwner).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function deleteLiveSessionLease(sessionId, tokenId = null) {
    const result = tokenId
      ? await d1.prepare('DELETE FROM live_session_leases WHERE session_id=? AND token_id=?').bind(sessionId, tokenId).run()
      : await d1.prepare('DELETE FROM live_session_leases WHERE session_id=?').bind(sessionId).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function shortenLiveSessionLease(sessionId, tokenId, expiresAt) {
    const result = await d1.prepare(`
      UPDATE live_session_leases SET expires_at=MIN(expires_at, ?3)
      WHERE session_id=?1 AND token_id=?2 AND expires_at>?3
    `).bind(sessionId, tokenId, expiresAt).run();
    return (result.meta?.changes || 0) > 0;
  }

  async function countLiveSessionLeases({ now, ownerHash = null } = {}) {
    const row = ownerHash
      ? await d1.prepare('SELECT COUNT(*) AS total FROM live_session_leases WHERE owner_hash=? AND expires_at>?').bind(ownerHash, now || Date.now()).first()
      : await d1.prepare('SELECT COUNT(*) AS total FROM live_session_leases WHERE expires_at>?').bind(now || Date.now()).first();
    return Number(row?.total || 0);
  }

  async function cleanup({ now, rateWindowMs, emailMetadataDays = 30 }) {
    const expiredSessions = await deleteExpiredSessions(now);
    const staleRates = await d1.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(now - rateWindowMs).run();
    const staleLeases = await d1.prepare('DELETE FROM live_session_leases WHERE expires_at < ?').bind(now).run();
    const oldEvents = await d1.prepare('DELETE FROM ops_events WHERE created_at < ?').bind(now - 30 * 86_400_000).run();
    const staleEmailJobs = await resetStaleEmailJobs({ before: now - 10 * 60_000, now });
    const emailRetentionMs = Math.max(30, Math.min(3650, Number(emailMetadataDays) || 30)) * 86_400_000;
    const oldEmailJobs = await d1.prepare(
      "DELETE FROM email_jobs WHERE created_at < ? AND status NOT IN ('queued','sending')"
    ).bind(now - emailRetentionMs).run();
    const oldEmailEvents = await d1.prepare(
      'DELETE FROM email_webhook_events WHERE created_at < ?'
    ).bind(now - emailRetentionMs).run();
    const expiredRecoveryCodes = await d1.prepare(
      'UPDATE appointment_recovery_challenges SET encrypted_code=NULL WHERE expires_at<=? AND encrypted_code IS NOT NULL'
    ).bind(now).run();
    const expiredRecoveryCapabilities = await d1.prepare(
      'DELETE FROM appointment_recovery_capabilities WHERE expires_at<=?'
    ).bind(now).run();
    const oldRecoveryChallenges = await d1.prepare(
      'DELETE FROM appointment_recovery_challenges WHERE expires_at<?'
    ).bind(now - 30 * 86_400_000).run();
    return {
      expiredSessions,
      staleRateBuckets: staleRates.meta?.changes || 0,
      staleLiveLeases: staleLeases.meta?.changes || 0,
      oldOpsEvents: oldEvents.meta?.changes || 0,
      staleEmailJobs,
      oldEmailJobs: oldEmailJobs.meta?.changes || 0,
      oldEmailEvents: oldEmailEvents.meta?.changes || 0,
      expiredRecoveryCodes: expiredRecoveryCodes.meta?.changes || 0,
      expiredRecoveryCapabilities: expiredRecoveryCapabilities.meta?.changes || 0,
      oldRecoveryChallenges: oldRecoveryChallenges.meta?.changes || 0
    };
  }

  return {
    raw: d1,
    health,
    createSession,
    getSession,
    getSessionForOwner,
    updateSession,
    updateSessionSummary,
    appendMessage,
    appendGatewayTurn,
    confirmGatewayDelivery,
    cancelGatewayDelivery,
    appendTextTurn,
    getTextTurn,
    listMessages,
    listSessions,
    deleteExpiredSessions,
    getControls,
    getControl,
    setControl,
    getCostSince,
    getCostBetween,
    getCostTotal,
    recordCost,
    listCostEvents,
    checkRateLimit,
    logEvent,
    listOpsEvents,
    claimAction,
    acquireConversation,
    releaseConversation,
    releaseFailedChatClaim,
    createContact,
    getContact,
    listContacts,
    findContactByEmail,
    createConsent,
    listConsents,
    listAllConsents,
    createInquiry,
    getInquiry,
    findInquiryByClientRequest,
    listInquiries,
    listAdminInquiries,
    updateAdminInquiry,
    receptionistOverview,
    receptionistOperationalHealth,
    receptionistPrivacyInventory,
    receptionistRetentionPreview,
    getEmailJobContactId,
    createBooking,
    getBookingForOwner,
    findBookingByOwnerIdempotency,
    listOverlappingBookings,
    listBookingsForOwner,
    updateBookingCalendar,
    rescheduleBooking,
    addEmailJob,
    getEmailJob,
    getEmailJobByDedupeKey,
    listEmailJobs,
    listAdminEmailJobs,
    listDueEmailJobs,
    claimEmailJob,
    markEmailJobAccepted,
    markEmailJobFailure,
    retryEmailJob,
    resetStaleEmailJobs,
    cancelEmailJobsForAppointment,
    recordEmailEvent,
    applyEmailDelivery,
    listBookingsForReminder,
    createLiveTokenReservation,
    getLiveTokenReservation,
    getHeldLiveTokenForSession,
    addLiveTokenReportedUsage,
    releaseLiveToken,
    createSpendReservation,
    getSpendReservation,
    reconcileSpendReservation,
    failSpendReservation,
    sumHeldSpendReservations,
    listExpiredSpendReservations,
    markSpendReservationExpired,
    countHeldLiveTokens,
    countHeldLiveTokensForOwner,
    countUsableLiveTokens,
    acquireLiveSessionLease,
    deleteLiveSessionLease,
    shortenLiveSessionLease,
    countLiveSessionLeases,
    countActiveSessions,
    hasLiveActivityForReservation,
    failLiveToken,
    sumHeldLiveTokens,
    countLiveTokensSince,
    listExpiredLiveTokens,
    markLiveTokenExpired,
    cancelBooking,
    listBookings,
    listAdminBookings,
    audit,
    listAudit,
    listKnowledgeOverrides,
    upsertKnowledgeOverride,
    deleteKnowledgeOverride,
    createBetaTester,
    getBetaTester,
    listBetaTesters,
    findActiveBetaTesterByHash,
    revokeBetaTester,
    cleanup
  };
}
