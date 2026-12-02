# Dev waves

Changes reach https://dev.peshcompsci.org in waves. Each feature is one pull
request into `club-os`, merged with a merge commit, labelled `wave-N`. The tip
of each wave is tagged `wave-N`. Every push to `club-os` redeploys dev (the
"Deploy dev" action). The live site is not touched by any of this.

## Rolling back from your phone

- **One feature:** open its PR on GitHub, press **Revert**, then merge the
  revert PR it opens. Dev redeploys without that feature in a few minutes.
- **A whole wave:** revert its PRs one by one, newest first.
- Database changes are additive only (new tables, new columns), so reverting
  code never needs a database rollback. Columns a reverted feature added stay
  and go unused.

## Wave 1: sign-in (2026-11-18)

| PR | What |
| --- | --- |
| [#6](https://github.com/Plano-East-Computer-Science/cs-club-leaderboard/pull/6) | 6-digit code in the sign-in email, rate limits sized for school wifi, clearer sign-in page |

Test on dev:
1. Open /signin on a laptop, enter a personal email (a new one asks for a
   display name). The page moves to "Check your email" with a resend countdown.
2. The email subject starts with the 6-digit code. Type it on the laptop: you
   are signed in there.
3. Request again, then open the email's button on a phone instead: the phone
   signs in, and the code from that email no longer works.
4. Type a wrong code: a clear error. Five wrong codes: "send a new email".
5. Have several people on school wifi sign up at once: nobody should see
   "too many requests".

Roll back: Revert #6. Migration 012 columns stay, unused.

## Wave 2: officer tools and look (2026-11-18)

| PR | What |
| --- | --- |
| [#7](https://github.com/Plano-East-Computer-Science/cs-club-leaderboard/pull/7) | One officer home at /officer (the admin panel moved in, /admin redirects); officer tab only for officers |
| [#8](https://github.com/Plano-East-Computer-Science/cs-club-leaderboard/pull/8) | Visual pass: surfaces that separate, readable muted text, quieter footer, no sideways wobble on phones |
| [#9](https://github.com/Plano-East-Computer-Science/cs-club-leaderboard/pull/9) | Phone nav: brand, menu, account instead of a clipped tab strip |
| [#10](https://github.com/Plano-East-Computer-Science/cs-club-leaderboard/pull/10) | Moves one CSS block so every PR above (and #6) reverts cleanly on its own |

Test on dev:
1. Sign in with an officer account. An **officer** tab appears in the top bar.
   A member account does not see it.
2. /officer opens on "Run a meeting". The sidebar (a dropdown on a phone) has
   every tool: open a room, award points, approve claims, roles, digest,
   page text, backup. Each tool has its own address you can bookmark.
3. Old links: /admin and /officer?tab=members land in the new home.
4. Review queues with pending items show a gold count in the sidebar.
5. Pages look less flat: panels stand off the page, grey labels are easier to
   read, the digest footer at the bottom is smaller.
6. On a phone: the top bar shows the logo, "menu" and your name. "menu" lists
   every page. Pages no longer slide sideways. Typing in a field does not zoom.

Roll back: Revert #9, #8 or #7 on its own (each was checked to revert
cleanly), or #9, #8, #7 in that order for the whole wave. #10 only moves CSS
and never needs reverting. No database changes.

## Wave 3: trust fixes (2026-11-19)

Fallback for everything before v2: branch and tag `dev-fallback-2026-11-18`.

| PR | What |
| --- | --- |
| this PR | Officer notes stay private; attendance pays everyone who checked in (+3 bonus for doing something); End room says what will happen; rooms open over 8 hours close and pay themselves; one points table (`/api/club`) on About and Standings; readable digest; 60-minute meetings by default (120 available); meeting time Wednesday 4:30 PM; dev loads content seeds |

Test on dev:
1. Officer: plan a meeting, put a private note on a block. Join as a student: the note never shows.
2. Open a room (60 minutes is the default). Check a student in, then End room: the confirm says how many will be paid. Close it: the student gets attendance.
3. /about and /standings show the same point values.
4. Practice and the Board are no longer empty on dev.

Roll back: Revert this PR. Migration 013 (`rooms.minutes`) stays, unused.

### Wave 3, PR 2: code editor and Java in the browser

A real editor (CodeMirror 6) and Java that runs in the browser from our own domain (TeaVM javac compiled to WebAssembly, served from /teavm, about 4.5 MB on first use). Not wired into problems yet; try it at /lab/editor?editor=1.

Test on dev, ideally on a school laptop on school wifi:
1. Open https://dev.peshcompsci.org/lab/editor?editor=1, pick Java, type a program that reads with Scanner, put input in the stdin box, press Run (or Ctrl+Enter). The first run takes a few seconds; later runs about 1 second.
2. Make a typo: the error shows on the line in the editor.
3. Switch to Python: it runs too.

Roll back: Revert the PR. Nothing else depends on it yet.

### Wave 3, PR 3: duel packs

Two prepared duel packs (22 original problems, each checked in Java and Python against every test). Officers start a duel from a pack in one tap. Officer tools > Content > "Duel packs and contest sets" to view or build packs.

Test on dev:
1. Officer: open a room with the Duel night template, go to the Duel block, press "Open the lobby with Duel Pack 1".
2. Students pick a division and race. Each round uses the pack's next problem.
3. Officer tools > Content > Duel packs shows both packs with their problems.

Roll back: Revert the PR. The problem_sets table and the pack problems stay in the database, unused.

## Wave 4: new look, shell, front door, Today (2026-11-19)

| PR | What |
| --- | --- |
| this PR | Self-hosted fonts (readable sans for text), new colour and type tokens applied to every page, a component kit in src/ui, the new app shell (Today, Practice, Build, Compete, Me, a green Live pill when a room is open, Ctrl+K search, HQ for officers, phone bottom tabs), the public front door, and a new Today |

Test on dev:
1. Signed out: the front door says Wednesdays 4:30 PM, shows tracks with real problems and opportunities, one "Create your account" button.
2. Signed in: Today shows one next step, this week, the club feed and your standing. A new account sees "Your first meeting earns 10 points" instead of a rank.
3. Open a room as an officer: every page shows a green Live pill; Today puts the room at the top.
4. Phone: five tabs along the bottom. Ctrl+K (or /) opens search on a laptop.
5. Practice, Build, Compete and Me still show the old pages inside the new shell; those are rebuilt in Wave 7.

Roll back: Revert this PR. No database changes (one new members-only route, /api/me/live).

## Wave 5: Officer HQ (2026-11-19)

| PR | What |
| --- | --- |
| this PR | Officer tools move to /hq: Home ("This week": next meeting with a readiness checklist, rooms still open with Close and pay, inbox counts, members not seen in 3 weeks with Copy a message, digest and backup reminders), Meetings (timeline and plan editor), one Inbox for every queue with inline approve and reject, Members with search, last seen and a member drawer, plus Library, Announce, Season and Settings. Old /officer and /admin links redirect. |

Test on dev (officer account):
1. Click HQ in the top bar. Home shows the next meeting and what is missing before it.
2. Inbox: approve or reject a claim in one click.
3. Members: search a name, open the drawer, award points, see readable history.
4. Old bookmarks like /officer?s=claims land in the matching HQ page.

Known gap: Library, Season and Settings still show the older screens inside the new layout; they get restyled later.

Roll back: Revert this PR. No database changes (one officer-only route, /api/admin/hub/inbox).

## Wave 6: speaker night and the live meeting (2026-11-19)

| PR | What |
| --- | --- |
| this PR | Speaker block (name, intro, seed questions, officer-only Zoom link), questions open on Today a day before, a phone moderator view, a private speaker link for the guest, a redesigned projector (one clock, Zoom strip mode, between-blocks screen), duel pack chosen in the plan, concept-check votes in a teach block, an officer-only who-is-stuck list, and a public recap page with an Instagram card when the room closes. Also: client x- headers can no longer reach the room, and the most-upvoted question leads the queue. |

Test on dev (officer laptop + phone, two student phones):
1. HQ > Meetings: plan a Speaker night for a date, fill the speaker block (name, title, intro, Zoom link, two seed questions).
2. As a student on Today the day before: ask and upvote a question.
3. Open the room from the plan. Officer phone: open the room's moderator link. Projector: open the projector link.
4. Students ask and upvote in the room; the moderator taps Answered and the next rises. The projector never shows the Zoom link.
5. Copy the speaker link and open it in a private window: the guest sees the live questions.
6. Close the room: the recap page appears; the officer can download the recap card.

Verified only by tests, not yet by hand: teach concept checks, the stuck list, a planned duel pack opening the lobby.

Roll back: Revert this PR. New tables (early questions) stay, unused.

## Wave 7: daily coding games (2026-11-20)

| PR | What |
| --- | --- |
| this PR | A new Play tab with six daily games, the same puzzle for everyone each Chicago day: Keyword (guess the CS term in six tries, 370 answers with definitions), Trace (type exactly what the Java prints, 102 snippets), Buckets (sort 16 terms into four groups, 67 boards), Order Up (60-second Big-O sprint, 81 snippets), Squash (find the buggy line, pick the fix, 45 puzzles) and Bit Flip. Each has a how-to, a share text, and unlimited practice rounds. The Play page shows today's games, a streak, a countdown and a weekly top 10 for signed-in members. Built on the `next` branch and brought over as is. |

Test on dev (phone and laptop, signed out then signed in):
1. Tap Play in the bar. Six tiles, 0 of 6 done.
2. Play Keyword on the phone keyboard and the on-screen keys; a wrong word shakes; finish and copy the share text.
3. Play Buckets and Trace once each. The Play page now shows them done.
4. Sign in on a second device: today's results are already there, and your name is on the weekly board.

Points: game scores never touch season points.

Roll back: Revert this PR. New table `play_results` stays, unused.

## Wave 8: launch copy fixes (2026-12-01)

| PR | What |
| --- | --- |
| this PR | About's prize line now comes from settings and the season tiers, not page text, so it matches Standings ("this season", resets each semester, raffle from the first tier) instead of the old "end of the year". The Join intro no longer prints the Curriculum sentence twice. Setup hints that said "Officer tools" now name the HQ place (Calendar, About, Contest, Duel). Seed text updated so fresh databases match. |

Test on dev (any device, signed out):
1. /about: the prize pane says "First place this season wins ...", season points reset each semester, Bronze (60 points) for raffle tickets.
2. /join: the intro has one Curriculum sentence, with the link.
3. /calendar: step 4 of the calendar setup says "HQ, Settings, Page text".

Still to do by an officer in HQ (data, not code): Google Classroom code for /join, the meetings calendar link, dated deadlines, and content for the empty boards.

Roll back: Revert this PR. No database changes.

## Wave 9: launch wave A (2026-12-01)

Built by three agents from `docs/launch-brief.md`, merged and tested together (48 test files, build).

| PR | What |
| --- | --- |
| AP CSA | The full AP CSA course from `next` (31 lessons, 4 FRQ sets, Java runs in the page) at /learn/ap-csa, featured on /learn and the Practice board. New table `lesson_progress`. |
| Future door | A sixth door, Future: one opportunities board with list, calendar and program library views, a college plan and an application tracker. Me moves to an account button in the top bar (Sign out is on /me). Compete keeps Standings and Competitions. /opportunities and /calendar redirect. New table `future_tracker`. |
| Cleanup and kits | Removed Curriculum, Problem of the Week, Research and the editor lab (old URLs redirect). Full points table only on Standings. About links Cyber and past seasons. HQ Meetings gets Kits (ten meeting kits that fill a plan) and the officer Playbook. |

Test on dev:
1. Phone: six tabs, Future last; the account button or Sign in sits top right on every page but Home.
2. Practice > AP CSA: open lesson 1, run the Java, finish a step. Signed in, reload: progress stays.
3. Future: switch List, Calendar, Program library; add one to your tracker; open College plan.
4. /curriculum, /puzzles, /research, /arena all land somewhere sensible.
5. HQ > Meetings > Kits: pick the speaker kit, "Plan from this kit", the plan fills.

Roll back: revert any one PR. New tables stay, unused.

## Wave 10: launch wave B (2026-12-02)

| PR | What |
| --- | --- |
| Play | First sign-in keeps every game you played before the account; a game started on one device continues on another; a stats page per game; a share image; the weekly board is public with first names. Practice rounds say they are not saved. New table `play_states`. |
| Practice | The Practice door is a trail: one "next up" step with time and points, each track drawn as done, current and ahead, "N members solved this", and cards for Daily, AP CSA, courses, CTF, Data and Quant. |
| Presenter | Meetings built around the teacher PC's two monitors: "Present on projector" opens the projector full screen on the other monitor; the console shows what the room sees; Blackout and Freeze; keys Space, B, F, R, T; a check-in lobby with a countdown and names popping in; an exit ticket at Close, saved per meeting and listed in HQ Meetings, never on the projector with names. New table `exit_tickets`. |

Test on dev:
1. Play signed out: play Keyword, then sign in; the result and streak are still there. Open Your stats.
2. Practice: the next-up card and trail for each track; signed in, mark a step done.
3. Meeting on the teacher PC (two monitors, Chrome): open a room, Present on projector, allow window placement. Try B, F, Space. Check in from a phone: the name pops on the lobby wall. At Close, answer the exit ticket on the phone; it shows in the console and later in HQ Meetings.

Roll back: revert any one PR. New tables stay, unused.

## Wave 11: launch wave C, part 1 (2026-12-02)

| PR | What |
| --- | --- |
| Build | Build leads with a gallery of member projects (generated covers when there is no screenshot), a quiet cycle line or a banner when a cycle runs, starter projects with their steps visible (two open straight into the Workspace), and a ship checklist on your own projects. New nullable columns `projects.screenshot_url` and `projects.writeup` (migration 020). |
| Compete and profile | Standings is a scoreboard: prize and season clock, top five with places moved this week, where you stand, tiers and raffle, squads, the race chart and the points table. Competitions are fixture cards. One profile page (Overview, Projects, Points) replaces three, at /me, /u/:id and /student/:id, with the same privacy rules. |

Test on dev:
1. Build signed in: share a project, fill the checklist until it says Shipped.
2. Compete: arrows show only where there is a week of history.
3. Open your own /me, then someone's /student/:id signed out: no grade, first name only, projects only if their portfolio is public.

Roll back: revert either PR. New columns stay, unused.

## Wave 12: launch waves C and D, the rest (2026-12-02)

| PR | What |
| --- | --- |
| Hints and polish | Problems and the daily get a hint ladder (up to three, never costs points) and, after you solve, the official and member editorials and how many others solved it. Officers add hints and the official editorial in the HQ problem bank. The terminal look is gone from the remaining member pages (CTF and Cyber keep a light touch). New nullable columns `problems.hints`, `problems.editorial` (migration 024). |
| Quick wins | HQ Home has a launch checklist of every empty board with a link to fix it. Today shows "your three things this week" (next Practice step, the daily, your nearest deadline). The weekly digest gets a "closing soon" section and your own tracked deadlines in the next 14 days. |
| Play Live | A new meeting block: everyone plays the same Keyword or Trace on their phones; the projector shows a wall of colour tiles with first names (no letters, no answers), first-to-solve and fastest callouts, then a podium and the reveal. It opens Build night (Keyword) and Duel night (Trace). Scores never touch season points; playing counts as the meeting's "did something", like answering a poll. |

Test on dev:
1. HQ Home: the launch checklist lists what is empty; each link goes where it is fixed.
2. Today signed in: three lines, each with a button.
3. A problem: reveal hints one by one; solve it; the editorial appears.
4. Meeting: plan a Build night, open the room, start Play Live, join from two phones, watch the wall, reveal.

Roll back: revert any one PR. New columns stay, unused.

## Wave 13: launch wave E (2026-12-02)

| PR | What |
| --- | --- |
| Build extras and go-live | "I'm in" replies on teammate posts (first names, officers can hide), repo stats on project tiles from the cached data, and a public /showcase of shipped projects from members with a public portfolio. Also `docs/go-live.md` and `scripts/go-live.sh` for the move to the live site. New table `team_post_ins`. |
| Practice extras | A solo mock USACO at /practice/mock (Bronze or Silver, 60 minutes or 4 hours, three bank problems, the judge, a review with editorials for what you solved) and a new course, Python from zero, listed first on /learn. |
| Me extras | A "Your season" card on /me that saves as an image, a print-or-PDF resume of your club activity, mentor requests matched by officers in HQ Members, and a public /start page for new students. New tables `mentor_requests`, `mentor_matches`. |

Test on dev:
1. Practice > Mock USACO: start a 60-minute Bronze, solve one, finish; the review shows it.
2. /learn: Python from zero opens and checks the first exercise.
3. /me: Your season, Save as image; Print or save as PDF.
4. /showcase and /start signed out.

Roll back: revert any one PR. New tables stay, unused.

## Wave 14: launch wave F, last before live (2026-12-02)

| PR | What |
| --- | --- |
| Home and club project | Today's Keyword playable from the front door, a Play row on Today, and a club open-source board on Build that lists the "good first issue" issues of the club repo (officers set it in HQ Settings, Club project). New table `club_issues` (migration 031). |
| Signed-in QA fixes | A full signed-in walk of every door, HQ and a held meeting with two phones. Fixed: Compete scrolled sideways on phones, the code editor kept the name "Java code" on the Python tab, and Today on a Wednesday showed next week's plan as today's meeting. |

Test on dev:
1. / signed out: play today's Keyword from the front door.
2. Today signed in: the Play row; on a Wednesday with no plan for today, no meeting card claims one.
3. Compete on a phone: no sideways scroll.
4. HQ Settings, Club project: set the repo; Build lists its good first issues.

Roll back: revert either PR. The new table stays, unused.

## Wave 15: pre-launch gaps (2026-12-02)

| PR | What |
| --- | --- |
| Meeting room | End room now ends it everywhere: the console becomes a "Meeting ended" summary with links to the recap and HQ Meetings, the projector and phones drop the timer and check-in word, and host controls are refused. A room closed from HQ or by the cron ends on the next connect. Kit plans keep their own kind (Game night, First meeting, Teach-in, CTF night and Hack sprint kickoff no longer show as their base template). Present on projector skips the permission prompt on one screen and recovers from a blocked popup. Play Live on phones: long Trace snippets scroll in their box, landscape puts the board beside the keyboard. |
| Member gaps | Mentors see who they mentor on /me once an officer links their graduate entry to their account (HQ Alumni, "Link member account"; migration 033). The Compass uses the site's look with real radio buttons. A lost game says "Played", not "Done" (points unchanged). /showcase updates at once. The terminal "$ " before page eyebrows is gone. |
| QA fixes | A full walk of Python from zero, every Play game, the HQ Members drawer, all seven Inbox kinds and the print views. Fixed: Play stats now load your saved results, so a new device does not show empty stats. |

Test on dev:
1. Open a room, End room: the console, /host/CODE/screen and a phone all read as ended.
2. HQ Meetings: plan from the Game night kit; the plan and recap say Game night.
3. HQ Alumni: link a graduate to a member email; that member's /me shows "You are mentoring".
4. /compass, and a lost Keyword on /play saying "Played".

Roll back: revert any one PR. The new column stays, unused.

## Wave 16: join with the room code only (2026-12-02)

| PR | What |
| --- | --- |
| No check-in word | Any signed-in member joins a meeting room with the room code alone. The rotating check-in word is gone from the projector, the console and the phone join form, and opening a room link signed in checks you in. Attendance is still paid only to members who checked in to that room. |

Test on dev: open a room; on a phone, sign in, go to /room and type the code; you are in.

Roll back: revert the PR.
