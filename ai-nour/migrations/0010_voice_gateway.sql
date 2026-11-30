CREATE TABLE voice_gateway_activations (
  id TEXT PRIMARY KEY,
  owner_hash TEXT NOT NULL,
  session_id TEXT NOT NULL,
  model TEXT NOT NULL,
  period_end INTEGER NOT NULL,
  admitted_at INTEGER NOT NULL,
  lease_until INTEGER NOT NULL,
  started_at INTEGER,
  covered_until INTEGER,
  stopped_at INTEGER,
  used_ms INTEGER NOT NULL DEFAULT 0,
  settled_at INTEGER
);
CREATE INDEX voice_gateway_owner_period ON voice_gateway_activations(owner_hash, period_end);
CREATE INDEX voice_gateway_leases ON voice_gateway_activations(settled_at, lease_until);
