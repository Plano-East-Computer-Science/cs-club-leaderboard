-- Launch B2: in-progress Play games, so a puzzle started on one device continues on another.
CREATE TABLE IF NOT EXISTS play_states (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game    TEXT    NOT NULL,
  date    TEXT    NOT NULL,
  state   TEXT    NOT NULL,   -- the game's own JSON
  at      INTEGER NOT NULL,   -- browser clock in ms; the latest write wins
  PRIMARY KEY (user_id, game, date)
);
