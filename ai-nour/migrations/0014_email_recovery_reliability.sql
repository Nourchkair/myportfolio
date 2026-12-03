-- Phase 2.9.6: explicit email-provider lifecycle and narrowly scoped recovery.
ALTER TABLE email_jobs ADD COLUMN accepted_at INTEGER;
ALTER TABLE email_jobs ADD COLUMN uncertain_at INTEGER;
ALTER TABLE email_jobs ADD COLUMN recovery_challenge_id TEXT;

-- Preserve historical provider-acceptance semantics while making them explicit.
UPDATE email_jobs
SET status='accepted', accepted_at=COALESCE(sent_at, updated_at)
WHERE status='sent';

CREATE TABLE IF NOT EXISTS appointment_recovery_challenges (
  id TEXT PRIMARY KEY,
  appointment_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  encrypted_code TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  verified_session_id TEXT
);
CREATE INDEX IF NOT EXISTS appointment_recovery_expiry
  ON appointment_recovery_challenges(expires_at, consumed_at);
CREATE INDEX IF NOT EXISTS appointment_recovery_appointment
  ON appointment_recovery_challenges(appointment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS appointment_recovery_capabilities (
  token_hash TEXT PRIMARY KEY,
  appointment_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  owner_hash TEXT NOT NULL,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS appointment_recovery_capability_expiry
  ON appointment_recovery_capabilities(expires_at, revoked_at);
