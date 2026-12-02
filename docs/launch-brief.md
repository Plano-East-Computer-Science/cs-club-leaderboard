# Launch build: rules for every agent (2026-12-01)

The site is going from dev (club-os, dev.peshcompsci.org) to live. Before that, a few waves of
work land on dev. Each agent builds one slice, in its own worktree, and the lead merges it.
Read `docs/agent-brief.md` for setup, tests and style. This file overrides it where they differ.

## Setup overrides

- Base your branch on the latest club-os: `git fetch -q origin && git checkout -B <your-branch> origin/club-os`.
- node_modules: junction the integration checkout's copy (it matches club-os, the main checkout's does not):
  `cmd //c mklink /J node_modules "C:\Users\sujay\CS club leaderboard\.claude\worktrees\gw-browser\node_modules"`
- Local server: use the IP and port you were given (`--ip 127.0.0.X --port N --inspector-port N+1000`).
  Separate loopback IPs keep sign-in cookies apart. Stop your server before you report.
- `DEV_LOGIN=1` in `.dev.vars` lets you sign in locally without email. Make a local officer with
  `UPDATE users SET role='officer' WHERE ...` against your own `--persist-to .wrangler/state` DB.

## Overrides to the older brief

- **Look:** `docs/v2-design.md` and the `src/ui` kit (AppShell, primitives, cards) win. The
  "Mission Control" terminal section of agent-brief is out of date. Do not port
  `src/theme/notebook.css` from `next`. On every page you touch, retire the terminal flavour
  (`$command` headings, `grep`, `cat x.conf`, `whoami`, ASCII art, monospace eyebrows) unless the
  page is CTF or Cyber. No eyebrow labels above every heading, no em dashes, text 12px or larger,
  works at 390px, keyboard reachable.
- **Officer screens** live in Officer HQ: add a tab in `src/pages/hq/Areas.jsx` (or a section in
  `src/pages/hq/Meetings.jsx`). Do not touch `src/pages/Officer.jsx`.
- **Database:** dev shares one database across deploys, and live has real members. Additive only:
  new tables, new nullable columns. Use only the migration number you were given.
- **Screenshots:** at most 3, viewport only, with the gstack browse binary
  (`~/.claude/skills/gstack/browse/dist/browse`), saved under `.gstack/shots/<your-branch>/`.
  Add `?static=1` to skip reveal animations. List their paths in your report.
- **Never** push, deploy, or run anything with `--remote`.
- Commit on your branch, staging only your files. No Co-Authored-By line.

## Report (under 200 words)

Branch and commit; what you built; files touched; tests added and the `npm test` result
(`all N test files passed`); screenshot paths; anything not verified; conflicts you expect with
the other agents in your wave (doors.js, App.jsx, CommandPalette.jsx, schema.sql end).

## Waves

- **A:** port AP CSA Learn from `next` (A1); Future door from `next`, Me moves to the header (A2);
  cut redundant pages and port meeting kits into HQ (A3).
- **B:** meeting presenter mode (B1); Play sync and stats (B2); Practice as a path (B3).
- **C:** Play Live in meetings (C1); Build as a workshop (C2); Compete as a scoreboard plus one
  profile page (C3).
- **D:** quick wins: launch checklist in HQ, exit ticket, badges on profiles, three things on
  Today, deadline reminders in the digest, editorials and hints.
