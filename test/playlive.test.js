/**
 * Launch C1, Play Live: the daily games played together in a meeting. The
 * rules (shared/next/play/live.js) and the room Durable Object over a fake D1:
 * puzzle choice stays clear of the daily game, scoring and podium order, every
 * message validated, and the projector's socket never gets letters, picks or
 * answers before the reveal.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeTestDb } from './d1-shim.js';
import { Room } from '../worker/hub/room-do.js';
import * as S from '../worker/hub/session.js';
import * as P from '../shared/next/play/live.js';
import { addDays, dailyPicks, scoreGuess, shuffle } from '../shared/next/play/core.js';
import { ANSWERS } from '../shared/next/play/words.js';
import { ALLOWED } from '../shared/next/play/dict.js';
import { SNIPPETS } from '../shared/next/play/trace.js';
import { BLOCK_TYPES, PLAY_GAMES, cleanBlocks, studentBlocks, templateBlocks } from '../shared/session-templates.js';

const schema = fs.readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8');
let passed = 0;
const ok = (name) => {
  passed++;
  console.log(`  ok   ${name}`);
};

/* ------------------------------ the block type ------------------------------ */
{
  assert.ok(BLOCK_TYPES.includes('play'));
  assert.deepEqual(PLAY_GAMES.sort(), Object.keys(P.GAMES).sort(), 'every game the planner offers has live rules');
  const [blk] = cleanBlocks([{ type: 'play', title: 'Warm-up', minutes: 5, play: { game: 'rm -rf', minutes: 900 } }]);
  assert.deepEqual(blk.play, { game: 'keyword', minutes: 3 }, 'unknown games and silly lengths fall back');
  assert.deepEqual(cleanBlocks([{ type: 'play', play: { game: 'trace', minutes: '7' } }])[0].play, { game: 'trace', minutes: 7 });
  assert.deepEqual(studentBlocks([blk])[0].play, { game: 'keyword', minutes: 3 });
  assert.equal(templateBlocks('build', 60)[0].type, 'play', 'Build night warms up with a game');
  assert.equal(templateBlocks('duel', 60)[0].play.game, 'trace', 'Duel night warms up with Trace');
  ok('play blocks: validated, in Build and Duel night, nothing private to strip');
}

/* ------------------------------ puzzle choice ------------------------------ */
{
  const today = '2026-12-02';
  for (let n = 0; n < 200; n++) {
    const kw = P.GAMES.keyword.pick(`ROOM:${n}`, today);
    for (let d = 0; d < 8; d++) assert.notEqual(kw.word, dailyPicks('keyword', addDays(today, d), ANSWERS.length)[0], 'never this week\'s daily word');
    const tr = P.GAMES.trace.pick(`ROOM:${n}`, today);
    assert.equal(new Set(tr.items).size, 5, 'five different snippets');
    const daily = new Set([0, 1, 2, 3, 4, 5, 6, 7].flatMap((d) => dailyPicks('trace', addDays(today, d), SNIPPETS.length, 5)));
    assert.ok(tr.items.every((i) => !daily.has(i)), 'never this week\'s daily snippets');
    assert.ok(tr.items.every((i, k) => !k || SNIPPETS[tr.items[k - 1]].level <= SNIPPETS[i].level), 'easy to hard');
  }
  assert.deepEqual(P.GAMES.keyword.pick('A:1', today), P.GAMES.keyword.pick('A:1', today), 'the same seed is the same puzzle');
  const words = new Set(Array.from({ length: 20 }, (_, n) => P.GAMES.keyword.pick(`A:${n}`, today).word));
  assert.ok(words.size > 10, 'different games get different words');
  ok('puzzle choice: practice pool, clear of the daily game, seeded');
}

