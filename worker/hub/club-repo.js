/**
 * The club's own open-source project: an officer sets one GitHub repo in HQ
 * Settings and Build lists its open "good first issue" issues. The Worker
 * fetches them (on save and in the hourly cron) and caches them in
 * `club_issues`; browsers only ever read the cache. Same token and headers as
 * hub/github.js.
 */
import { Hono } from 'hono';

import { getSetting, setSetting } from '../db.js';
import { CLUB_REPO_KEY, parseClubRepo, cleanIssues, isFreshIssues } from '../../shared/club-repo.js';

export const clubRepoRouter = new Hono();
export const clubRepoAdminRouter = new Hono();

export async function fetchClubIssues(repo, env, fetchFn = fetch) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'PEHS-CS-Club-Sync/1.0', 'X-GitHub-Api-Version': '2022-11-28' };
  if (env.GITHUB_TOKEN) headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  let res;
  try {
    res = await fetchFn(`https://api.github.com/repos/${repo}/issues?state=open&labels=${encodeURIComponent('good first issue')}&per_page=30`, { headers, signal: AbortSignal.timeout(10_000) });
  } catch {
    return { error: 'GitHub did not answer.' };
  }
  if (res.status === 404) return { error: 'Repository not found or private.' };
  if (!res.ok) return { error: res.status === 403 || res.status === 429 ? 'GitHub rate limit reached.' : `GitHub answered ${res.status}.` };
  const j = await res.json().catch(() => null);
  return Array.isArray(j) ? { issues: cleanIssues(j) } : { error: 'Unexpected answer from GitHub.' };
}

/** Refresh the cache for the set repo unless it is fresh. A failed lookup keeps the old issues and records why. */
export async function refreshClubIssues(env, { fetchFn = fetch, now = Date.now(), force = false } = {}) {
  const repo = parseClubRepo(await getSetting(env.DB, CLUB_REPO_KEY));
  if (!repo) return { refreshed: 0 };
  const row = await env.DB.prepare('SELECT checked_at FROM club_issues WHERE repo = ?').bind(repo).first();
  if (!force && row && isFreshIssues(row.checked_at, now)) return { refreshed: 0 };
  const r = await fetchClubIssues(repo, env, fetchFn);
  await (r.error
    ? env.DB.prepare(`INSERT INTO club_issues (repo, issues, error, checked_at) VALUES (?, '[]', ?, ?) ON CONFLICT(repo) DO UPDATE SET error = excluded.error, checked_at = excluded.checked_at`).bind(repo, r.error, now)
    : env.DB.prepare(`INSERT INTO club_issues (repo, issues, error, checked_at) VALUES (?, ?, '', ?) ON CONFLICT(repo) DO UPDATE SET issues = excluded.issues, error = '', checked_at = excluded.checked_at`).bind(repo, JSON.stringify(r.issues), now)
  ).run();
  return { refreshed: 1, error: r.error ?? null };
}

/** Cached issues for the repo that is set now; nothing when unset, or when the lookup has never worked. */
export async function clubProject(db) {
  const repo = parseClubRepo(await getSetting(db, CLUB_REPO_KEY));
  if (!repo) return { repo: '', issues: [] };
  const row = await db.prepare('SELECT issues FROM club_issues WHERE repo = ? AND error = ?').bind(repo, '').first();
  return { repo, issues: row ? JSON.parse(row.issues) : [] };
}

clubRepoRouter.get('/club-project', async (c) => c.json(await clubProject(c.env.DB)));

clubRepoAdminRouter.get('/club-repo', async (c) => {
  const repo = parseClubRepo(await getSetting(c.env.DB, CLUB_REPO_KEY));
  const row = repo ? await c.env.DB.prepare('SELECT issues, error FROM club_issues WHERE repo = ?').bind(repo).first() : null;
  return c.json({ repo: repo ?? '', count: row ? JSON.parse(row.issues).length : null, error: row?.error ?? '' });
});

clubRepoAdminRouter.put('/club-repo', async (c) => {
  const b = await c.req.json().catch(() => null);
  const raw = String(b?.repo ?? '').trim();
  const repo = parseClubRepo(raw);
  if (raw && !repo) return c.json({ error: 'Use the form owner/repo, for example Plano-East-Computer-Science/club-site.' }, 400);
  await setSetting(c.env.DB, CLUB_REPO_KEY, repo ?? '');
  const r = repo ? await refreshClubIssues(c.env, { force: true }) : {};
  return c.json({ repo: repo ?? '', error: r.error ?? '' });
});
