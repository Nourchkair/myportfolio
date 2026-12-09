import { generateOwnerToken, sha256Hex, timingSafeEqual } from '../auth/secure.js';
import { readFlags } from '../controls/flags.js';
import { readPolicy } from './receptionist-policy.js';
import { productionCapabilityEnabled } from '../controls/receptionist-capabilities.js';
import { isContactErasureSuppressed } from '../privacy/erasure.js';
import { encryptRecoveryCode, generateRecoveryCode, recoveryCodeHash } from './appointment-recovery-crypto.js';

const WINDOW_MS = 10 * 60_000;
const CHALLENGE_MS = 10 * 60_000;
const CAPABILITY_MS = 15 * 60_000;
const REFERENCE = /^[a-f0-9-]{36}$/i;
const EMAIL = /^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i;
const GENERIC = Object.freeze({
  en: 'If the appointment can be verified, a code will be sent to its stored email address.',
  fr: 'Si le rendez-vous peut être vérifié, un code sera envoyé à l’adresse courriel déjà enregistrée.'
});

function locale(value) { return value === 'fr' ? 'fr' : 'en'; }
function validReference(value) { return typeof value === 'string' && REFERENCE.test(value); }

export function createAppointmentRecoveryService({ db, config, email, crm, clientKey, clock = Date.now }) {
  async function rateAllowed({ phase, reference, client }) {
    const now = clock();
    const buckets = [
      { bucket: `recovery:${phase}:global`, limit: 200 },
      { bucket: `recovery:${phase}:client:${await sha256Hex(client || 'local')}`, limit: phase === 'request' ? 5 : 15 },
      { bucket: `recovery:${phase}:appointment:${await sha256Hex(reference || 'invalid')}`, limit: phase === 'request' ? 3 : 10 }
    ];
    const results = await Promise.all(buckets.map(({ bucket, limit }) => db.checkRateLimit({ bucket, limit, windowMs: WINDOW_MS, now })));
    return results.every((result) => result.allowed);
  }

  async function eligibleToIssue() {
    if (!config.crmWritesEnabled || !config.email.sendEnabled || !productionCapabilityEnabled(config, 'appointment_recovery')
      || !productionCapabilityEnabled(config, 'transactional_email')
      || config.email.provider !== 'resend' || !config.email.resendApiKey || !config.email.resendFrom
      || !config.email.recoverySecret || config.email.recoverySecret.length < 32) return false;
    const [flags, policy] = await Promise.all([readFlags(db), readPolicy(db)]);
    return flags.receptionist_appointment_recovery_enabled
      && flags.receptionist_transactional_emails_enabled
      && flags.receptionist_changes_enabled
      && policy.selfService;
  }

  async function request({ body, client }) {
    const reference = validReference(body?.reference) ? body.reference.toLowerCase() : 'invalid';
    const requestedLocale = locale(body?.locale);
    const challengeId = crypto.randomUUID();
    const generic = { ok: true, challengeId, message: GENERIC[requestedLocale] };
    try {
      const allowed = await rateAllowed({ phase: 'request', reference, client });
      if (!allowed || !validReference(body?.reference) || typeof body?.email !== 'string'
        || body.email.length > 254 || !EMAIL.test(body.email.trim()) || !(await eligibleToIssue())) return generic;
      const now = clock();
      const booking = await db.raw.prepare(`SELECT b.id,b.contact_id,b.start_utc,b.status,c.email,c.locale
        FROM bookings b JOIN contacts c ON c.id=b.contact_id
        WHERE b.id=? AND lower(c.email)=? AND b.status='confirmed' AND b.start_utc>?`)
        .bind(reference, body.email.trim().toLowerCase(), now).first();
      if (!booking) return generic;
      if (await isContactErasureSuppressed(db.raw, booking.contact_id)) return generic;
      const consent = await db.raw.prepare(`SELECT COUNT(*) AS total FROM consent_current
        WHERE contact_id=? AND scope IN ('store','contact','transactional_email') AND status='granted' AND (expires_at IS NULL OR expires_at>?)`)
        .bind(booking.contact_id, now).first();
      if (Number(consent?.total) !== 3) return generic;

      const code = generateRecoveryCode();
      const [codeHash, encryptedCode] = await Promise.all([
        recoveryCodeHash(config.email.recoverySecret, challengeId, code),
        encryptRecoveryCode(config.email.recoverySecret, challengeId, code)
      ]);
      await db.raw.batch([
        db.raw.prepare(`UPDATE appointment_recovery_challenges SET consumed_at=?,encrypted_code=NULL
          WHERE appointment_id=? AND consumed_at IS NULL AND expires_at>?`).bind(now, booking.id, now),
        db.raw.prepare(`INSERT INTO appointment_recovery_challenges(id,appointment_id,code_hash,encrypted_code,attempts,max_attempts,created_at,expires_at,consumed_at)
          VALUES(?,?,?, ?,0,5,?,?,NULL)`).bind(challengeId, booking.id, codeHash, encryptedCode, now, now + CHALLENGE_MS)
      ]);
      const queued = await email.enqueue({
        db,
        kind: 'appointment_recovery_verification',
        to: booking.email,
        dedupeKey: `recovery:${challengeId}`,
        appointmentId: booking.id,
        recoveryChallengeId: challengeId,
        now
      });
      if (!queued?.queued) {
        await db.raw.prepare('UPDATE appointment_recovery_challenges SET consumed_at=?,encrypted_code=NULL WHERE id=? AND consumed_at IS NULL')
          .bind(clock(), challengeId).run();
      }
      return { ...generic, _queued: Boolean(queued?.queued) };
    } catch {
      return generic;
    }
  }

  async function verify({ body, client }) {
    const reference = validReference(body?.reference) ? body.reference.toLowerCase() : 'invalid';
    const result = { ok: true, verified: false };
    try {
      if (!(await rateAllowed({ phase: 'verify', reference, client })) || !validReference(body?.reference)
        || typeof body?.challengeId !== 'string' || !/^[a-f0-9-]{36}$/i.test(body.challengeId)
        || typeof body?.code !== 'string' || !/^\d{6}$/.test(body.code)
        || !(await eligibleToIssue())) return result;
      const now = clock();
      const challenge = await db.raw.prepare(`SELECT r.id,r.code_hash,r.appointment_id,b.owner_hash,b.contact_id,b.status,b.start_utc
        FROM appointment_recovery_challenges r JOIN bookings b ON b.id=r.appointment_id
        JOIN contacts c ON c.id=b.contact_id
        WHERE r.id=? AND r.appointment_id=? AND r.consumed_at IS NULL AND r.expires_at>? AND r.attempts<r.max_attempts
          AND b.status='confirmed' AND b.start_utc>? AND EXISTS (
          SELECT 1 FROM consent_current cc WHERE cc.contact_id=c.id AND cc.scope IN ('store','contact','transactional_email')
            AND cc.status='granted' AND (cc.expires_at IS NULL OR cc.expires_at>?)
          GROUP BY cc.contact_id HAVING COUNT(*)=3
        )`).bind(body.challengeId, reference, now, now, now).first();
      if (!challenge) return result;
      const expected = await recoveryCodeHash(config.email.recoverySecret, challenge.id, body.code);
      const correct = timingSafeEqual(expected, challenge.code_hash);
      const capability = generateOwnerToken(32);
      const tokenHash = await sha256Hex(capability);
      const sessionId = crypto.randomUUID();
      const expiresAt = now + CAPABILITY_MS;
      const changed = await db.raw.batch([
        db.raw.prepare(`UPDATE appointment_recovery_challenges SET attempts=attempts+1,
          consumed_at=CASE WHEN ?=1 THEN ? ELSE consumed_at END,
          encrypted_code=CASE WHEN ?=1 OR attempts+1>=max_attempts THEN NULL ELSE encrypted_code END,
          verified_session_id=CASE WHEN ?=1 THEN ? ELSE verified_session_id END
          WHERE id=? AND appointment_id=? AND consumed_at IS NULL AND expires_at>? AND attempts<max_attempts
            AND EXISTS (SELECT 1 FROM bookings b WHERE b.id=? AND b.status='confirmed' AND b.start_utc>?)`)
          .bind(Number(correct), now, Number(correct), Number(correct), sessionId, challenge.id, reference, now, reference, now),
        db.raw.prepare(`INSERT INTO sessions(id,owner_hash,locale,summary,state_json,turn_count,created_at,updated_at,expires_at)
          SELECT ?,?,'auto','',?,0,?,?,? WHERE ?=1 AND EXISTS (
            SELECT 1 FROM appointment_recovery_challenges WHERE id=? AND consumed_at=? AND verified_session_id=?
          )`).bind(sessionId, challenge.owner_hash, JSON.stringify({ recovery: true }), now, now, expiresAt, Number(correct), challenge.id, now, sessionId),
        db.raw.prepare(`INSERT INTO appointment_recovery_capabilities(token_hash,appointment_id,owner_hash,session_id,created_at,expires_at,revoked_at)
          SELECT ?,?,?,?, ?,?,NULL WHERE ?=1 AND EXISTS (SELECT 1 FROM sessions WHERE id=? AND expires_at>?)`)
          .bind(tokenHash, challenge.appointment_id, challenge.owner_hash, sessionId, now, expiresAt, Number(correct), sessionId, now)
      ]);
      if (!correct || changed[0]?.meta?.changes !== 1 || changed[1]?.meta?.changes !== 1 || changed[2]?.meta?.changes !== 1) return result;
      const appointment = await crm.recoveredAppointment({ capability });
      return { ok: true, verified: true, capability, expiresAt, appointment };
    } catch {
      return result;
    }
  }

  async function statistics(now = clock()) {
    const row = await db.raw.prepare(`SELECT
      (SELECT COUNT(*) FROM appointment_recovery_challenges WHERE created_at>=?) AS challenges_24h,
      (SELECT COUNT(*) FROM appointment_recovery_challenges WHERE created_at>=? AND consumed_at IS NOT NULL) AS consumed_24h,
      (SELECT COUNT(*) FROM appointment_recovery_challenges WHERE created_at>=? AND attempts>=max_attempts) AS locked_24h,
      (SELECT COUNT(*) FROM appointment_recovery_challenges WHERE expires_at>? AND consumed_at IS NULL AND attempts<max_attempts) AS active_challenges,
      (SELECT COUNT(*) FROM appointment_recovery_capabilities WHERE expires_at>? AND revoked_at IS NULL) AS active_capabilities`)
      .bind(now - 86_400_000, now - 86_400_000, now - 86_400_000, now, now).first();
    return Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key, Number(value || 0)]));
  }

  return {
    requestCode: ({ body, client }) => request({ body, client }),
    verify,
    eligibleToIssue,
    statistics
  };
}
