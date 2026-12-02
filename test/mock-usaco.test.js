/** Solo mock USACO: problem pick, countdown and summary (shared/mock-usaco.js). */
import assert from 'node:assert/strict';
import { pickMock, newSession, remainingMs, isOver, applySolve, finish, summarize, parseSession, LENGTHS } from '../shared/mock-usaco.js';

const bank = [
  { slug: 'a', difficulty: 1, tags: ['labs'] },
  { slug: 'b', difficulty: 2, tags: ['cp'] },
  { slug: 'c', difficulty: 3, tags: ['cp'] },
  { slug: 'd', difficulty: 3, tags: ['cp'] },
  { slug: 'e', difficulty: 4, tags: ['cp'] },
  { slug: 'f', difficulty: 5, tags: ['cp'] },
  { slug: 'g', difficulty: 3, tags: ['data'] },
];
const rng = () => 0.3;

// Bronze stays in its band and cp-tagged; silver is harder; easiest first.
const bronze = pickMock(bank, 'bronze', rng);
assert.equal(bronze.length, 3);
assert.ok(bronze.every((s) => ['b', 'c', 'd'].includes(s)));
const silver = pickMock(bank, 'silver', rng);
assert.ok(silver.every((s) => ['c', 'd', 'e', 'f'].includes(s)));
const diff = (s) => bank.find((p) => p.slug === s).difficulty;
assert.ok(silver.every((s, i) => i === 0 || diff(silver[i - 1]) <= diff(s)), 'easiest first');
assert.deepEqual(pickMock(bank, 'bronze', rng), bronze, 'same rng, same set');

// A thin bank still gives a set; fewer than three problems gives none; unknown division gives none.
assert.equal(pickMock(bank.slice(0, 3), 'silver', rng).length, 3);
assert.deepEqual(pickMock(bank.slice(0, 2), 'bronze', rng), []);
assert.deepEqual(pickMock(bank, 'gold', rng), []);
assert.deepEqual(pickMock(null, 'bronze'), []);

// The clock: short is 60 minutes, full is 240, and it never goes below zero.
assert.equal(LENGTHS.short.minutes, 60);
assert.equal(LENGTHS.full.minutes, 240);
const t0 = 1_000_000;
assert.equal(newSession({ division: 'gold', length: 'short', slugs: ['a', 'b', 'c'], now: t0 }), null);
assert.equal(newSession({ division: 'bronze', length: 'short', slugs: ['a'], now: t0 }), null);
let s = newSession({ division: 'bronze', length: 'short', slugs: ['a', 'b', 'c'], now: t0 });
assert.equal(remainingMs(s, t0 + 59 * 60_000), 60_000);
assert.equal(remainingMs(s, t0 + 61 * 60_000), 0);
assert.equal(isOver(s, t0 + 59 * 60_000), false);
assert.equal(isOver(s, t0 + 60 * 60_000), true);

// Solves record the time used; late, duplicate and foreign solves are ignored.
s = applySolve(s, 'a', t0 + 5 * 60_000);
s = applySolve(s, 'a', t0 + 9 * 60_000);
s = applySolve(s, 'zzz', t0 + 9 * 60_000);
assert.deepEqual(s.solved, { a: 300_000 });
assert.equal(applySolve(s, 'b', t0 + 61 * 60_000), s, 'no solves after the buzzer');

// Review numbers, with the time used stopping at the finish (or at the limit).
const done = finish(s, t0 + 20 * 60_000);
assert.equal(finish(done, t0 + 30 * 60_000).finishedAt, t0 + 20 * 60_000, 'finish is final');
assert.equal(applySolve(done, 'b', t0 + 21 * 60_000), done, 'no solves after finishing');
const sum = summarize(done, t0 + 99 * 60_000);
assert.equal(sum.solvedCount, 1);
assert.equal(sum.usedMs, 20 * 60_000);
assert.deepEqual(sum.problems.map((p) => [p.slug, p.solved, p.ms]), [['a', true, 300_000], ['b', false, null], ['c', false, null]]);
assert.equal(summarize(s, t0 + 999 * 60_000).usedMs, 60 * 60_000, 'time used caps at the limit');
assert.equal(finish(s, t0 + 999 * 60_000).finishedAt, t0 + 60 * 60_000);

// Saved sessions: round trip, junk is refused.
assert.deepEqual(parseSession(JSON.stringify(done)), done);
assert.equal(parseSession('{"v":2}'), null);
assert.equal(parseSession('not json'), null);
assert.equal(parseSession(JSON.stringify({ ...done, slugs: ['a'] })), null);

console.log('mock-usaco: ok');
