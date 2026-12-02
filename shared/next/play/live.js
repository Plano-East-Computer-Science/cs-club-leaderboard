/**
 * Play Live (launch C1): a daily game played together in a meeting, Jackbox
 * style. Phones are controllers, the projector is the stage. The room's
 * Durable Object (worker/hub/room-do.js) keeps one game at a time and calls
 * into this file for every rule, so the rules are tested without a socket.
 *
 * The puzzle comes from the practice pool and skips the daily picks for today
 * and the coming week, so a meeting never spoils the daily game.
 *
 * Who sees what (view below):
 *   phone      its own board, never anyone else's; the answer only after the reveal
 *   projector  progress with no letters and no picks, first names, callouts;
 *              the podium and the answer only after the reveal
 *   console    everything, including who has finished and the answer
 *
 * Scores are for the podium only. Nothing here touches season points.
 *
 * Adding a game: add an entry to GAMES below (pick, fresh, move, done, score,
 * wall, phone, answer, callouts, detail), its slug to PLAY_GAMES in
 * shared/session-templates.js, and a phone and wall view in
 * src/pages/live/PlayLive.jsx.
 */
import { addDays, chicagoDate, dailyPicks, pointsFor, scoreGuess, shuffle } from './core.js';
import { ANSWERS } from './words.js';
import { ALLOWED } from './dict.js';
import { SNIPPETS } from './trace.js';

export const DEFAULT_MINUTES = 3;
const WALL_MAX = 60; // tiles on the projector; the counts still cover everyone
const AHEAD = 8; // days of daily picks a meeting puzzle stays clear of (today and the next week)
const range = (n) => Array.from({ length: n }, (_, i) => i);
const secs = (ms) => `${Math.round(ms / 100) / 10} s`;

/** Daily picks for today and the next AHEAD - 1 days. */
const upcoming = (slug, today, n, k) => new Set(range(AHEAD).flatMap((d) => dailyPicks(slug, addDays(today, d), n, k)));

/** Earliest of `list` by `key`, or null. */
const least = (list, key) => list.reduce((best, x) => (best == null || key(x) < key(best) ? x : best), null);

/* ---------------------------------- Keyword --------------------------------- */

const ROWS = 6;
const keyword = {
  name: 'Keyword',
  how: 'Guess the hidden five-letter CS term in six tries.',
  pick(seed, today) {
    const skip = upcoming('keyword', today, ANSWERS.length, 1);
    return { word: shuffle(range(ANSWERS.length), `live:keyword:${seed}`).find((i) => !skip.has(i)) };
  },
  fresh: () => ({ g: [], won: false, doneAt: null }),
  /** move: { word } */
  move(pz, p, m, at) {
    const word = String(m.word ?? '').toLowerCase();
    if (!/^[a-z]{5}$/.test(word)) return { error: 'Five letters.' };
    if (!ALLOWED.has(word)) return { error: 'Not in the word list.' };
    p.g.push(word);
    p.won = word === ANSWERS[pz.word].word;
    if (p.won || p.g.length >= ROWS) p.doneAt = at;
    return {};
  },
  score: (pz, p) => pointsFor('keyword', { won: p.won, guesses: p.g.length }),
  detail: (pz, p) => (p.won ? `${p.g.length} ${p.g.length === 1 ? 'guess' : 'guesses'}` : 'not solved'),
  solved: (pz, p) => p.won,
  marks: (pz, p) => p.g.map((w) => scoreGuess(w, ANSWERS[pz.word].word).map((x) => x[0]).join('')),
  /** The projector tile: colours only ('h' hit, 'n' near, 'm' miss), never letters. */
  wall(pz, p) {
    return { rows: this.marks(pz, p), won: p.won };
  },
  phone(pz, p) {
    const marks = this.marks(pz, p);
    return { rows: ROWS, guesses: p.g.map((w, i) => ({ w, m: marks[i] })), won: p.won };
  },
  answer: (pz) => ({ word: ANSWERS[pz.word].word, def: ANSWERS[pz.word].def }),
  callouts(pz, ps) {
    const won = ps.filter(([, p]) => p.won);
    const first = least(won, ([, p]) => p.doneAt);
    const fewest = least(won, ([, p]) => p.g.length * 1e9 + p.doneAt);
    return [
      first && { label: 'First to solve', uid: first[0], detail: secs(first[1].doneAt) },
      fewest && { label: 'Fewest guesses', uid: fewest[0], detail: `${fewest[1].g.length}` },
    ];
  },
};

