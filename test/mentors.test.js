/**
 * F3: mentor match. Members ask, officers pair, the member sees name, topic and
 * semester and never the graduate's contact details, nobody sees another member's
 * match, and the season recap is the signed-in member's own numbers with a first name.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { makeTestDb } from './d1-shim.js';
import worker from '../worker/index.js';
import { signValue, signSession, COOKIE } from '../worker/auth.js';
import { USER_COOKIE } from '../worker/hub/users.js';
import { exportFor, softDelete, purgeUser } from '../worker/hub/safety.js';

const SCHEMA = fs.readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8');
const env = { ADMIN_PASSWORD: 'right-horse', SESSION_SECRET: 'test-secret', DB: makeTestDb(SCHEMA) };
const db = env.DB;

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log(`  ok   ${name}`);
}

async function addUser(name) {
  const s = await db.prepare('INSERT INTO students (name, grade) VALUES (?, 11)').bind(name).run();
  const u = await db.prepare('INSERT INTO users (email, name, student_id) VALUES (?, ?, ?)').bind(`${name.split(' ')[0].toLowerCase()}@example.com`, name, s.meta.last_row_id).run();
  const id = u.meta.last_row_id;
  return { id, sid: s.meta.last_row_id, cookie: `${USER_COOKIE}=${await signValue(env, `${id}:${Date.now() + 60_000}`)}` };
}
const officer = `${COOKIE}=${await signSession(env)}`;

async function call(path, { cookie, method = 'GET', body } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await worker.fetch(
    new Request(`https://club.test/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }),
    env,
    { waitUntil() {}, passThroughOnException() {} }
  );
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, body: json, text };
}

const maya = await addUser('Maya Patel');
const sam = await addUser('Sam Lee');
const SECRET = 'jordan.private@gmail.com 555-0142';
const alum = (await db.prepare(`INSERT INTO alumni (name, grad_year, doing, topics, contact) VALUES ('Jordan Kim', 2021, 'Software engineer', 'internships', ?)`).bind(SECRET).run()).meta.last_row_id;

await check('asking for a mentor needs an account and a topic, and one open request at a time', async () => {
  assert.equal((await call('/mentors/request', { method: 'POST', body: { topic: 'USACO' } })).status, 401);
  assert.equal((await call('/mentors/request', { cookie: maya.cookie, method: 'POST', body: { topic: 'x' } })).status, 400);
  assert.equal((await call('/mentors/request', { cookie: maya.cookie, method: 'POST', body: { topic: 'USACO Silver' } })).status, 201);
  assert.equal((await call('/mentors/request', { cookie: maya.cookie, method: 'POST', body: { topic: 'Another one' } })).status, 409);
  assert.equal((await call('/me/mentoring', { cookie: maya.cookie })).body.request.topic, 'USACO Silver');
  assert.equal((await call('/me/mentoring', { cookie: sam.cookie })).body.request, null, 'not another member\'s request');
});

await check('only officers see requests or make matches', async () => {
  for (const cookie of [undefined, maya.cookie]) {
    assert.equal((await call('/admin/hub/mentors', { cookie })).status, 401);
    assert.equal((await call('/admin/hub/mentors/matches', { cookie, method: 'POST', body: { user_id: maya.id, alumni_id: alum, topic: 'USACO' } })).status, 401);
    assert.equal((await call('/admin/hub/mentors/matches/1', { cookie, method: 'DELETE' })).status, 401);
  }
  const r = await call('/admin/hub/mentors', { cookie: officer });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.requests.map((x) => x.member), ['Maya Patel']);
});

await check('an officer pairs them; the member sees name, topic and semester, never contact', async () => {
  const bad = { cookie: officer, method: 'POST' };
  assert.equal((await call('/admin/hub/mentors/matches', { ...bad, body: { user_id: 9999, alumni_id: alum, topic: 'USACO' } })).status, 404);
  assert.equal((await call('/admin/hub/mentors/matches', { ...bad, body: { user_id: maya.id, alumni_id: 9999, topic: 'USACO' } })).status, 404);
  assert.equal((await call('/admin/hub/mentors/matches', { ...bad, body: { user_id: maya.id, alumni_id: alum, topic: '' } })).status, 400);
  assert.equal((await call('/admin/hub/mentors/matches', { ...bad, body: { user_id: maya.id, alumni_id: alum, topic: 'USACO Silver' } })).status, 201);
  assert.equal((await call('/admin/hub/mentors/matches', { ...bad, body: { user_id: maya.id, alumni_id: alum, topic: 'USACO Silver' } })).status, 409, 'same pair twice in a semester');

  const mine = await call('/me/mentoring', { cookie: maya.cookie });
  assert.equal(mine.body.request, null, 'the open request is closed by the match');
  assert.equal(mine.body.matches.length, 1);
  assert.equal(mine.body.matches[0].name, 'Jordan Kim');
  assert.equal(mine.body.matches[0].topic, 'USACO Silver');
  assert.match(mine.body.matches[0].semester, /^\d{4}-(fall|spring)$/);
  assert.ok(!mine.text.includes('gmail') && !mine.text.includes('555'), 'no contact text in a member response');
  assert.equal((await call('/me/mentoring', { cookie: sam.cookie })).body.matches.length, 0, 'not another member\'s match');
  assert.equal((await call('/me/mentoring')).status, 401);
});

await check('a mentor linked to an account sees mentees by first name only; nobody else does', async () => {
  const lee = await addUser('Lee Mentor');
  assert.equal((await call(`/admin/hub/alumni/${alum}/link`, { cookie: maya.cookie, method: 'POST', body: { email: 'lee@example.com' } })).status, 401);
  assert.equal((await call(`/admin/hub/alumni/${alum}/link`, { cookie: officer, method: 'POST', body: { email: 'nobody@example.com' } })).status, 404);
  assert.equal((await call(`/admin/hub/alumni/${alum}/link`, { cookie: officer, method: 'POST', body: { email: 'lee@example.com' } })).status, 200);
  const r = await call('/me/mentoring', { cookie: lee.cookie });
  assert.deepEqual(r.body.mentoring.map((m) => m.first_name), ['Maya']);
  assert.ok(!r.text.includes('Patel') && !r.text.includes('maya@example.com'), 'first name only');
  assert.equal((await call('/me/mentoring', { cookie: sam.cookie })).body.mentoring.length, 0, 'not another member's mentees');
  assert.equal((await call('/me/mentoring', { cookie: maya.cookie })).body.mentoring.length, 0);
  await call(`/admin/hub/alumni/${alum}/link`, { cookie: officer, method: 'POST', body: { email: '' } });
  assert.equal((await call('/me/mentoring', { cookie: lee.cookie })).body.mentoring.length, 0, 'unlinked');
});

await check('officers can end a match', async () => {
  const id = (await call('/admin/hub/mentors', { cookie: officer })).body.matches[0].id;
  assert.equal((await call(`/admin/hub/mentors/matches/${id}`, { cookie: maya.cookie, method: 'DELETE' })).status, 401);
  assert.equal((await call(`/admin/hub/mentors/matches/${id}`, { cookie: officer, method: 'DELETE' })).status, 200);
  assert.equal((await call('/me/mentoring', { cookie: maya.cookie })).body.matches.length, 0);
});

await check('a member can cancel their own request', async () => {
  await call('/mentors/request', { cookie: sam.cookie, method: 'POST', body: { topic: 'Web dev' } });
  assert.equal((await call('/mentors/request', { cookie: maya.cookie, method: 'DELETE' })).status, 200);
  assert.equal((await call('/me/mentoring', { cookie: sam.cookie })).body.request.topic, 'Web dev', 'cancelling is for your own request only');
  await call('/mentors/request', { cookie: sam.cookie, method: 'DELETE' });
  assert.equal((await call('/me/mentoring', { cookie: sam.cookie })).body.request, null);
});

await check('the season recap is the member\'s own, with a first name only', async () => {
  assert.equal((await call('/me/season')).status, 401);
  await db.prepare(`INSERT INTO point_events (student_id, delta, reason) VALUES (?, 25, 'meeting')`).bind(maya.sid).run();
  await db.prepare(`INSERT INTO problem_solves (user_id, slug, ms) VALUES (?, 'two-sum', 1000)`).bind(maya.id).run();
  await db.prepare(`INSERT INTO projects (user_id, title, track) VALUES (?, 'Bot', 'projects')`).bind(maya.id).run();
  const r = await call('/me/season', { cookie: maya.cookie });
  assert.equal(r.status, 200);
  assert.equal(r.body.first_name, 'Maya');
  assert.ok(!r.text.includes('Patel') && !r.text.includes('example.com'));
  assert.equal(r.body.points, 25);
  assert.equal(r.body.place, 1);
  assert.equal(r.body.problems, 1);
  assert.equal(r.body.projects, 1);
  const other = await call('/me/season', { cookie: sam.cookie });
  assert.equal(other.body.points, 0);
  assert.equal(other.body.problems, 0, 'not another member\'s numbers');
});

await check('export includes mentor rows; purge removes them', async () => {
  await db.prepare(`INSERT INTO mentor_matches (user_id, alumni_id, topic, semester) VALUES (?, ?, 'x', '2026-fall')`).bind(maya.id, alum).run();
  const ex = await exportFor(db, { id: maya.id, student_id: maya.sid });
  assert.equal(ex.mentor_matches.length, 1);
  assert.ok(ex.mentor_requests.length >= 1);
  await softDelete(db, { id: maya.id, student_id: maya.sid }, false);
  await purgeUser(db, maya.id);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM mentor_matches WHERE user_id = ?').bind(maya.id).first()).n, 0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM mentor_requests WHERE user_id = ?').bind(maya.id).first()).n, 0);
});

console.log(`mentors: ${passed} checks passed`);
