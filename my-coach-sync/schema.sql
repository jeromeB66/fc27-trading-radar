CREATE TABLE IF NOT EXISTS family_sync (
  family_id TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  payload TEXT,
  updated_at TEXT NOT NULL
);
