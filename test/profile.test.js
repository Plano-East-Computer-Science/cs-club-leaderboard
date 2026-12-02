/**
 * C3: the merged profile (/me, /student/:id, /u/:id) reads two records, a points
 * record (students) and a portfolio (users, linked by users.student_id). The
 * privacy rules each page enforced must hold for the merged page: grade never
 * public, first names publicly, portfolios private by default, no emails. Also
 * the cross-links the page relies on, accounts without a student row and
 * students without an account, and the standings "movement since last week".
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { makeTestDb } from './d1-shim.js';
import worker from '../worker/index.js';
import { signValue } from '../worker/auth.js';
import { USER_COOKIE } from '../worker/hub/users.js';
import { weekMoves } from '../worker/hub/standings.js';
import { getLeaderboard } from '../worker/db.js';
import { seasonOf } from '../shared/points.js';

const SCHEMA = fs.readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8');
let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log(`  ok   ${name}`);
}

const env = { ADMIN_PASSWORD: 'pw', SESSION_SECRET: 'test-secret', DB: makeTestDb(SCHEMA) };
const db = env.DB;
const ctx = { waitUntil() {}, passThroughOnException() {} };
async function call(path, { cookie } = {}) {
  const res = await worker.fetch(new Request(`https://club.test/api${path}`, { headers: cookie ? { Cookie: cookie } : {} }), env, ctx);
  const text = await res.text();
  return { status: res.status, text, body: (() => { try { return JSON.parse(text); } catch { return null; } })() };
}
const cookieFor = async (id) => `${USER_COOKIE}=${await signValue(env, `${id}:${Date.now() + 60_000}:0`)}`;

const sid = (await db.prepare(`INSERT INTO students (name, grade) VALUES ('Maya Rivera', 11)`).run()).meta.last_row_id;
const uid = (await db.prepare(`INSERT INTO users (email, name, student_id) VALUES ('maya.private@example.com', 'Maya Rivera', ?)`).bind(sid).run()).meta.last_row_id;
const loneStudent = (await db.prepare(`INSERT INTO students (name, grade) VALUES ('Jordan Lee', 10)`).run()).meta.last_row_id; // officer-typed, no account
const loneUser = (await db.prepare(`INSERT INTO users (email, name) VALUES ('sam@example.com', 'Sam Lee')`).run()).meta.last_row_id; // no student row
const owner = await cookieFor(uid);
const stranger = await cookieFor(loneUser);
await db.prepare(`INSERT INTO point_events (student_id, delta, reason) VALUES (?, 30, 'attend')`).bind(sid).run();

await check('public points record: first name, no grade, no email, no portfolio link while the portfolio is private', async () => {
  const r = await call(`/student/${sid}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.name, 'Maya');
  assert.equal(r.body.grade, null);
  assert.equal(r.body.portfolio_id, null);
  assert.ok(!r.text.includes('Rivera') && !r.text.includes('example.com'));
  assert.equal((await call(`/student/${sid}`, { cookie: stranger })).body.portfolio_id, null);
});

await check('the projects half is private by default: the same 404 for strangers and signed-out visitors', async () => {
  const missing = await call('/portfolio/9999');
  for (const who of [undefined, stranger]) {
    const r = await call(`/portfolio/${uid}`, { cookie: who });
    assert.equal(r.status, 404);
    assert.deepEqual(r.body, missing.body);
  }
});

await check('the owner sees their private projects, plus the links the merged page needs', async () => {
  const r = await call(`/portfolio/${uid}`, { cookie: owner });
  assert.equal(r.status, 200);
  assert.equal(r.body.owner, true);
  assert.equal(r.body.student_id, sid);
  assert.equal(typeof r.body.streak, 'number');
});

await check('once public, the points record links to it and the public view still hides grade and email', async () => {
  await db.prepare('INSERT INTO portfolio_public (user_id) VALUES (?)').bind(uid).run();
  assert.equal((await call(`/student/${sid}`)).body.portfolio_id, uid);
  for (const r of [await call(`/portfolio/${uid}`), await call(`/student/${sid}`)]) {
    assert.equal(r.status, 200);
    assert.equal(r.body.name, 'Maya');
    assert.ok(!/maya\.private|example\.com|Rivera/.test(r.text));
    assert.ok(!/"grade":\s*\d/.test(r.text), 'no grade value');
  }
  assert.equal((await call(`/portfolio/${uid}`)).body.owner, false);
});

await check('a student with no account has a record and no portfolio link; an account with no student row has no record link', async () => {
  const s = await call(`/student/${loneStudent}`);
  assert.equal(s.status, 200);
  assert.equal(s.body.portfolio_id, null);
  assert.equal(s.body.name, 'Jordan Lee', 'officer-typed names stay');
  // Signing in creates a student row, so an account without one is only seen signed-out and public.
  const bare = (await db.prepare(`INSERT INTO users (email, name) VALUES ('bare@example.com', 'Bo Chen')`).run()).meta.last_row_id;
  await db.prepare('INSERT INTO portfolio_public (user_id) VALUES (?)').bind(bare).run();
  const own = await call(`/portfolio/${bare}`);
  assert.equal(own.status, 200);
  assert.equal(own.body.student_id, null);
  assert.equal(own.body.points, 0);
});

await check('turning the portfolio off removes the link again', async () => {
  await db.prepare('DELETE FROM portfolio_public WHERE user_id = ?').bind(uid).run();
  assert.equal((await call(`/student/${sid}`)).body.portfolio_id, null);
  assert.equal((await call(`/portfolio/${uid}`)).status, 404);
});

/* ---- standings movement ---- */

const DAY = 86_400_000;
const stamp = (t) => new Date(t).toISOString().slice(0, 19).replace('T', ' ');
const season = seasonOf(new Date());
const board = () => getLeaderboard(db, season);

await check('no history older than a week: no movement is invented', async () => {
  // Maya's 30 points were all awarded just now, so a week ago everyone had zero.
  assert.equal((await weekMoves(db, season, season, await board())).size, 0);
});

await check('movement is places gained since a week ago, from the ledger', async () => {
  const now = Date.now();
  // A week ago: Jordan 50, Maya 30. This week Maya gains 40 and passes Jordan.
  await db.prepare(`UPDATE point_events SET created_at = ? WHERE student_id = ?`).bind(stamp(now - 10 * DAY), sid).run();
  await db.prepare(`INSERT INTO point_events (student_id, delta, reason, created_at) VALUES (?, 50, 'x', ?)`).bind(loneStudent, stamp(now - 9 * DAY)).run();
  await db.prepare(`INSERT INTO point_events (student_id, delta, reason, created_at) VALUES (?, 40, 'x', ?)`).bind(sid, stamp(now - DAY)).run();
  const m = await weekMoves(db, season, season, await board(), now);
  assert.deepEqual(m.get(sid), { move: 1, week: 40 });
  assert.deepEqual(m.get(loneStudent), { move: -1, week: 0 });
  const api = (await call('/standings')).body;
  assert.equal(api.top[0].move, 1);
  assert.equal(api.top[1].move, -1);
});

await check('a past season shows no arrows', async () => {
  assert.equal((await weekMoves(db, '2019-fall', season, await board())).size, 0);
});

console.log(`all ${passed} profile checks passed`);
