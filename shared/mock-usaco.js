/**
 * Solo mock USACO: pick three bank problems at a division's level, run a real
 * countdown, and sum up the attempt. Pure functions over a plain session
 * object so test/mock-usaco.test.js checks them without a browser; the page
 * (src/pages/MockUsaco.jsx) keeps the session in localStorage.
 *
 *   session { v: 1, division, length, slugs: [slug], startedAt, finishedAt, solved: { slug: ms } }
 *
 * Judging is in the browser like the rest of the bank (honour system), so
 * times are the member's own clock; nothing here is a leaderboard.
 */

export const DIVISIONS = {
  bronze: { name: 'Bronze', band: [2, 3] },
  silver: { name: 'Silver', band: [3, 5] },
};
export const LENGTHS = {
  short: { name: 'Short', minutes: 60 },
  full: { name: 'Full contest', minutes: 240 },
};
export const PROBLEM_COUNT = 3;

const shuffled = (list, rng) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/**
 * Three problems for a division, easiest first, from bank rows
 * [{ slug, title, difficulty, tags }]. In-band problems with a contest tag
 * come first, then any in-band, then contest-tagged, then the rest, so a thin
 * bank still gives a full set. Within a group the order is random (rng).
 * Returns [] when the bank has fewer than three problems.
 */
export function pickMock(bank, division, rng = Math.random) {
  const d = DIVISIONS[division];
  if (!d) return [];
  const rows = (Array.isArray(bank) ? bank : []).filter((p) => p?.slug);
  const rank = (p) => {
    const inBand = p.difficulty >= d.band[0] && p.difficulty <= d.band[1];
    const cp = (Array.isArray(p.tags) ? p.tags : String(p.tags || '').split(',')).includes('cp');
    return (inBand ? 0 : 2) + (cp ? 0 : 1);
  };
  const picked = shuffled(rows, rng).sort((a, b) => rank(a) - rank(b)).slice(0, PROBLEM_COUNT);
  if (picked.length < PROBLEM_COUNT) return [];
  return picked.sort((a, b) => a.difficulty - b.difficulty).map((p) => p.slug);
}

export function newSession({ division, length, slugs, now }) {
  if (!DIVISIONS[division] || !LENGTHS[length] || !Array.isArray(slugs) || slugs.length !== PROBLEM_COUNT) return null;
  return { v: 1, division, length, slugs: [...slugs], startedAt: now, finishedAt: null, solved: {} };
}

export const limitMs = (s) => LENGTHS[s.length].minutes * 60_000;
export const remainingMs = (s, now) => Math.max(0, s.startedAt + limitMs(s) - now);
export const isOver = (s, now) => Boolean(s.finishedAt) || remainingMs(s, now) === 0;

/** Records a pass at `now`. Ignored once the clock has run out, the attempt ended, or the problem is already solved. */
export function applySolve(s, slug, now) {
  if (isOver(s, now) || !s.slugs.includes(slug) || s.solved[slug] != null) return s;
  return { ...s, solved: { ...s.solved, [slug]: now - s.startedAt } };
}

/** Ends the attempt early (or at the buzzer). The time used stops there. */
export const finish = (s, now) => (s.finishedAt ? s : { ...s, finishedAt: Math.min(now, s.startedAt + limitMs(s)) });

/** What the review screen shows: per problem result, solved count and time used. */
export function summarize(s, now) {
  const end = s.finishedAt ?? Math.min(now, s.startedAt + limitMs(s));
  return {
    problems: s.slugs.map((slug) => ({ slug, solved: s.solved[slug] != null, ms: s.solved[slug] ?? null })),
    solvedCount: s.slugs.filter((x) => s.solved[x] != null).length,
    usedMs: Math.max(0, end - s.startedAt),
    limitMs: limitMs(s),
  };
}

/** Only a well-formed saved session is trusted when read back from storage. */
export function parseSession(raw) {
  try {
    const s = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const ok = s && s.v === 1 && DIVISIONS[s.division] && LENGTHS[s.length] && Array.isArray(s.slugs) && s.slugs.length === PROBLEM_COUNT
      && Number.isFinite(s.startedAt) && s.solved && typeof s.solved === 'object';
    return ok ? s : null;
  } catch {
    return null;
  }
}
