/**
 * The whole server, as a Cloudflare Worker.
 *
 * Workers never sleep, so there is no cold start -- the leaderboard is
 * immediate whenever a student opens it, which was the whole point of moving
 * here. Static files (the built React app) and the JSON API are served by the
 * same Worker on the same domain, so there is no CORS to configure.
 */
import { Hono } from 'hono';
import { publicRouter } from './routes/public.js';
import { adminRouter } from './routes/admin.js';
import { ingestRouter } from './routes/ingest.js';
import { subscribeRouter } from './routes/subscribe.js';
import { runDigest } from './digest.js';
import { mountHub } from './hub/index.js';
import { runCodeforcesSync } from './hub/codeforces.js';
import { refreshRepoStats } from './hub/github.js';
import { refreshClubIssues } from './hub/club-repo.js';
import { purgeDeleted } from './hub/safety.js';
import { pruneHits } from './hub/ratelimit.js';
import { autoCloseRooms } from './hub/rooms.js';
import { withMeta, sitemapXml, robotsTxt } from '../shared/seo.js';

// Durable Object classes must be exported from the Worker's entry module.
export { Room } from './hub/index.js';

const app = new Hono();

mountHub(app);

app.route('/api/admin', adminRouter);
app.route('/api/subscribe', subscribeRouter);
app.route('/api/ingest', ingestRouter);
app.route('/api', publicRouter);

// Anything else under /api is a genuine 404, not the React app.
app.all('/api/*', (c) => c.json({ error: 'No such endpoint.' }, 404));

/**
 * Everything else is the single-page app.
 *
 * We handle the SPA fallback here rather than with Wrangler's
 * not_found_handling, because that setting would also swallow unmatched /api
 * paths and hand them an HTML page instead of a JSON error.
 */
app.get('/robots.txt', (c) => c.text(robotsTxt(new URL(c.req.url).origin, c.env.NOINDEX === '1')));
app.get('/sitemap.xml', (c) => c.body(sitemapXml(new URL(c.req.url).origin), 200, { 'Content-Type': 'application/xml; charset=utf-8' }));

app.get('*', async (c) => {
  let res = await c.env.ASSETS.fetch(c.req.raw);
  const url = new URL(c.req.url);
  if (res.status === 404) {
    const shell = new URL(url);
    shell.pathname = '/index.html';
    res = await c.env.ASSETS.fetch(new Request(shell, c.req.raw));
  }
  // The app shell gets this page's title and share card, because link previews and crawlers do not run the app.
  if (!(res.headers.get('Content-Type') || '').includes('text/html')) return res;
  const headers = new Headers(res.headers);
  headers.delete('Content-Length');
  headers.delete('ETag');
  return new Response(withMeta(await res.text(), url.origin, url.pathname), { status: res.status, headers });
});

app.onError((err, c) => {
  console.error('[worker]', err);
  return c.json({ error: 'Something broke on the server.' }, 500);
});

/**
 * Two entry points, one Worker: HTTP requests, and the weekly Cron Trigger.
 *
 * The cron send is wrapped so a mail failure can never leave a scheduled run
 * in a failed state -- the digest is not important enough to page anyone.
 */
export default {
  // NOINDEX is set only on the dev Worker (wrangler.dev.toml). Live never sets it.
  async fetch(req, env, ctx) {
    const res = await app.fetch(req, env, ctx);
    // 101 is a WebSocket upgrade (live rooms); rebuilding that Response would break it.
    if (env.NOINDEX !== '1' || res.status === 101) return res;
    const headers = new Headers(res.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  },
  async scheduled(event, env, ctx) {
    // Dispatch on the cron expression in wrangler.toml; anything else is the weekly digest.
    if (event.cron === '0 * * * *') {
      ctx.waitUntil(
        Promise.allSettled([runCodeforcesSync(env), refreshRepoStats(env), purgeDeleted(env.DB), pruneHits(env.DB), autoCloseRooms(env), refreshClubIssues(env)]).then((rs) =>
          rs.forEach((r, i) => console.log(['[codeforces]', '[github]', '[purge]', '[rate]', '[rooms]', '[club-issues]'][i], r.status === 'fulfilled' ? JSON.stringify(r.value) : r.reason))
        )
      );
      return;
    }
    ctx.waitUntil(
      runDigest(env)
        .then((r) => console.log('[digest]', JSON.stringify(r)))
        .catch((err) => console.error('[digest]', err))
    );
  },
};
