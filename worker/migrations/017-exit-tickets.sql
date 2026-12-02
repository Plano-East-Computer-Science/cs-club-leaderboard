-- Launch B1: the exit ticket on a meeting's close block. Additive: one new table, nothing else touched.
CREATE TABLE IF NOT EXISTS exit_tickets (
  room_code  TEXT    NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
  question   TEXT    NOT NULL,
  answer     TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (room_code, user_id)
);