/* ---------------------------- scoring and podium ---------------------------- */
const block = (game, minutes = 3) => cleanBlocks([{ type: 'play', title: 'Warm-up', minutes: 5, play: { game, minutes } }])[0];
const wrongWord = (answer) => [...ALLOWED].find((w) => w !== answer && /^[a-z]{5}$/.test(w));
{
  const T0 = 1_000_000;
  const { play } = P.start(block('keyword'), { id: 1, seed: 'X:1', now: T0, today: '2026-12-02' });
  const answer = ANSWERS[play.puzzle.word].word;
  const miss = wrongWord(answer);
  assert.equal(play.endsAt, T0 + 3 * 60_000);

  assert.equal(P.move(play, 'a', { id: 1, word: 'zz' }, T0 + 1).error, 'Five letters.');
  assert.equal(P.move(play, 'a', { id: 1, word: 'qqqqq' }, T0 + 1).error, 'Not in the word list.');
  assert.equal(P.move(play, 'a', { id: 9, word: answer }, T0 + 1).error, 'That game has ended. A new one is on.');
  assert.deepEqual(play.players, {}, 'a refused move leaves no trace');

  P.move(play, 'a', { id: 1, word: miss }, T0 + 5_000);
  P.move(play, 'a', { id: 1, word: answer }, T0 + 30_000); // 2 guesses, 30 s
  P.move(play, 'b', { id: 1, word: answer }, T0 + 40_000); // 1 guess, 40 s
  P.move(play, 'c', { id: 1, word: answer.toUpperCase() }, T0 + 20_000); // 1 guess, 20 s (case does not matter)
  for (let i = 0; i < 6; i++) P.move(play, 'd', { id: 1, word: miss }, T0 + 1000 * (i + 1)); // out of rows
  assert.equal(P.move(play, 'c', { id: 1, word: answer }, T0 + 50_000).error, 'You have finished. Watch the screen.');
  assert.equal(P.move(play, 'e', { id: 1, word: answer }, T0 + 3 * 60_000 + 1).error, 'Time is up.');

  const st = P.standings(play);
  assert.deepEqual(st.map((r) => [r.uid, r.score]), [['c', 100], ['b', 100], ['a', 90], ['d', 10]], 'score first, then the faster finish');
  const v = P.view(play, { role: 'screen', nameOf: (u) => u.toUpperCase(), order: ['d', 'c', 'b', 'a'] });
  assert.deepEqual(v.callouts, [{ label: 'First to solve', name: 'C', detail: '20 s' }, { label: 'Fewest guesses', name: 'C', detail: '1' }]);
  assert.deepEqual(v.wall.map((x) => x.name), ['D', 'C', 'B', 'A'], 'the wall keeps check-in order');
  assert.deepEqual(v.wall[3].rows, [scoreGuess(miss, answer).map((x) => x[0]).join(''), 'hhhhh']);
  assert.equal(v.podium, undefined, 'no podium before the reveal');
  play.phase = 'revealed';
  const r = P.view(play, { role: 'screen', nameOf: (u) => u.toUpperCase(), order: [] });
  assert.deepEqual(r.podium.map((x) => [x.place, x.name, x.detail]), [[1, 'C', '1 guess'], [2, 'B', '1 guess'], [3, 'A', '2 guesses']]);
  assert.equal(r.answer.word, answer);
  ok('Keyword: validated guesses, scores, callouts, podium order');
}
{
  const T0 = 5_000_000;
  const { play } = P.start(block('trace'), { id: 2, seed: 'X:2', now: T0, today: '2026-12-02' });
  const opts = P.view(play, { role: 'student', uid: 'a', nameOf: String }).me.items.map((x) => x.options);
  const good = play.puzzle.items.map((i, k) => opts[k].indexOf(SNIPPETS[i].out));
  const bad = good.map((g) => (g + 1) % 4);
  assert.ok(good.every((g) => g >= 0), 'the right output is among the options');

  assert.equal(P.move(play, 'a', { id: 2, k: 1, choice: 0 }, T0).error, 'That snippet is already answered.', 'snippets in order');
  assert.equal(P.move(play, 'a', { id: 2, k: 0, choice: 4 }, T0).error, 'Pick one of the four.');
  assert.equal(P.move(play, 'a', { id: 2, k: 0, choice: '1; drop' }, T0).error, 'Pick one of the four.');
  // a: all right, 50 s. b: all right, 40 s, with a 2-second answer. c: four right, 30 s. d: two answers, then time runs out.
  const run = (u, picks, times) => picks.forEach((c, k) => assert.ok(!P.move(play, u, { id: 2, k, choice: c }, T0 + times[k]).error));
  run('a', good, [10_000, 20_000, 30_000, 40_000, 50_000]);
  run('b', good, [10_000, 12_000, 25_000, 35_000, 40_000]);
  run('c', [bad[0], ...good.slice(1)], [5_000, 10_000, 15_000, 20_000, 30_000]);
  run('d', good.slice(0, 2), [20_000, 25_000]);
  assert.equal(P.move(play, 'a', { id: 2, k: 0, choice: good[0] }, T0 + 60_000).error, 'You have finished. Watch the screen.');

  assert.deepEqual(P.standings(play).map((r) => [r.uid, r.score, r.detail]), [['b', 100, '5 of 5'], ['a', 100, '5 of 5'], ['c', 80, '4 of 5'], ['d', 40, '2 of 5']]);
  const v = P.view(play, { role: 'screen', nameOf: String, order: ['a', 'b', 'c', 'd'] });
  assert.deepEqual(v.callouts, [{ label: 'First to solve', name: 'b', detail: '40 s' }, { label: 'Fastest correct', name: 'b', detail: '2 s' }]);
  assert.deepEqual(v.wall.find((x) => x.name === 'c'), { n: 2, name: 'c', done: true, answered: 5, correct: 4, of: 5 });
  const me = P.view(play, { role: 'student', uid: 'c', nameOf: String }).me;
  assert.deepEqual(me.picks.map((x) => x.ok), [false, true, true, true, true], 'a phone learns right or wrong for its own answers');
  assert.equal(JSON.stringify(me).includes('"why"'), false, 'but not the explanations before the reveal');
  assert.equal(P.allDone(play, ['a', 'b', 'c']), true);
  assert.equal(P.allDone(play, ['a', 'd']), false);
  ok('Trace: answers in order, scores, callouts, podium order');
}

