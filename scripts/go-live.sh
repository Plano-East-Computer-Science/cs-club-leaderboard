#!/usr/bin/env bash
# Moves the club-os build onto the live site (peshcompsci.org, database cs-club).
# Run it yourself, from Git Bash, in a clean checkout of `main` after club-os is merged into it.
# It stops on the first error and asks for GO before it changes anything live.
# Step by step and rollback: docs/go-live.md.
set -euo pipefail

DB=cs-club
STAMP=$(date +%Y%m%d-%H%M)
mkdir -p backups   # gitignored: a backup holds member emails

echo "== 1/7 Local checks (tests and build)"
npm ci
npm test
npm run build

echo "== 2/7 Backup of the live database"
npx wrangler d1 time-travel info "$DB" | tee "backups/live-$STAMP-bookmark.txt"
npx wrangler d1 export "$DB" --remote --output "backups/live-$STAMP.sql"
echo "Saved backups/live-$STAMP.sql and the Time Travel bookmark in backups/live-$STAMP-bookmark.txt"
read -r -p "Type GO to change the live database and deploy: " answer
[ "$answer" = "GO" ] || { echo "Stopped. Nothing live was changed."; exit 1; }

# Columns first: CREATE TABLE IF NOT EXISTS never adds a column to a table that exists.
# 001 and 002 are skipped on purpose (002 drops an old table). "duplicate column name"
# means already applied and "no such table" means schema.sql creates it with the column;
# both are safe to skip. Same rule as the dev deploy (.github/workflows/deploy-dev.yml).
echo "== 3/7 New columns"
for f in worker/migrations/*.sql; do
  n=$(basename "$f" | cut -c1-3)
  [ "$((10#$n))" -ge 4 ] || continue
  grep -E '^ALTER TABLE .* ADD COLUMN' "$f" | while IFS= read -r stmt; do
    if out=$(npx wrangler d1 execute "$DB" --remote --command "$stmt" 2>&1); then
      echo "applied: $stmt"
    elif echo "$out" | grep -qE 'duplicate column name|no such table'; then
      echo "skipped: $stmt"
    else
      echo "$out"; exit 1
    fi
  done
done

echo "== 4/7 New tables and indexes"
npx wrangler d1 execute "$DB" --remote --file worker/schema.sql

# Content only. Never seed.sql, seed-demo-standings.sql or seed-cycles.sql: they add made-up members.
echo "== 5/7 Content (problems, Practice steps, data challenges, duel packs)"
for f in worker/seed-problems.sql worker/seed-rungs.sql worker/seed-data-arena.sql worker/seed-packs.sql; do
  npx wrangler d1 execute "$DB" --remote --file "$f"
done

echo "== 6/7 Deploy"
npx wrangler deploy

echo "== 7/7 Smoke checks"
fail=0
check() { code=$(curl -s -o /dev/null -w '%{http_code}' "https://peshcompsci.org$1"); echo "$code $1"; [ "$code" = "$2" ] || fail=1; }
check / 200
check /practice 200
check /play 200
check /future 200
check /compete 200
check /api/club 200
check /api/board 200
check /api/play/board 200
check /api/lessons/progress 401
[ "$fail" = 0 ] && echo "Live and answering." || echo "A check failed. See docs/go-live.md, Roll back."
