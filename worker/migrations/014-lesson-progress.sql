-- AP CSA lesson progress (worker/hub/learn-next.js). Additive: one new table.
CREATE TABLE IF NOT EXISTS lesson_progress (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course     TEXT    NOT NULL,
  lesson     TEXT    NOT NULL,
  step       INTEGER NOT NULL DEFAULT 0,
  done_at    TEXT,
  updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, course, lesson)
);
