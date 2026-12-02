/** Launch D1: the HQ launch checklist rules and Today's three things. */
import assert from 'node:assert/strict';
import { launchChecklist } from '../shared/launch-checklist.js';
import { threeThings } from '../shared/three-things.js';
import fs from 'node:fs';
import { makeTestDb } from './d1-shim.js';
import { launchFacts } from '../worker/hub/hq.js';
import { seasonOf } from '../shared/points.js';

const ready = { cycleRunning: true, ideas: 3, projects: 2, competitions: 4, competitionsUndated: 0, opportunities: 9, opportunitiesUndated: 0, calendarLinked: true, classroomCode: 'abc123', squads: 4, officers: 6, meetingTime: '4:30 PM' };

let r = launchChecklist(ready);
assert.equal(r.ready, true);
assert.equal(r.done, r.total);
assert.equal(r.open.length, 0);

r = launchChecklist({});
assert.equal(r.ready, false);
assert.equal(r.open.length, r.total, 'a fresh database fails every rule');
assert.ok(r.items.every((i) => i.to.startsWith('/') && i.cta && i.label));
assert.ok(!r.items.some((i) => /paper|curriculum/i.test(i.id)), 'removed boards are skipped');

r = launchChecklist({ ...ready, competitionsUndated: 2, opportunitiesUndated: 1, calendarLinked: false });
assert.deepEqual(r.open.map((i) => i.id), ['competitions', 'opportunities', 'calendar']);
assert.equal(r.open[0].label, '2 competitions without a date');
assert.equal(r.open[1].label, '1 opportunity without a deadline');
assert.equal(r.done, r.total - 3);
assert.equal(launchChecklist({ ...ready, opportunitiesUndated: 31 }).open[0].label, '31 opportunities without a deadline');

/* ------------------------------ three things ------------------------------ */

const today = '2026-12-01';
let t = threeThings({
  practice: { title: 'Loops', to: '/learn/x' },
  daily: { available: true, done: false, title: 'Two Sum' },
  deadlines: [
    { title: 'Late', deadline: '2026-12-20' },
    { title: 'Soon', deadline: '2026-12-03', status: 'applied' },
    { title: 'Gone', deadline: '2026-11-01' },
    { title: 'Done', deadline: '2026-12-02', status: 'result' },
  ],
  today,
});
assert.deepEqual(t.map((x) => x.id), ['practice', 'daily', 'deadline']);
assert.equal(t[0].title, 'Loops');
assert.equal(t[1].cta, 'Solve it');
assert.equal(t[2].title, 'Soon', 'nearest upcoming, skipping past and decided items');
assert.equal(t[2].meta, 'In 2 days');

t = threeThings({ practice: null, daily: { available: true, done: true, title: 'x' }, deadlines: [], today });
assert.equal(t.length, 3, 'always three lines');
assert.equal(t[0].to, '/practice');
assert.equal(t[1].done, true);
assert.equal(t[2].to, '/future');

t = threeThings({ practice: { title: 'CF 800', to: 'https://codeforces.com/x', external: true }, daily: null, today });
assert.equal(t[0].external, true);
assert.equal(t[1].to, '/practice');

/* ----------------------------- live facts (D1) ----------------------------- */

const db = makeTestDb(fs.readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8'));
const now = new Date();
let facts = await launchFacts(db, {}, now);
assert.equal(launchChecklist(facts).ready, false);
assert.equal(facts.opportunities, 0);

const run = (sql, ...a) => db.prepare(sql).bind(...a).run();
await run(`INSERT INTO cycles (slug, title, status) VALUES ('c1', 'Cycle', 'open')`);
await run(`INSERT INTO users (email, name) VALUES ('a@x.test', 'A')`);
await run(`INSERT INTO ideas (user_id, body) VALUES (1, 'a')`);
await run(`INSERT INTO ideas (user_id, body, status) VALUES (1, 'hidden', 'hidden')`);
await run(`INSERT INTO projects (user_id, title) VALUES (1, 'P')`);
await run(`INSERT INTO competitions (name, event_date) VALUES ('Dated', '2027-01-10')`);
await run(`INSERT INTO competitions (name) VALUES ('Undated')`);
await run(`INSERT INTO opportunities (title, deadline) VALUES ('O1', '2027-02-01')`);
await run(`INSERT INTO opportunities (title) VALUES ('O2')`);
await run(`INSERT INTO opportunities (title, status) VALUES ('O3', 'pending')`);
await run(`INSERT INTO officers (name) VALUES ('Off')`);
await run(`INSERT INTO squads (season, name) VALUES (?, 'S')`, seasonOf(now));
facts = await launchFacts(db, { meetings_calendar_subscribe_url: ' https://x ', join_classroom_code: 'abc', meeting_time: '4:30 PM' }, now);
assert.equal(facts.ideas, 1, 'hidden ideas do not count');
assert.equal(facts.opportunities, 2, 'pending scraper rows do not count');
assert.equal(facts.opportunitiesUndated, 1);
assert.equal(facts.competitionsUndated, 1);
const res = launchChecklist(facts);
assert.equal(res.ready, false);
assert.deepEqual(res.open.map((i) => i.id), ['competitions', 'opportunities']);

console.log('launch-quickwins: all checks passed');