/* ------------------------------- in the room ------------------------------- */

class Ws {
  constructor(att) {
    this.att = att;
    this.sent = [];
  }
  deserializeAttachment() {
    return this.att;
  }
  send(x) {
    this.sent.push(JSON.parse(x));
  }
}
const store = new Map();
let alarmAt = 0;
const db = makeTestDb(schema);
db.exec(`INSERT INTO users (id, email, name) VALUES (2, 'b@x.org', 'Ben Bell'), (10, 'z@x.org', 'Zara Quinn')`);
db.exec(`INSERT INTO rooms (code, title, kind, template) VALUES ('ROOM', 'Build night', 'meeting', 'build')`);
db.exec(`INSERT INTO room_checkins (code, user_id) VALUES ('ROOM', 2), ('ROOM', 10)`);

const host = new Ws({ role: 'host', uid: 'host' });
const screen = new Ws({ role: 'screen', uid: 'screen' });
const zara = new Ws({ role: 'student', uid: '10', name: 'Zara Quinn' });
const ben = new Ws({ role: 'student', uid: '2', name: 'Ben Bell' });
const ctx = {
  storage: { get: async (k) => store.get(k), put: async (k, v) => void store.set(k, structuredClone(v)), setAlarm: async (t) => void (alarmAt = t) },
  blockConcurrencyWhile: (fn) => fn(),
  getWebSockets: () => [host, screen, zara, ben],
};
const room = new Room(ctx, { DB: db });
await new Promise((r) => setTimeout(r, 0));
room.s.code = 'ROOM';
room.s.session = S.newSession({ template: 'build' });
room.arrive('10', 'Zara Quinn');
room.arrive('2', 'Ben Bell');
const msg = (ws, m) => room.webSocketMessage(ws, JSON.stringify(m));
const last = (ws) => ws.sent.at(-1);

