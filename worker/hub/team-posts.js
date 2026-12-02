/**
 * Teammate board (D4). A short "looking for a teammate" post attached to a
 * ship cycle or an opportunity. Readers see a first name that links to the
 * author's portfolio; there is no private messaging, the post says how to
 * reach the author (Discord handle, "find me at the meeting").
 */
import { Hono } from 'hono';

import { currentUser, requireUser } from './users.js';
import { officerOf, logOfficer } from './team.js';

export const teamPostsRouter = new Hono();

export const TARGETS = ['cycle', 'opp'];
const MAX_OPEN = 3;
export const MAX_INS = 8; // replies per post; a post is one line, not a thread
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export function cleanPost(input) {
  const text = clip(input?.text, 200);
  if (text.length < 8) return { error: 'Say what you are building and who you need (8 characters or more).' };
  const type = String(input?.target_type ?? '');
  const id = Number(input?.target_id);
  if (!TARGETS.includes(type) || !Number.isInteger(id) || id < 1) return { error: 'Pick a cycle or an opportunity.' };
  return { value: { text, skills: clip(input?.skills, 60), type, id } };
}

teamPostsRouter.get('/team-posts', async (c) => {
  const type = c.req.query('type');
  const id = Number(c.req.query('id'));
  if (!TARGETS.includes(type) || !Number.isInteger(id)) return c.json({ error: 'Pick a cycle or an opportunity.' }, 400);
  const user = await currentUser(c);
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT t.id, t.text, t.skills, t.created_at, t.user_id, u.name FROM team_posts t JOIN users u ON u.id = t.user_id
         WHERE t.target_type = ? AND t.target_id = ? AND t.status = 'open' ORDER BY t.id DESC LIMIT 30`
      )
      .bind(type, id)
      .all()
  ).results;
  // "I'm in" replies: first names only, shown to everyone.
  const ins = rows.length
    ? (
        await c.env.DB
          .prepare(
            `SELECT i.post_id, i.user_id, u.name FROM team_post_ins i JOIN users u ON u.id = i.user_id
             WHERE u.deleted_at IS NULL AND i.post_id IN (${rows.map(() => '?').join(',')}) ORDER BY i.created_at, i.user_id`
          )
          .bind(...rows.map((r) => r.id))
          .all()
      ).results
    : [];
  return c.json({
    signedIn: Boolean(user),
    officer: Boolean(await officerOf(c)),
    posts: rows.map(({ name, user_id, ...r }) => {
      const mine = ins.filter((i) => i.post_id === r.id);
      return {
        ...r,
        author_id: user_id,
        author: String(name).split(' ')[0],
        mine: user?.id === user_id,
        ins: mine.map((i) => ({ id: i.user_id, name: String(i.name).split(' ')[0] })),
        joined: mine.some((i) => i.user_id === user?.id),
      };
    }),
  });
});

/** How many open posts each opportunity has, for the small link on its card. */
teamPostsRouter.get('/team-posts/counts', async (c) => {
  const rows = (
    await c.env.DB
      .prepare(`SELECT target_id, COUNT(*) AS n FROM team_posts WHERE target_type = 'opp' AND status = 'open' GROUP BY target_id`)
      .all()
  ).results;
  return c.json({ counts: Object.fromEntries(rows.map((r) => [r.target_id, r.n])) });
});

teamPostsRouter.post('/team-posts', requireUser, async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const p = cleanPost(await c.req.json().catch(() => ({})));
  if (p.error) return c.json({ error: p.error }, 400);
  const { text, skills, type, id } = p.value;
  const target =
    type === 'cycle'
      ? await db.prepare(`SELECT 1 AS x FROM cycles WHERE id = ? AND status IN ('open', 'demo')`).bind(id).first()
      : await db.prepare('SELECT 1 AS x FROM opportunities WHERE id = ?').bind(id).first();
  if (!target) return c.json({ error: type === 'cycle' ? 'That cycle is not running.' : 'No such opportunity.' }, 404);
  const open = await db.prepare(`SELECT COUNT(*) AS n FROM team_posts WHERE user_id = ? AND status = 'open'`).bind(user.id).first();
  if (open.n >= MAX_OPEN) return c.json({ error: `You have ${MAX_OPEN} posts open. Close one first.` }, 429);
  const res = await db
    .prepare('INSERT INTO team_posts (user_id, target_type, target_id, text, skills) VALUES (?, ?, ?, ?, ?)')
    .bind(user.id, type, id, text, skills)
    .run();
  return c.json({ id: res.meta.last_row_id });
});

/** Close (found someone) or delete: both just take the post down, and only its author can. */
teamPostsRouter.post('/team-posts/:id/close', requireUser, async (c) => {
  const res = await c.env.DB
    .prepare(`UPDATE team_posts SET status = 'closed' WHERE id = ? AND user_id = ?`)
    .bind(Number(c.req.param('id')), c.get('user').id)
    .run();
  if (!res.meta.changes) return c.json({ error: 'No such post of yours.' }, 404);
  return c.json({ ok: true });
});

/** "I'm in": anyone but the author, once per post, while the post is open and has room. */
teamPostsRouter.post('/team-posts/:id/in', requireUser, async (c) => {
  const db = c.env.DB;
  const id = Number(c.req.param('id'));
  const user = c.get('user');
  const post = await db.prepare(`SELECT user_id FROM team_posts WHERE id = ? AND status = 'open'`).bind(id).first();
  if (!post) return c.json({ error: 'That post is not open any more.' }, 404);
  if (post.user_id === user.id) return c.json({ error: 'That is your own post.' }, 400);
  const n = await db.prepare('SELECT COUNT(*) AS n FROM team_post_ins WHERE post_id = ?').bind(id).first();
  if (n.n >= MAX_INS) return c.json({ error: 'This post already has plenty of people in.' }, 429);
  await db.prepare('INSERT OR IGNORE INTO team_post_ins (post_id, user_id) VALUES (?, ?)').bind(id, user.id).run();
  return c.json({ ok: true });
});

teamPostsRouter.delete('/team-posts/:id/in', requireUser, async (c) => {
  await c.env.DB.prepare('DELETE FROM team_post_ins WHERE post_id = ? AND user_id = ?').bind(Number(c.req.param('id')), c.get('user').id).run();
  return c.json({ ok: true });
});

/** Officers take a post down (status 'hidden'); it stays in the table for the record. */
teamPostsRouter.post('/team-posts/:id/hide', async (c) => {
  const officer = await officerOf(c);
  if (!officer) return c.json({ error: 'Sign in as an officer first.' }, 401);
  const id = Number(c.req.param('id'));
  const res = await c.env.DB.prepare(`UPDATE team_posts SET status = 'hidden' WHERE id = ? AND status = 'open'`).bind(id).run();
  if (!res.meta.changes) return c.json({ error: 'No such open post.' }, 404);
  await logOfficer(c.env.DB, officer, 'hide-team-post', `post ${id}`);
  return c.json({ ok: true });
});
