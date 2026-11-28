-- Default Live voice sessions to 10 minutes. The provider supports audio-only
-- sessions up to 15 minutes, but this release intentionally caps Nupa at 600s.
INSERT INTO controls(key, value, updated_at)
VALUES ('live_session_seconds', '600', CAST(strftime('%s','now') AS INTEGER) * 1000)
ON CONFLICT(key) DO UPDATE SET value='600', updated_at=excluded.updated_at;