/* ----------------------------------- Trace ---------------------------------- */

const COUNT = 5;
const options = (pz, k) => {
  const s = SNIPPETS[pz.items[k]];
  return shuffle([s.out, ...s.wrong], `live:trace:${pz.seed}:${k}`);
};
const right = (pz, p, k) => options(pz, k)[p.p[k]] === SNIPPETS[pz.items[k]].out;
const correctOf = (pz, p) => p.p.filter((_, k) => right(pz, p, k)).length;

const trace = {
  name: 'Trace',
  how: 'Read the Java. Call the exact output. Five snippets.',
  pick(seed, today) {
    const skip = upcoming('trace', today, SNIPPETS.length, COUNT);
    const items = shuffle(range(SNIPPETS.length), `live:trace:${seed}`)
      .filter((i) => !skip.has(i))
      .slice(0, COUNT)
      .sort((a, b) => SNIPPETS[a].level - SNIPPETS[b].level || a - b);
    return { seed: String(seed), items };
  },
  fresh: () => ({ p: [], at: [], doneAt: null }),
  /** move: { k, choice }: the answer to snippet k, which must be the next one. */
  move(pz, p, m, at) {
    const choice = Number(m.choice);
    if (m.k !== p.p.length) return { error: 'That snippet is already answered.' };
    if (!Number.isInteger(choice) || choice < 0 || choice >= options(pz, m.k).length) return { error: 'Pick one of the four.' };
    p.p.push(choice);
    p.at.push(at);
    if (p.p.length === COUNT) p.doneAt = at;
    return {};
  },
  score: (pz, p) => pointsFor('trace', { correct: correctOf(pz, p) }),
  detail: (pz, p) => `${correctOf(pz, p)} of ${COUNT}`,
  solved: (pz, p) => p.doneAt != null && correctOf(pz, p) === COUNT,
  /** The projector tile: counts only, never which option. */
  wall: (pz, p) => ({ answered: p.p.length, correct: correctOf(pz, p), of: COUNT }),
  phone(pz, p) {
    return {
      items: pz.items.map((i, k) => {
        const s = SNIPPETS[i];
        return { topic: s.topic, code: (s.helpers ? `${s.helpers}\n\n` : '') + s.code, options: options(pz, k) };
      }),
      // Right or wrong for their own answers; which option was right waits for the reveal.
      picks: p.p.map((c, k) => ({ c, ok: right(pz, p, k) })),
    };
  },
  answer: (pz, ps = []) => ({
    items: pz.items.map((i, k) => {
      const s = SNIPPETS[i];
      const tried = ps.filter(([, p]) => p.p.length > k);
      return { topic: s.topic, code: (s.helpers ? `${s.helpers}\n\n` : '') + s.code, out: s.out, why: s.why, right: tried.filter(([, p]) => right(pz, p, k)).length, tried: tried.length };
    }),
  }),
  callouts(pz, ps) {
    const first = least(ps.filter(([, p]) => this.solved(pz, p)), ([, p]) => p.doneAt);
    // The quickest single correct answer, timed from the previous answer (or the start).
    const quick = ps.flatMap(([u, p]) => p.p.map((_, k) => (right(pz, p, k) ? { u, ms: p.at[k] - (p.at[k - 1] ?? 0) } : null)).filter(Boolean));
    const fastest = least(quick, (x) => x.ms);
    return [
      first && { label: 'First to solve', uid: first[0], detail: secs(first[1].doneAt) },
      fastest && { label: 'Fastest correct', uid: fastest.u, detail: secs(fastest.ms) },
    ];
  },
};

export const GAMES = { keyword, trace };

/* ------------------------------- the live game ------------------------------ */

/**
 * A new game for a play block. `game` may override the block's choice (the
 * console can run the other one). Returns { play } or { error }.
 */
