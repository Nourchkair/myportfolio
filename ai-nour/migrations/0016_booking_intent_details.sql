-- Retain only the minimum booking fields needed to reconcile an uncertain
-- Calendar result before the linked CRM records have been committed.
ALTER TABLE crm_operations ADD COLUMN booking_details TEXT;