{
  await msg(host, { t: 'play_start' });
  assert.equal(last(host).text, 'Games run in a Play block.', 'only in a play block');
  await msg(host, { t: 'block_go', i: 0 });
  assert.equal(room.s.session.blocks[0].type, 'play');
  await msg(zara, { t: 'play_start' });
  assert.equal(room.s.play, null, 'a member cannot start a game');
  await msg(host, { t: 'play_start' });
  const play = room.s.play;
  assert.equal(play.game, 'keyword');
  assert.equal(alarmAt, play.endsAt, 'the alarm ends it on time');
  const answer = ANSWERS[play.puzzle.word].word;
  const guesses = [wrongWord(answer), [...ALLOWED].filter((w) => w !== answer && /^[a-z]{5}$/.test(w))[7]];

  await msg(zara, { t: 'play_move', id: play.id, word: guesses[0] });
  await msg(ben, { t: 'play_move', id: play.id, word: guesses[1] });
  await msg(ben, { t: 'play_move', id: play.id, word: 'qqqqq' });
  assert.equal(last(ben).text, 'Not in the word list.', 'a refused guess comes back as a notice to that phone');
  await msg(zara, { t: 'play_reveal_please' });
  await msg(zara, { t: 'play_reveal' });
  assert.equal(room.s.play.phase, 'live', 'a member cannot reveal');

  assert.deepEqual(last(zara).play.me.guesses.map((g) => g.w), [guesses[0]], 'a phone sees its own letters');
  assert.equal(JSON.stringify(last(zara).play).includes(guesses[1]), false, 'and nobody else\'s');
  assert.equal(last(zara).play.wall, undefined, 'phones do not get the wall');
  assert.equal(last(host).play.answer.word, answer, 'the console knows the answer');
  assert.deepEqual(last(host).play.standings.map((x) => x.name).sort(), ['Ben Bell', 'Zara Quinn']);

  // Zara solves it; the room counts that as taking part, never as season points.
  await msg(zara, { t: 'play_move', id: play.id, word: answer });
  const row = await db.prepare('SELECT exit_kind FROM room_checkins WHERE code = ? AND user_id = ?').bind('ROOM', 10).first();
  assert.equal(row.exit_kind, 'play');
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM point_events').bind().first()).n, 0, 'no season points');
  assert.deepEqual(last(screen).play.callouts.map((c) => [c.label, c.name]), [['First to solve', 'Zara'], ['Fewest guesses', 'Zara']]);

  // Freeze while live: the frame must be just as clean.
  await msg(host, { t: 'screen', freeze: true });
  const frozen = last(screen);
  await msg(host, { t: 'screen', freeze: false });

  for (const m of [...screen.sent, frozen, room.view('screen', 'screen')]) {
    if (!m.play) continue;
    const all = JSON.stringify(m);
    for (const w of [answer, ...guesses]) {
      assert.ok(!all.includes(`"${w}"`) && !all.includes(w.toUpperCase()), `the screen never gets the word or a guess (${w})`);
    }
    const p = JSON.stringify(m.play);
    assert.ok(!/"(answer|me|standings|podium|w|word|def|g)"/.test(p), 'no answer, board, standings or podium on the screen');
    assert.ok(!p.includes('Quinn') && !p.includes('Bell'), 'first names only');
    assert.ok(m.play.wall.every((x) => x.rows.every((r) => /^[hnm]{5}$/.test(r))), 'colours only');
  }
  ok('the screen socket gets colours, counts and first names, never letters or the answer, live or frozen');

  await msg(host, { t: 'screen', blackout: true });
  assert.equal(last(screen).blackout, true, 'blackout holds during a game');
  await msg(host, { t: 'screen', blackout: false });

  // Ben runs out of time: the alarm ends the game.
  const realNow = Date.now;
  Date.now = () => play.endsAt + 10;
  await room.alarm();
  Date.now = realNow;
  assert.equal(room.s.play.phase, 'over');
  await msg(ben, { t: 'play_move', id: play.id, word: answer });
  assert.equal(last(ben).text, 'The game is not running.');
  assert.equal(last(screen).play.podium, undefined, 'over is not revealed');

  await msg(host, { t: 'play_reveal' });
  const rv = last(screen).play;
  assert.equal(rv.answer.word, answer, 'the reveal shows the word');
  assert.deepEqual(rv.podium.map((x) => [x.place, x.name]), [[1, 'Zara']], 'podium of first names, finishers only (Ben ran out of time)');
  assert.equal(last(zara).play.me.place, 1);
  assert.equal(last(ben).play.me.place, null);
  ok('time up, then the reveal: podium and answer for everyone');

  await msg(host, { t: 'play_start', game: 'trace' });
  assert.equal(room.s.play.game, 'trace', 'the console can run the other game');
  assert.notEqual(room.s.play.id, play.id);
  await msg(zara, { t: 'play_move', id: play.id, word: answer });
  assert.equal(last(zara).text, 'That game has ended. A new one is on.', 'a move from the last game is refused');

  const items = room.view('student', '10').play.me.items;
  const outs = room.s.play.puzzle.items.map((i) => SNIPPETS[i].out);
  for (const m of [last(screen), room.view('screen', 'screen')]) {
    const p = JSON.stringify(m.play);
    assert.ok(!/"(code|options|out|why|items|picks)"/.test(p), 'no snippets, options or outputs on the screen');
  }
  assert.ok(items.every((x) => x.options.length === 4) && !JSON.stringify(items).includes('"out"'), 'phones get the snippets, not which output is right');
  // Ben and Zara both finish: the game ends early.
  for (const ws of [zara, ben]) {
    for (let k = 0; k < 5; k++) await msg(ws, { t: 'play_move', id: room.s.play.id, k, choice: items[k].options.indexOf(outs[k]) });
  }
  assert.equal(room.s.play.phase, 'over', 'everyone here finished, so it ends');
  assert.equal(last(screen).play.finished, 2);

  await msg(host, { t: 'block_next' });
  assert.equal(room.s.play, null, 'the game belongs to its block');
  ok('Trace in the room, a new game per start, early finish, cleared with the block');
}

console.log(`playlive: ${passed} checks passed`);
