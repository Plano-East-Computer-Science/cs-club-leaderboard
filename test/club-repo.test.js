/** Club open-source board: repo setting validation, issue filtering, and the Worker's cache and officer route. */
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { makeTestDb } from './d1-shim.js';
import { parseClubRepo, cleanIssues, isFreshIssues } from '../shared/club-repo.js';
import { refreshClubIssues, clubProject } from '../worker/hub/club-repo.js';
import { setSetting } from '../worker/db.js';

const schema = fs.readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8');

// validation
assert.equal(parseClubRepo('Plano-East/club-site'), 'Plano-East/club-site');
assert.equal(parseClubRepo(' https://github.com/Plano-East/club-site.git/ '), 'Plano-East/club-site');
assert.equal(parseClubRepo(''), null);
for (const bad of ['nope', 'a/b/c', 'http://github.com/a/b', 'https://evil.com/a/b', 'a/..', 'a b/c', '/x', 'a/b?x=1']) assert.equal(parseClubRepo(bad), null, bad);

// filtering: pull requests and closed issues drop out, labels flatten
const gh = (o) => ({ number: 1, title: 'T', html_url: 'https://github.com/a/b/issues/1', state: 'open', labels: [{ name: 'good first issue' }, { name: 'docs' }], ...o });
const out = cleanIssues([gh(), gh({ number: 2, pull_request: {} }), gh({ number: 3, state: 'closed' }), gh({ number: 4, html_url: 'javascript:x' }), null]);
assert.deepEqual(out, [{ number: 1, title: 'T', url: 'https://github.com/a/b/issues/1', labels: ['good first issue', 'docs'] }]);
assert.deepEqual(cleanIssues({ message: 'rate limited' }), []);

// freshness
assert.ok(isFreshIssues(1_000, 1_000 + 49 * 60_000) && !isFreshIssues(1_000, 1_000 + 51 * 60_000) && !isFreshIssues(0, 10 * 60_000 * 60));

// caching: unset does nothing; set fetches once, then serves the cache until stale; errors keep old issues
const env = { DB: makeTestDb(schema) };
let calls = 0;
let reply = () => new Response(JSON.stringify([gh()]), { status: 200 });
const fetchFn = async () => (calls++, reply());
assert.deepEqual(await clubProject(env.DB), { repo: '', issues: [] });
assert.equal((await refreshClubIssues(env, { fetchFn })).refreshed, 0);
assert.equal(calls, 0);

await setSetting(env.DB, 'club_repo', 'a/b');
assert.deepEqual(await clubProject(env.DB), { repo: 'a/b', issues: [] }); // set but not fetched yet: nothing shown
await refreshClubIssues(env, { fetchFn, now: 1_000_000 });
await refreshClubIssues(env, { fetchFn, now: 1_000_000 + 60_000 });
assert.equal(calls, 1, 'fresh cache is not refetched');
assert.equal((await clubProject(env.DB)).issues.length, 1);

reply = () => new Response('{}', { status: 403 });
await refreshClubIssues(env, { fetchFn, now: 1_000_000 + 3_600_000 });
assert.equal(calls, 2);
assert.equal((await clubProject(env.DB)).issues.length, 0, 'a failed lookup shows nothing rather than stale data');
reply = () => new Response(JSON.stringify([gh()]), { status: 200 });
await refreshClubIssues(env, { fetchFn, now: 1_000_000 + 3_600_000 * 2 });
assert.equal((await clubProject(env.DB)).issues.length, 1);

console.log('club-repo ok');
