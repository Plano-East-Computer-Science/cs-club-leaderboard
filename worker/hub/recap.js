/**
 * F3 season recap: one signed-in member's own season, added up from tables that
 * already exist (check-ins, the ledger, problem solves, lessons, projects, Play).
 * Private to the member (it is /me's card), and the name is a first name so the
 * saved image is safe to post.
 */
import { Hono } from 'hono';

import { getLeaderboard } from '../db.js';
import { seasonOf, seasonLabel, seasonRange } from '../../shared/points.js';
import { bestStreakOf } from '../../shared/next/play/core.js';
import { requireUser } from './users.js';
import { weekMoves } from './standings.js';
import { firstName } from './names.js';

export const recapRouter = new Hono();

const MOVE_DAYS = 30;

recapRouter.get('/me/season', requireUser, async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const season = seasonOf(new Date());
  const { start, end } = seasonRange(season);
  const n = async (sql, ...args) => (await db.prepare(sql).bind(user.id, start, end, ...args).first()).n;
  const days = (a) => a.map((r) => r.date);

  const board = await getLeaderboard(db, season, { publicNames: true });
  const row = user.student_id ? board.find((r) => r.id === user.student_id) : null;
  const moves = row ? await weekMoves(db, season, season, board, Date.now(), MOVE_DAYS) : new Map();
  const play = (
    await db.prepare('SELECT date FROM play_results WHERE user_id = ? AND date >= ? AND date < ?').bind(user.id, start.slice(0, 10), end.slice(0, 10)).all()
  ).results;

  return c.json({
    season,
    label: seasonLabel(season),
    first_name: firstName(user.name),
    meetings: await n('SELECT COUNT(*) AS n FROM room_checkins WHERE user_id = ? AND joined_at >= ? AND joined_at < ?'),
    points: row?.points ?? 0,
    place: row?.place ?? null,
    total: board.length,
    moved: row ? moves.get(row.id)?.move ?? null : null,
    problems: await n('SELECT COUNT(*) AS n FROM problem_solves WHERE user_id = ? AND solved_at >= ? AND solved_at < ?'),
    lessons:
      (await n('SELECT COUNT(*) AS n FROM step_progress WHERE user_id = ? AND passed_at >= ? AND passed_at < ?')) +
      (await n('SELECT COUNT(*) AS n FROM lesson_progress WHERE user_id = ? AND done_at >= ? AND done_at < ?')),
    projects: await n('SELECT COUNT(*) AS n FROM projects WHERE user_id = ? AND created_at >= ? AND created_at < ? AND hidden = 0'),
    play_best: bestStreakOf(days(play)),
  });
});
