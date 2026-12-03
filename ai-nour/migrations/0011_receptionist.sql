CREATE TABLE crm_confirmations (
  token_hash TEXT PRIMARY KEY,
  owner_hash TEXT NOT NULL,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  request_key TEXT NOT NULL,
  details_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  claim_id TEXT
);
CREATE INDEX crm_confirmations_expiry ON crm_confirmations(expires_at);

-- The operation row also serves as a provisional interval lock. Only a hold
-- which has not begun a provider mutation may expire automatically.
CREATE TABLE crm_operations (
  id TEXT PRIMARY KEY,
  owner_hash TEXT NOT NULL,
  request_key TEXT NOT NULL,
  action TEXT NOT NULL,
  details_hash TEXT NOT NULL,
  target_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('held','applying','done','failed','uncertain')),
  start_utc INTEGER,
  end_utc INTEGER,
  buffer_ms INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  finished_at INTEGER,
  outcome TEXT,
  UNIQUE(owner_hash, request_key)
);
CREATE INDEX crm_operations_locks ON crm_operations(state, start_utc, end_utc);
CREATE INDEX crm_operations_target ON crm_operations(target_id, state);
CREATE INDEX crm_operations_daily ON crm_operations(finished_at, state, action);
ALTER TABLE bookings ADD COLUMN buffer_ms INTEGER NOT NULL DEFAULT 900000;
ALTER TABLE bookings ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE email_jobs ADD COLUMN booking_revision INTEGER;
ALTER TABLE email_jobs ADD COLUMN policy_version INTEGER NOT NULL DEFAULT 0;

-- Legacy 'email' grants are not silently promoted to transactional consent.
CREATE VIEW consent_current AS
SELECT c.* FROM consents c WHERE c.id=(SELECT latest.id FROM consents latest
  WHERE latest.contact_id=c.contact_id AND latest.scope=c.scope
  ORDER BY latest.captured_at DESC, latest.id DESC LIMIT 1);
