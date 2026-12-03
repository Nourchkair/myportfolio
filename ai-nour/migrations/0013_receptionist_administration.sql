ALTER TABLE inquiries ADD COLUMN follow_up_status TEXT NOT NULL DEFAULT 'new';
ALTER TABLE inquiries ADD COLUMN internal_notes TEXT;
ALTER TABLE inquiries ADD COLUMN reviewed_at INTEGER;
ALTER TABLE inquiries ADD COLUMN resolved_at INTEGER;
CREATE INDEX inquiries_follow_up_status ON inquiries(follow_up_status, created_at DESC);
