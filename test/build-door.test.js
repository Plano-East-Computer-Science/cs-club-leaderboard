/**
 * Build door: the ship checklist, the generated cover, and the project
 * routes that feed them (create with the new fields, owner-only patch).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { shipChecklist, coverSeed } from '../shared/ship.js';
import { makeTestDb } from './d1-shim.js';
import worker from '../worker/index.js';
import { signValue } from '../worker/auth.js';
import { USER_COOKIE } from '../worker/hub/users.js';

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log(`  ok   ${name}`);
}

const full = {
  repo_url: 'https://github.com/a/b',
  demo_url: 'https://b.example.com',
  screenshot_url: 'https://b.example.com/s.png',
  writeup: 'A small bot that reminds the club about meetings and posts the agenda.',
};

await check('an empty project is missing all four things', () => {
  const c = shipChecklist({});
  assert.equal(c.done, 0);
  assert.equal(c.shipped, false);
  assert.deepEqual(c.missing.map((i) => i.key), ['repo', 'demo', 'screenshot', 'writeup']);
});

await check('a complete project is shipped', () => {
  const c = shipChecklist(full);
  assert.equal(c.shipped, true);
  assert.equal(c.done, 4);
  assert.equal(c.missing.length, 0);
});

await check('http links and a one-line write-up do not count', () => {
  const c = shipChecklist({ ...full, demo_url: 'http://x.test', writeup: 'cool bot' });
  assert.deepEqual(c.missing.map((i) => i.key), ['demo', 'writeup']);
});

await check('the cover is stable per title and has initials', () => {
  assert.deepEqual(coverSeed('Homework Nagger'), coverSeed('Homework Nagger'));
  assert.equal(coverSeed('Homework Nagger').glyph, 'HN');
  assert.equal(coverSeed('Pong').glyph, 'PO');
  assert.equal(coverSeed('').glyph, '?');
  assert.ok(coverSeed('x').angle >= 0 && coverSeed('x').angle < 360);
});

const SCHEMA = fs.readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8');
const env = { ADMIN_PASSWORD: 'pw', SESSION_SECRET: 'test-secret', DB: makeTestDb(SCHEMA) };
const ctx = { waitUntil() {}, passThroughOnException() {} };
async function call(path, { cookie, method = 'GET', body } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await worker.fetch(new Request(`https://club.test${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }), env, ctx);
  const text = await res.text();
  return { status: res.status, body: (() => { try { return JSON.parse(text); } catch { return null; } })() };
}
const mk = async (name) => (await env.DB.prepare(`INSERT INTO users (email, name) VALUES (?, ?)`).bind(`${name}@example.com`, name).run()).meta.last_row_id;
const cookieFor = async (id) => `${USER_COOKIE}=${await signValue(env, `${id}:${Date.now() + 60_000}:0`)}`;
const maya = await cookieFor(await mk('Maya Rivera'));
const sam = await cookieFor(await mk('Sam Lee'));

let pid;
await check('a project is created with a screenshot and write-up and listed with them', async () => {
  const r = await call('/api/projects', { cookie: maya, method: 'POST', body: { title: 'Nag bot', description: 'Nags me', repo_url: full.repo_url, screenshot_url: full.screenshot_url, writeup: full.writeup } });
  assert.equal(r.status, 200);
  pid = r.body.id;
  const list = await call('/api/projects');
  const p = list.body.projects.find((x) => x.id === pid);
  assert.equal(p.screenshot_url, full.screenshot_url);
  assert.equal(p.author, 'Maya');
  assert.equal(shipChecklist(p).done, 3);
});

await check('only the owner can patch, and only https links are accepted', async () => {
  assert.equal((await call(`/api/projects/${pid}`, { cookie: sam, method: 'PATCH', body: { demo_url: 'https://x.test' } })).status, 404);
  assert.equal((await call(`/api/projects/${pid}`, { method: 'PATCH', body: { demo_url: 'https://x.test' } })).status, 401);
  assert.equal((await call(`/api/projects/${pid}`, { cookie: maya, method: 'PATCH', body: { demo_url: 'javascript:alert(1)' } })).status, 400);
  assert.equal((await call(`/api/projects/${pid}`, { cookie: maya, method: 'PATCH', body: { demo_url: full.demo_url } })).status, 200);
  const p = (await call('/api/projects')).body.projects.find((x) => x.id === pid);
  assert.equal(p.demo_url, 'https://b.example.com/');
  assert.equal(p.title, 'Nag bot');
  assert.equal(shipChecklist(p).shipped, true);
});

console.log(`build-door: ${passed} checks passed`);
