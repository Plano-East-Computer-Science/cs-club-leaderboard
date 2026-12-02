/**
 * Play (/api/play): finished daily games for signed-in players, their streak,
 * a weekly board (public, first names only), a backfill of pre-sign-in results and
 * synced in-progress games. One result per game per day per player (unique index).
 * Honour system like the daily problem: the browser plays, we record. Play
 * scores never feed season points.
 */
import { Hono } from 'hono';

import { currentUser, requireUser } from './users.js';
import { firstName } from './names.js';
import { SLUGS, addDays, backfillOpen, chicagoDate, dateOpen, isDate, resultError, streakOf, weekStart } from '../../shared/next/play/core.js';

export const playRouter = new Hono();

const BACKFILL_MAX = 800; // six games a day for a school year is about 1100; a real browser sends far fewer
const STATE_MAX = 4000; // characters of JSON per saved in-progress game

const insertResult = (db, uid, b) =>
  db
    .prepare(
      `INSERT INTO play_results (user_id, game, date, score, guesses, ms, detail) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, game, date) DO NOTHING`
    )
    .bind(uid, b.game, b.date, b.score, b.guesses ?? null, b.ms ?? null, b.detail ?? null);

async function mine(db, userId, today) {
  const results = (
    await db
      .prepare('SELECT game, date, score, guesses, ms, detail FROM play_results WHERE user_id = ? ORDER BY date DESC')
      .bind(userId)
      .all()
  ).results;
  return { today, results, streak: streakOf(results.map((r) => r.date), today) };
}

playRouter.get('/play/me', requireUser, async (c) => c.json(await mine(c.env.DB, c.get('user').id, chicagoDate())));

playRouter.post('/play/results', requireUser, async (c) => {
  const b = await c.req.json().catch(() => null);
  const err = resultError(b);
  if (err) return c.json({ error: err }, 400);
  const today = chicagoDate();
  if (!dateOpen(b.date, today)) return c.json({ error: 'Only today\'s and yesterday\'s puzzles can be saved.' }, 400);
  const user = c.get('user');
  const r = await insertResult(c.env.DB, user.id, b).run();
  if (!r.meta.changes) return c.json({ error: 'You already finished this puzzle.' }, 409);
  return c.json(await mine(c.env.DB, user.id, today));
});

// Results played before signing in. Same checks as a live result but any past date since the
// first puzzle; the first result per game per day still wins, so this can never overwrite one.
playRouter.post('/play/backfill', requireUser, async (c) => {
  const b = await c.req.json().catch(() => null);
  if (!b || !Array.isArray(b.results) || b.results.length > BACKFILL_MAX) return c.json({ error: 'Send up to 800 results.' }, 400);
  const today = chicagoDate();
  const good = b.results.filter((r) => !resultError(r) && backfillOpen(r.date, today));
  const uid = c.get('user').id;
  for (let i = 0; i < good.length; i += 50) await c.env.DB.batch(good.slice(i, i + 50).map((r) => insertResult(c.env.DB, uid, r)));
  return c.json({ ...(await mine(c.env.DB, uid, today)), skipped: b.results.length - good.length });
});

// In-progress daily games, so a puzzle started on a phone continues on a laptop. Latest write wins
// (`at` is the browser's clock in ms); a finished game is never reopened.
playRouter.get('/play/states', requireUser, async (c) => {
  const today = chicagoDate();
  const uid = c.get('user').id;
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT s.game, s.date, s.state, s.at FROM play_states s
         WHERE s.user_id = ? AND s.date >= ?
           AND NOT EXISTS (SELECT 1 FROM play_results r WHERE r.user_id = s.user_id AND r.game = s.game AND r.date = s.date)`
      )
      .bind(uid, addDays(today, -1))
      .all()
  ).results;
  return c.json({ states: rows.map((r) => ({ game: r.game, date: r.date, at: r.at, state: JSON.parse(r.state) })) });
});

playRouter.put('/play/states', requireUser, async (c) => {
  const b = await c.req.json().catch(() => null);
  if (!b || !SLUGS.includes(b.game) || !isDate(b.date) || !Number.isInteger(b.at) || b.at < 0 || b.state == null || typeof b.state !== 'object') {
    return c.json({ error: 'Send the game, date, time and state.' }, 400);
  }
  if (!dateOpen(b.date, chicagoDate())) return c.json({ error: "Only today's and yesterday's puzzles can be saved." }, 400);
  const state = JSON.stringify(b.state);
  if (state.length > STATE_MAX) return c.json({ error: 'That state is too large.' }, 400);
  const uid = c.get('user').id;
  const done = await c.env.DB.prepare('SELECT 1 AS x FROM play_results WHERE user_id = ? AND game = ? AND date = ?').bind(uid, b.game, b.date).first();
  if (done) return c.json({ error: 'You already finished this puzzle.' }, 409);
  await c.env.DB
    .prepare(
      `INSERT INTO play_states (user_id, game, date, state, at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, game, date) DO UPDATE SET state = excluded.state, at = excluded.at WHERE excluded.at > play_states.at`
    )
    .bind(uid, b.game, b.date, state, b.at)
    .run();
  return c.json({ ok: true });
});

// This week (Monday to today, Chicago): top 10 by points. Open to signed-out visitors, and always
// first names only (members are minors), no ids or emails. A signed-in player's own row is flagged.
playRouter.get('/play/board', async (c) => {
  const today = chicagoDate();
  const me = (await currentUser(c))?.id;
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT r.user_id AS uid, u.name, SUM(r.score) AS points, COUNT(*) AS games
         FROM play_results r JOIN users u ON u.id = r.user_id
         WHERE r.date >= ? AND r.date <= ? AND u.deleted_at IS NULL
         GROUP BY r.user_id
         ORDER BY points DESC, games DESC, MIN(r.created_at) ASC
         LIMIT 10`
      )
      .bind(weekStart(today), today)
      .all()
  ).results;
  return c.json({
    week: weekStart(today),
    rows: rows.map((r) => ({ name: firstName(r.name), points: r.points, games: r.games, me: r.uid === me })),
  });
});
