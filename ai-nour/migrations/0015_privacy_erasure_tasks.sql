PRAGMA foreign_keys = ON;

-- This migration adds request/task state only. Nothing is deleted or scheduled
-- by schema installation; enforcement has separate environment and policy gates.
CREATE TABLE privacy_deletion_requests (
  id TEXT PRIMARY KEY,
  contact_id TEXT,
  subject_hash TEXT NOT NULL,
  owner_hash TEXT,
  session_id TEXT,
  request_key_hash TEXT NOT NULL,
  source TEXT NOT NULL CHECK(source IN ('owner','admin','retention')),
  status TEXT NOT NULL CHECK(status IN ('requested','approved','processing','partial','completed','rejected')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  approved_at INTEGER,
  approved_by TEXT,
  completed_at INTEGER
);
CREATE UNIQUE INDEX privacy_deletion_request_key
  ON privacy_deletion_requests(request_key_hash);
CREATE INDEX privacy_deletion_contact
  ON privacy_deletion_requests(contact_id, status, created_at DESC);
CREATE INDEX privacy_deletion_status
  ON privacy_deletion_requests(status, updated_at DESC);
CREATE INDEX privacy_deletion_subject_tombstone
  ON privacy_deletion_requests(subject_hash, status);
CREATE UNIQUE INDEX privacy_deletion_active_contact
  ON privacy_deletion_requests(contact_id)
  WHERE contact_id IS NOT NULL AND status IN ('requested','approved','processing','partial');

CREATE TABLE privacy_deletion_tasks (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES privacy_deletion_requests(id) ON DELETE CASCADE,
  target TEXT NOT NULL CHECK(target IN ('d1_records','diagnostic_logs','google_sheets','google_calendar','resend_retention','admin_inbox')),
  status TEXT NOT NULL CHECK(status IN ('pending','running','verified','manual_required','retained_external','failed')),
  payload_json TEXT NOT NULL DEFAULT '{}',
  attempts INTEGER NOT NULL DEFAULT 0,
  outcome_code TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  verified_at INTEGER,
  UNIQUE(request_id, target)
);
CREATE INDEX privacy_deletion_tasks_work
  ON privacy_deletion_tasks(request_id, status, target);
