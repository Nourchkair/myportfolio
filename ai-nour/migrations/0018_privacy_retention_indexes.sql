-- Support bounded, scheduled age-based retention queries. This migration is
-- additive and does not modify or delete existing records.
CREATE INDEX IF NOT EXISTS contacts_retention_age
  ON contacts(created_at,id);
CREATE INDEX IF NOT EXISTS inquiries_retention_age
  ON inquiries(created_at,id);
CREATE INDEX IF NOT EXISTS bookings_retention_end
  ON bookings(status,end_utc,id);
CREATE INDEX IF NOT EXISTS bookings_retention_cancelled
  ON bookings(status,updated_at,id);
CREATE INDEX IF NOT EXISTS consents_retention_age
  ON consents(captured_at,id);
CREATE INDEX IF NOT EXISTS email_jobs_retention_age
  ON email_jobs(created_at,status,id);
