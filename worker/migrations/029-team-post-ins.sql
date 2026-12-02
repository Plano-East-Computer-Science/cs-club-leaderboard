-- Launch F2: "I'm in" replies on teammate posts. Additive. Hiding a post reuses team_posts.status ('hidden').
CREATE TABLE IF NOT EXISTS team_post_ins (
  post_id    INTEGER NOT NULL REFERENCES team_posts(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (post_id, user_id)
);
