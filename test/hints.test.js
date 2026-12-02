/**
 * D2 hint ladder and official editorial: hints parse to at most three and are served one at a
 * time (never inside the problem payload), the official editorial stays hidden until a solve
 * (officers excepted), the solver count leaves you out, and officers can set both fields.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { makeTestDb } from './d1-shim.js';
import worker from '../worker/index.js';
import { signValue, signSession, COOKIE } from '../worker/auth.js';
import { USER_COOKIE } from '../worker/hub/users.js';
import { parseHints } from '../shared/hints.js';
import { validateProblem } from '../worker/hub/problems.js';

const SCHEMA = fs.readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8');
const env = { ADMIN_PASSWORD: 'right-horse', SESSION_SECRET: 'test-secret', DEV_LOGIN: '1', DB: makeTestDb(SCHEMA) };
const db = env.DB;

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log(`  ok   ${name}`);
}

async function addUser(name, { role = 'member' } = {}) {
  const s = await db.prepare('INSERT INTO students (name, grade) VALUES (?, 11)').bind(name).run();
  const mail = `${name.split(' ')[0].toLowerCase()}@example.com`;
  const u = await db.prepare('INSERT INTO users (email, name, student_id, role) VALUES (?, ?, ?, ?)').bind(mail, name, s.meta.last_row_id, role).run();
  const id = u.meta.last_row_id;
  return { id, cookie: `${USER_COOKIE}=${await signValue(env, `${id}:${Date.now() + 60_000}`)}` };
}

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

const sharedLogin = `${COOKIE}=${await signSession(env)}`;
const cases = '[{"stdin":"1","stdout":"1"}]';
await db
  .prepare(`INSERT INTO problems (slug, title, body, difficulty, cases, solution, status, hints, editorial) VALUES ('hinted', 'Hinted', 'b', 1, ?, 'print(1)', 'live', ?, ?)`)
  .bind(cases, 'Think about the input.\n\n  Use a loop.  \nPrint the sum.\nA fourth line is ignored.', 'Official: add as you read.')
  .run();
await db.prepare(`INSERT INTO problems (slug, title, body, difficulty, cases, solution, status) VALUES ('plain', 'Plain', 'b', 1, ?, 'print(1)', 'live')`).bind(cases).run();

const maya = await addUser('Maya Patel');
const sam = await addUser('Sam Ortiz');
const ofc = await addUser('Olive Reyes', { role: 'officer' });

await check('hints parse to at most three trimmed lines', () => {
  assert.deepEqual(parseHints('a\n\n b \nc\nd'), ['a', 'b', 'c']);
  assert.deepEqual(parseHints(null), []);
  assert.deepEqual(parseHints(''), []);
});

await check('the problem payload carries a hint count, never the hints or the editorial', async () => {
  const r = await call('/problems/hinted');
  assert.equal(r.body.hintCount, 3);
  assert.ok(!r.text.includes('Use a loop') && !r.text.includes('Official'), 'no leak');
  assert.equal((await call('/problems/plain')).body.hintCount, 0);
});

await check('hints open one at a time and stop at the count', async () => {
  assert.equal((await call('/problems/hinted/hints/1')).body.hint, 'Think about the input.');
  assert.equal((await call('/problems/hinted/hints/2')).body.hint, 'Use a loop.');
  assert.equal((await call('/problems/hinted/hints/3')).body.hint, 'Print the sum.');
  assert.equal((await call('/problems/hinted/hints/4')).status, 404);
  assert.equal((await call('/problems/hinted/hints/0')).status, 404);
  assert.equal((await call('/problems/plain/hints/1')).status, 404);
});

await check('the official editorial is locked until you solve; officers always see it', async () => {
  const before = await call('/problems/hinted/editorials', { cookie: maya.cookie });
  assert.equal(before.body.locked, true);
  assert.ok(!before.text.includes('Official'), 'no leak to a non-solver');
  assert.equal((await call('/problems/hinted/solve', { cookie: maya.cookie, method: 'POST', body: { ms: 90_000 } })).status, 200);
  const after = await call('/problems/hinted/editorials', { cookie: maya.cookie });
  assert.equal(after.body.official, 'Official: add as you read.');
  assert.equal((await call('/problems/hinted/editorials', { cookie: ofc.cookie })).body.official, 'Official: add as you read.');
});

await check('the solver count counts others, not you', async () => {
  assert.equal((await call('/problems/hinted/editorials', { cookie: maya.cookie })).body.solvers, 0);
  await call('/problems/hinted/solve', { cookie: sam.cookie, method: 'POST', body: { ms: 120_000 } });
  assert.equal((await call('/problems/hinted/editorials', { cookie: maya.cookie })).body.solvers, 1);
  assert.equal((await call('/problems/hinted/editorials', { cookie: sam.cookie })).body.solvers, 1);
});

await check('officers set hints and an editorial; more than three hints is refused', async () => {
  const base = { slug: 'new-one', title: 'New one', difficulty: 1, cases: [{ stdin: '', stdout: '' }], solution: 'x', status: 'draft' };
  assert.ok(validateProblem({ ...base, hints: 'a\nb\nc\nd' }).error);
  assert.equal(validateProblem({ ...base, hints: ' a \n\nb' }).value.hints, 'a\nb');
  assert.equal(validateProblem(base).value.hints, null, 'empty means no column value');
  const r = await call('/admin/hub/problems', { cookie: sharedLogin, method: 'POST', body: { ...base, hints: 'one\ntwo', editorial: 'The write-up.' } });
  assert.equal(r.status, 201);
  const row = await db.prepare(`SELECT hints, editorial FROM problems WHERE slug = 'new-one'`).first();
  assert.deepEqual({ ...row }, { hints: 'one\ntwo', editorial: 'The write-up.' });
  const full = await call(`/admin/hub/problems/${r.body.id}`, { cookie: sharedLogin });
  assert.equal(full.body.hints, 'one\ntwo');
  assert.equal(full.body.editorial, 'The write-up.');
});

console.log(`hints: ${passed} checks passed`);
