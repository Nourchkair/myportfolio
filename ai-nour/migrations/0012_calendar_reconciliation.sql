ALTER TABLE crm_operations ADD COLUMN booking_id TEXT;
ALTER TABLE crm_operations ADD COLUMN inquiry_id TEXT;
ALTER TABLE crm_operations ADD COLUMN contact_id TEXT;
ALTER TABLE crm_operations ADD COLUMN calendar_event_id TEXT;
ALTER TABLE crm_operations ADD COLUMN calendar_timezone TEXT;
ALTER TABLE crm_operations ADD COLUMN meet_required INTEGER NOT NULL DEFAULT 1;
ALTER TABLE crm_operations ADD COLUMN reconcile_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE crm_operations ADD COLUMN last_checked_at INTEGER;
CREATE INDEX crm_operations_calendar_event ON crm_operations(calendar_event_id);
