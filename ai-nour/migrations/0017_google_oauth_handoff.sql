CREATE TABLE IF NOT EXISTS google_oauth_handoffs (
  id TEXT PRIMARY KEY,
  state_hash TEXT NOT NULL UNIQUE,
  verifier_cipher TEXT,
  scopes_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'exchanging', 'complete', 'retrieved', 'failed')),
  refresh_token_cipher TEXT,
  error_code TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  completed_at INTEGER,
  retrieved_at INTEGER
);

CREATE INDEX IF NOT EXISTS google_oauth_handoffs_expiry
  ON google_oauth_handoffs(expires_at);

CREATE INDEX IF NOT EXISTS google_oauth_handoffs_ready
  ON google_oauth_handoffs(status, completed_at DESC);
