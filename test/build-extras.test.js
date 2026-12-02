/** Build extras (F2): teammate post rules and the showcase privacy filter. */
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { makeTestDb } from './d1-shim.js';
import worker from '../worker/index.js';
import { signValue } from '../worker/auth.js';
import { USER_COOKIE } from '../worker/hub/users.js';
import { cleanPost, MAX_INS } from '../worker/hub/team-posts.js';

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log(`  ok   ${name}`);
}

const SCHEMA = fs.readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8');
const env = { ADMIN_PASSWORD: 'pw', SESSION_SECRET: 'test-secret', DB: makeTestDb(SCHEMA) };
const ctx = { waitUntil() {}, passThroughOnException() {} };
async function call(path, { cookie, method = 'GET', body } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await worker.fetch(new Request(`https://club.test${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }), env, ctx);
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: (() => { try { return JSON.parse(text); } catch { return null; } })() };
}
const mk = async (name, role = 'member') =>
  (await env.DB.prepare('INSERT INTO users (email, name, role) VALUES (?, ?, ?)').bind(`${name.replace(/\s/g, '')}@example.com`, name, role).run()).meta.last_row_id;
const cookieFor = async (id) => `${USER_COOKIE}=${await signValue(env, `${id}:${Date.now() + 60_000}:0`)}`;

const mayaId = await mk('Maya Rivera');
const samId = await mk('Sam Lee');
const offId = await mk('Olive Officer', 'officer');
const maya = await cookieFor(mayaId);
const sam = await cookieFor(samId);
const off = await cookieFor(offId);
const cycleId = (await env.DB.prepare(`INSERT INTO cycles (slug, title, theme, status) VALUES ('fall', 'Fall', 'Anything', 'open')`).run()).meta.last_row_id;
const board = (cookie) => call(`/api/team-posts?type=cycle&id=${cycleId}`, { cookie });

await check('a post needs 8+ characters and a cycle or opportunity', () => {
  assert.ok(cleanPost({ text: 'short', target_type: 'cycle', target_id: 1 }).error);
  assert.ok(cleanPost({ text: 'A discord bot, need a css person', target_type: 'nope', target_id: 1 }).error);
  assert.equal(cleanPost({ text: 'A discord bot, need a css person', target_type: 'cycle', target_id: 1 }).value.id, 1);
});

let post;
await check('a member posts to a running cycle only, and signed out cannot', async () => {
  const body = { target_type: 'cycle', target_id: cycleId, text: 'Pong clone, need someone for art', skills: 'art' };
  assert.equal((await call('/api/team-posts', { method: 'POST', body })).status, 401);
  assert.equal((await call('/api/team-posts', { cookie: maya, method: 'POST', body: { ...body, target_id: 999 } })).status, 404);
  post = (await call('/api/team-posts', { cookie: maya, method: 'POST', body })).body.id;
  assert.ok(post);
});

await check("'I'm in' is public by first name, once, and not on your own post", async () => {
  assert.equal((await call(`/api/team-posts/${post}/in`, { cookie: maya, method: 'POST' })).status, 400);
  assert.equal((await call(`/api/team-posts/${post}/in`, { method: 'POST' })).status, 401);
  assert.equal((await call(`/api/team-posts/${post}/in`, { cookie: sam, method: 'POST' })).status, 200);
  assert.equal((await call(`/api/team-posts/${post}/in`, { cookie: sam, method: 'POST' })).status, 200);
  const list = (await board()).body.posts[0];
  assert.deepEqual(list.ins.map((i) => i.name), ['Sam']);
  assert.equal(list.joined, false);
  assert.equal((await board(sam)).body.posts[0].joined, true);
  assert.equal((await call(`/api/team-posts/${post}/in`, { cookie: sam, method: 'DELETE' })).status, 200);
  assert.equal((await board()).body.posts[0].ins.length, 0);
});

await check('replies are capped per post', async () => {
  for (let i = 0; i < MAX_INS; i++) await env.DB.prepare('INSERT INTO team_post_ins (post_id, user_id) VALUES (?, ?)').bind(post, await mk(`Filler${i}`)).run();
  assert.equal((await call(`/api/team-posts/${post}/in`, { cookie: sam, method: 'POST' })).status, 429);
});

await check('only officers can hide a post; hidden posts vanish and take no replies', async () => {
  assert.equal((await call(`/api/team-posts/${post}/hide`, { cookie: sam, method: 'POST' })).status, 401);
  assert.equal((await call(`/api/team-posts/${post}/hide`, { method: 'POST' })).status, 401);
  assert.equal((await board(off)).body.officer, true);
  assert.equal((await board(sam)).body.officer, false);
  assert.equal((await call(`/api/team-posts/${post}/hide`, { cookie: off, method: 'POST' })).status, 200);
  assert.equal((await board()).body.posts.length, 0);
  assert.equal((await call(`/api/team-posts/${post}/in`, { cookie: sam, method: 'POST' })).status, 404);
});

/* ------------------------------- showcase ------------------------------- */
const shipped = { repo_url: 'https://github.com/a/b', demo_url: 'https://b.example.com', screenshot_url: 'https://b.example.com/s.png', writeup: 'A small bot that reminds the club about meetings and posts the agenda.' };
const mkProject = (userId, title, extra = {}) => {
  const p = { ...shipped, ...extra };
  return env.DB.prepare('INSERT INTO projects (user_id, title, description, repo_url, demo_url, screenshot_url, writeup, hidden) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(userId, title, 'pitch', p.repo_url, p.demo_url, p.screenshot_url, p.writeup, p.hidden ?? 0).run();
};
await env.DB.prepare('UPDATE users SET show_full_name = 1 WHERE id = ?').bind(mayaId).run();
await env.DB.prepare('INSERT INTO portfolio_public (user_id) VALUES (?)').bind(mayaId).run();
await mkProject(mayaId, 'Shown');
await mkProject(mayaId, 'Unfinished', { writeup: 'short' });
await mkProject(mayaId, 'Hidden one', { hidden: 1 });
await mkProject(samId, 'Private maker'); // portfolio not public

await check('showcase lists only shipped, unhidden projects of public portfolios', async () => {
  const r = await call('/api/showcase');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.projects.map((p) => p.title), ['Shown']);
  assert.equal(r.headers?.get('cache-control'), 'no-cache', 'a change must show at once, so no browser may keep a copy');
  assert.ok(r.headers?.get('etag'));
});

await check('showcase shows a first name even when the member shows their full name', async () => {
  const p = (await call('/api/showcase')).body.projects[0];
  assert.equal(p.author, 'Maya');
  assert.ok(!JSON.stringify(p).includes('Rivera'));
  assert.ok(!('full' in p) && !('email' in p));
});

await check('making the portfolio private removes the project from the showcase', async () => {
  await env.DB.prepare('DELETE FROM portfolio_public WHERE user_id = ?').bind(mayaId).run();
  assert.equal((await call('/api/showcase')).body.projects.length, 0);
});

console.log(`build-extras: ${passed} checks passed`);
