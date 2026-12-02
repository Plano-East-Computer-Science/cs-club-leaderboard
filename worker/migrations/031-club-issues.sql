-- Launch G1: cached "good first issue" list for the club's own repo (settings key club_repo).
-- Owned by worker/hub/club-repo.js. Migration 031.
CREATE TABLE IF NOT EXISTS club_issues (
  repo       TEXT PRIMARY KEY,
  issues     TEXT NOT NULL DEFAULT '[]',
  error      TEXT NOT NULL DEFAULT '',
  checked_at INTEGER NOT NULL DEFAULT 0
);
