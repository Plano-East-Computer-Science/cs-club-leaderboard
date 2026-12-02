/**
 * Launch D1: the weekly digest's "closing soon" section (live opportunities
 * due within 14 days) and a member's own deadlines (saved opportunities and
 * their Future tracker, 14 days). Nothing leaves the process.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { makeTestDb } from './d1-shim.js';
import { myDeadlines, runDigest } from '../worker/digest.js';

const db = makeTestDb(fs.readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8'));
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const run = (sql, ...a) => db.prepare(sql).bind(...a).run();
const item = (id, title, deadline, status = 'preparing', url = '') => JSON.stringify({ id, title, deadline, status, url });

await run(`INSERT INTO students (name) VALUES ('Maya Rivera'), ('Sam Lee')`);
await run(`INSERT INTO users (email, name, student_id) VALUES ('maya@example.com', 'Maya Rivera', 1), ('sam@example.com', 'Sam Lee', 2)`);
await run(`INSERT INTO point_events (student_id, delta, reason) VALUES (1, 10, 'attendance')`);
for (const [t, d, st] of [['Closes in five', day(5), 'live'], ['Closes in twenty', day(20), 'live'], ['Already closed', day(-3), 'live'], ['Pending scrape', day(4), 'pending']])
  await run('INSERT INTO opportunities (title, deadline, status) VALUES (?, ?, ?)', t, d, st);
await run('INSERT INTO opportunity_interest (user_id, opportunity_id) VALUES (1, 1)'); // Maya saved the five-day one
for (const [id, t, d, st] of [
  ['tnear001', 'Maya tracker near', day(3), 'preparing'],
  ['tfar00001', 'Maya tracker far', day(30), 'interested'],
  ['tdone0001', 'Maya tracker decided', day(2), 'result'],
  ['tpast0001', 'Maya tracker past', day(-3), 'applied'],
  ['tdupe0001', 'Closes in five', day(5), 'applied'],
])
  await run('INSERT INTO future_tracker (user_id, id, data) VALUES (1, ?, ?)', id, item(id, t, d, st));
await run('INSERT INTO future_tracker (user_id, id, data) VALUES (2, ?, ?)', 'tsam00001', item('tsam00001', 'Sam private item', day(2)));

const mine = await myDeadlines(db, 'MAYA@example.com');
assert.deepEqual(mine.map((d) => d.title), ['Maya tracker near', 'Closes in five'], 'soonest first, saved and tracked merged');
assert.equal(mine.length, 2, 'far, past, decided and duplicate items are left out');
assert.deepEqual(await myDeadlines(db, 'nobody@example.com'), []);

const sent = [];
globalThis.fetch = async (_url, init) => {
  sent.push(JSON.parse(init.body));
  return new Response(JSON.stringify({ id: 'x' }), { status: 200 });
};
const env = { DB: db, RESEND_API_KEY: 'k', MAIL_FROM: 'club@test.example', SITE_ORIGIN: 'https://club.test' };
const sub = (email, confirmed = 1) =>
  run('INSERT INTO subscribers (email, confirmed, confirm_token, unsubscribe_token) VALUES (?, ?, ?, ?)', email, confirmed, `c-${email}`, `u-${email}`);
await sub('maya@example.com');
await sub('plain@example.com');
await sub('sam@example.com', 0);

const r = await runDigest(env);
assert.equal(r.failed.length, 0);
const to = (e) => sent.find((m) => m.to[0] === e);
const plain = to('plain@example.com');
assert.match(plain.text, /CLOSING SOON/);
assert.match(plain.text, /Closes in five/);
const closing = plain.text.slice(plain.text.indexOf('CLOSING SOON'));
assert.ok(!/Closes in twenty|Already closed|Pending scrape/.test(closing), 'only live opportunities inside 14 days');
assert.ok(!/YOUR DEADLINES|Maya tracker/.test(plain.text), 'a plain subscriber gets no personal section');

const maya = to('maya@example.com');
assert.match(maya.text, /YOUR DEADLINES/);
assert.match(maya.text, /Maya tracker near/);
assert.ok(!/Maya tracker (far|decided|past)/.test(maya.text));
assert.ok(!maya.text.includes('Sam private item') && !maya.html.includes('Sam private item'), "nobody else's tracker leaks");
for (const m of [maya, plain]) {
  assert.ok(m.headers['List-Unsubscribe'], 'one-click unsubscribe stays');
  assert.ok(!/—/.test(m.text + m.html), 'no em dashes');
}
assert.ok(!sent.some((m) => m.to[0] === 'sam@example.com'), 'unsubscribed gets nothing');

console.log('digest-deadlines: all checks passed');
