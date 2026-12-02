/** Club open-source board helpers: repo setting validation and issue filtering. Pure, for tests. */

export const CLUB_REPO_KEY = 'club_repo';
export const ISSUES_FRESH_MS = 50 * 60_000; // the cron runs hourly; a little under keeps it from skipping a run
export const MAX_ISSUES = 20;

/** "owner/repo" or a github.com URL -> "owner/repo", or null when it is not a valid public repo name. */
export function parseClubRepo(input) {
  let s = String(input ?? '').trim();
  if (!s) return null;
  s = s.replace(/^https:\/\/(www\.)?github\.com\//i, '').replace(/\/+$/, '').replace(/\.git$/i, '');
  const m = /^([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})$/.exec(s);
  if (!m || /^\.+$/.test(m[2])) return null;
  return `${m[1]}/${m[2]}`;
}

/** GitHub's issues endpoint also lists pull requests; keep real open issues and the few fields the page shows. */
export function cleanIssues(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((i) => i && !i.pull_request && i.state !== 'closed' && typeof i.title === 'string' && /^https:\/\/github\.com\//.test(i.html_url ?? ''))
    .slice(0, MAX_ISSUES)
    .map((i) => ({
      number: i.number,
      title: i.title.slice(0, 200),
      url: i.html_url,
      labels: (i.labels ?? []).map((l) => (typeof l === 'string' ? l : l?.name)).filter(Boolean).slice(0, 6),
    }));
}

export const isFreshIssues = (checkedAt, now = Date.now()) => now - (checkedAt ?? 0) < ISSUES_FRESH_MS;