export function start(block, { id, seed, now, today = chicagoDate(new Date(now)), game } = {}) {
  if (block?.type !== 'play') return { error: 'Games run in a Play block.' };
  const slug = GAMES[game] ? game : block.play?.game;
  if (!Object.hasOwn(GAMES, slug ?? '')) return { error: 'Pick Keyword or Trace.' };
  const minutes = Number(block.play?.minutes) || DEFAULT_MINUTES;
  return { play: { id, game: slug, phase: 'live', puzzle: GAMES[slug].pick(seed, today), startedAt: now, endsAt: now + minutes * 60_000, players: {} } };
}

/**
 * One player's move. Validates everything: the game is live and the same game,
 * time is not up, the player has not finished, and the game's own rules. A
 * refused move leaves no trace. Returns {} or { error }.
 */
export function move(play, uid, m, now) {
  if (!play || play.phase !== 'live') return { error: 'The game is not running.' };
  if (m?.id !== play.id) return { error: 'That game has ended. A new one is on.' };
  if (now > play.endsAt) return { error: 'Time is up.' };
  const g = GAMES[play.game];
  const had = play.players[uid];
  if (had?.doneAt != null) return { error: 'You have finished. Watch the screen.' };
  const p = had ? structuredClone(had) : g.fresh();
  const r = g.move(play.puzzle, p, m, now - play.startedAt);
  if (r.error) return r;
  play.players[uid] = p;
  return { first: !had };
}

export function end(play) {
  if (play?.phase === 'live') play.phase = 'over';
}

/** True when everyone connected has finished, so the game can end early. */
export const allDone = (play, present) => present.length > 0 && present.every((u) => play.players[u]?.doneAt != null);

/** Players by score, then by finishing time (unfinished last). Only those who played. */
export function standings(play) {
  const g = GAMES[play.game];
  return Object.entries(play.players)
    .map(([uid, p]) => ({ uid, score: g.score(play.puzzle, p), ms: p.doneAt ?? Infinity, done: p.doneAt != null, detail: g.detail(play.puzzle, p) }))
    .sort((a, b) => b.score - a.score || a.ms - b.ms || (a.uid < b.uid ? -1 : 1));
}

/**
 * What one socket gets. `nameOf(uid)` is already first names for every role
 * but the console; `order` is uids in check-in order, so the wall keeps its
 * places and never carries a user id.
 */
export function view(play, { role, uid, nameOf, order = [] }) {
  if (!play) return null;
  const g = GAMES[play.game];
  const pz = play.puzzle;
  const entries = Object.entries(play.players);
  const revealed = play.phase === 'revealed';
  const host = role === 'host';
  const out = {
    id: play.id,
    game: play.game,
    name: g.name,
    how: g.how,
    phase: play.phase,
    startedAt: play.startedAt,
    endsAt: play.endsAt,
    playing: entries.length,
    finished: entries.filter(([, p]) => p.doneAt != null).length,
    callouts: g.callouts(pz, entries).filter(Boolean).map((c) => ({ label: c.label, name: nameOf(c.uid), detail: c.detail })),
  };
  if (host || role === 'screen') {
    const pos = new Map(order.map((u, i) => [u, i]));
    out.wall = entries
      .map(([u, p]) => ({ n: pos.get(u) ?? order.length, name: nameOf(u), done: p.doneAt != null, ...g.wall(pz, p) }))
      .sort((a, b) => a.n - b.n)
      .slice(0, WALL_MAX);
  }
  // The podium is for those who finished (solved, or used every try); a half-played board does not place.
  const placed = standings(play).filter((r) => r.done);
  if (revealed || host) {
    out.podium = placed.slice(0, 3).map((r, i) => ({ place: i + 1, name: nameOf(r.uid), score: r.score, detail: r.detail }));
    out.answer = g.answer(pz, entries);
  }
  if (host) out.standings = standings(play).map((r) => ({ name: nameOf(r.uid), done: r.done, score: r.score, detail: r.detail }));
  if (role === 'student') {
    const p = play.players[uid] ?? g.fresh();
    out.me = { done: p.doneAt != null, ...g.phone(pz, p) };
    if (revealed) {
      const mine = placed.findIndex((r) => r.uid === uid);
      out.me.place = mine < 0 ? null : mine + 1;
    }
  }
  return out;
}
