-- Launch F3: mentor match. A member asks for a mentor in a topic; an officer pairs them with a graduate.
CREATE TABLE IF NOT EXISTS mentor_requests (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic      TEXT    NOT NULL,
  status     TEXT    NOT NULL DEFAULT 'open',
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_mentor_requests_status ON mentor_requests(status, created_at);
CREATE TABLE IF NOT EXISTS mentor_matches (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alumni_id  INTEGER NOT NULL REFERENCES alumni(id) ON DELETE CASCADE,
  topic      TEXT    NOT NULL,
  semester   TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, alumni_id, semester)
);
