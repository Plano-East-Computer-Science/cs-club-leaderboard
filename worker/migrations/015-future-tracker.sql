-- Launch A2: the Future door's tracker. Additive: one new table, nothing else touched.
CREATE TABLE IF NOT EXISTS future_tracker (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id         TEXT    NOT NULL,
  data       TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, id)
);
