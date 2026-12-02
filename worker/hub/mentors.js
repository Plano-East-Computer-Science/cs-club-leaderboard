/**
 * F3 mentor match. A member asks to be matched with a graduate in a topic; an officer
 * pairs them from HQ Members. The member sees the mentor's name, topic and the semester on
 * their own profile and nothing else: graduates are adults and members are minors, so
 * contact details stay officer-only and there is no messaging. Officers pass the
 * introduction along by hand, the way alumni questions work.
 */
import { Hono } from 'hono';

import { requireUser } from './users.js';
import { seasonOf, seasonLabel } from '../../shared/points.js';

export const mentorsRouter = new Hono();
export const mentorsAdminRouter = new Hono();

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/* --------------------------------- member --------------------------------- */

// Only the member's own rows (as mentee, or as the mentor an officer linked to their account). The mentor's name, year and what they do; never `contact`.
mentorsRouter.get('/me/mentoring', requireUser, async (c) => {
  const db = c.env.DB;
  const id = c.get('user').id;
  const request = await db.prepare(`SELECT id, topic, created_at FROM mentor_requests WHERE user_id = ? AND status = 'open'`).bind(id).first();
  const matches = (
    await db
      .prepare(
        `SELECT m.id, m.topic, m.semester, a.name, a.grad_year, a.doing
         FROM mentor_matches m JOIN alumni a ON a.id = m.alumni_id WHERE m.user_id = ? ORDER BY m.id DESC`
      )
      .bind(id)
      .all()
  ).results.map((m) => ({ ...m, semester_label: seasonLabel(m.semester) }));
  // Matches where this member is the mentor: the mentee's first name, topic and semester only.
  const mentoring = (
    await db
      .prepare(
        `SELECT m.id, m.topic, m.semester, u.name FROM mentor_matches m JOIN alumni a ON a.id = m.alumni_id JOIN users u ON u.id = m.user_id
         WHERE a.user_id = ? AND u.deleted_at IS NULL ORDER BY m.id DESC`
      )
      .bind(id)
      .all()
  ).results.map((m) => ({ id: m.id, topic: m.topic, first_name: String(m.name).trim().split(/\s+/)[0], semester_label: seasonLabel(m.semester) }));
  return c.json({ request: request ?? null, matches, mentoring });
});

mentorsRouter.post('/mentors/request', requireUser, async (c) => {
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));
  const topic = clean(body?.topic, 80);
  if (topic.length < 3) return c.json({ error: 'Say what you want help with, a few words.' }, 400);
  const id = c.get('user').id;
  if (await db.prepare(`SELECT 1 AS x FROM mentor_requests WHERE user_id = ? AND status = 'open'`).bind(id).first())
    return c.json({ error: 'You already have a request open. Cancel it to ask for something else.' }, 409);
  await db.prepare('INSERT INTO mentor_requests (user_id, topic) VALUES (?, ?)').bind(id, topic).run();
  return c.json({ ok: true }, 201);
});

mentorsRouter.delete('/mentors/request', requireUser, async (c) => {
  await c.env.DB.prepare(`UPDATE mentor_requests SET status = 'closed' WHERE user_id = ? AND status = 'open'`).bind(c.get('user').id).run();
  return c.json({ ok: true });
});

/* -------------------------------- officers -------------------------------- */

mentorsAdminRouter.get('/mentors', async (c) => {
  const db = c.env.DB;
  const requests = (
    await db
      .prepare(
        `SELECT r.id, r.user_id, r.topic, r.created_at, u.name AS member FROM mentor_requests r
         JOIN users u ON u.id = r.user_id WHERE r.status = 'open' AND u.deleted_at IS NULL ORDER BY r.created_at`
      )
      .all()
  ).results;
  const matches = (
    await db
      .prepare(
        `SELECT m.id, m.user_id, m.topic, m.semester, m.created_at, u.name AS member, a.name AS mentor, a.contact
         FROM mentor_matches m JOIN users u ON u.id = m.user_id JOIN alumni a ON a.id = m.alumni_id
         WHERE u.deleted_at IS NULL ORDER BY m.id DESC LIMIT 100`
      )
      .all()
  ).results.map((m) => ({ ...m, semester_label: seasonLabel(m.semester) }));
  const mentors = (await db.prepare('SELECT id, name, grad_year, topics FROM alumni WHERE active = 1 ORDER BY name').all()).results;
  return c.json({ requests, matches, mentors, semester: seasonOf(new Date()) });
});

mentorsAdminRouter.post('/mentors/matches', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));
  const userId = Number(body?.user_id);
  const alumniId = Number(body?.alumni_id);
  const topic = clean(body?.topic, 80);
  if (topic.length < 3) return c.json({ error: 'Give the match a topic.' }, 400);
  const user = Number.isInteger(userId) ? await db.prepare('SELECT id FROM users WHERE id = ? AND deleted_at IS NULL').bind(userId).first() : null;
  if (!user) return c.json({ error: 'No such member.' }, 404);
  const mentor = Number.isInteger(alumniId) ? await db.prepare('SELECT id FROM alumni WHERE id = ? AND active = 1').bind(alumniId).first() : null;
  if (!mentor) return c.json({ error: 'No such mentor.' }, 404);
  const semester = seasonOf(new Date());
  const res = await db.prepare('INSERT OR IGNORE INTO mentor_matches (user_id, alumni_id, topic, semester) VALUES (?, ?, ?, ?)').bind(userId, alumniId, topic, semester).run();
  if (!res.meta.changes) return c.json({ error: 'That pair is already matched this semester.' }, 409);
  await db.prepare(`UPDATE mentor_requests SET status = 'matched' WHERE user_id = ? AND status = 'open'`).bind(userId).run();
  return c.json({ id: res.meta.last_row_id }, 201);
});

mentorsAdminRouter.delete('/mentors/matches/:id', async (c) => {
  const res = await c.env.DB.prepare('DELETE FROM mentor_matches WHERE id = ?').bind(Number(c.req.param('id'))).run();
  if (!res.meta.changes) return c.json({ error: 'No such match.' }, 404);
  return c.json({ ok: true });
});
