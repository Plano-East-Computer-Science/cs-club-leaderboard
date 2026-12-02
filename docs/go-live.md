# Going live: dev (club-os) to peshcompsci.org

About 20 minutes. You run it; it needs your Cloudflare login (`npx wrangler login` once).

## Before

1. On dev, sign in and walk the test steps of waves 9 to 14 in `docs/dev-waves.md`, at least:
   Present on projector with the teacher PC's two monitors, Play Live with two phones, an AP CSA
   lesson saving progress, a Future tracker item, and your own profile at /me.
2. Merge club-os into main: open a PR from `club-os` to `main` on GitHub and merge it. Pushing
   or merging does not deploy anything.
3. In a clean checkout of `main`, in Git Bash: `bash scripts/go-live.sh`.

## What the script does

1. `npm ci`, `npm test`, `npm run build`. Stops on any failure.
2. Saves the live database to `backups/live-<time>.sql` and its Time Travel bookmark to
   `backups/live-<time>-bookmark.txt`, then waits for you to type `GO`.
3. Adds new columns from migrations 004 onward, one at a time (001 and 002 are skipped; 002 drops
   an old table). Already-there and not-yet-created columns are skipped safely.
4. Runs `worker/schema.sql`: creates every new table and index. It never drops or changes data.
5. Loads content only: problems, Practice steps, data challenges, duel packs. Never the demo
   members (`seed.sql`, `seed-demo-standings.sql`, `seed-cycles.sql`).
6. `npx wrangler deploy` (the Room Durable Object is created on this first deploy).
7. Smoke checks nine URLs and prints which answered.

## Secrets live needs (check with `npx wrangler secret list`)

| Secret | Why | If missing |
| --- | --- | --- |
| `SESSION_SECRET` | signs sign-in cookies | sign-in breaks: set it before deploy |
| `ADMIN_PASSWORD` | the break-glass HQ password | no emergency officer access |
| `RESEND_API_KEY` | sign-in codes by email and the digest | email sign-in and the digest do not send |
| `GOOGLE_CLIENT_ID` | Sign in with Google | only email sign-in works. Also add `https://peshcompsci.org` as an authorized JavaScript origin in the Google Cloud console |
| `INGEST_TOKEN` | the weekly opportunity scraper | scraper uploads are refused |
| `GITHUB_TOKEN` (optional) | repo stats on projects | stats refresh more slowly |

Set one with `npx wrangler secret put NAME` and paste the value when it asks.

## Right after

1. Make the first lead (DEPLOY.md, "Officer accounts"): sign in once at /signin, then open /hq with
   the shared password and set your role to lead.
2. HQ Home shows the launch checklist. Work down it: meeting time, officers, Classroom code,
   meetings calendar, competition dates, deadlines on opportunities, a first build cycle, squads.
3. The real members from the old site keep their points: the leaderboard tables are unchanged.

## Roll back

- **Code:** `npx wrangler rollback` puts the previous Worker version back in seconds.
- **Data:** `npx wrangler d1 time-travel restore cs-club --bookmark=<value from the bookmark file>`
  returns the database to the moment before the script changed it. The `.sql` export is a second
  copy. Everything the script adds is additive, so a code rollback alone is normally enough.
