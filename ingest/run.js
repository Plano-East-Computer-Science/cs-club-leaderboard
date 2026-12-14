/**
 * The weekly opportunity scrape.
 *
 * Runs in GitHub Actions, not in the Worker. A free Worker gets 10ms of CPU per
 * request, and parsing a few hundred kilobytes of HTML with cheerio blows
 * through that immediately. Actions has no such limit, so the heavy work
 * happens here and only finished rows are sent to the site.
 *
 * Flow:  fetch sources -> apply the 15-mile rule -> POST to /api/ingest
 *
 * Everything arrives at the site as status='pending'. Nothing reaches the
 * public board until an admin approves it.
 *
 * Required environment:
 *   SITE_URL      https://your-domain.org
 *   INGEST_TOKEN  the same value set with `wrangler secret put INGEST_TOKEN`
 * Optional:
 *   FIRECRAWL_API_KEY   switches on the Firecrawl tier
 */
import { SOURCES } from './sources.js';
import { runFirecrawl, firecrawlEnabled } from './firecrawl.js';
import { withinRadius, geocode } from '../worker/geo.js';

const SITE_URL = (process.env.SITE_URL ?? '').replace(/\/+$/, '');
const INGEST_TOKEN = process.env.INGEST_TOKEN ?? '';

if (!SITE_URL || !INGEST_TOKEN) {
  console.error('SITE_URL and INGEST_TOKEN must both be set.');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Nominatim asks for no more than one request per second, so pause before each
 * real lookup only. Listings that bring their own coordinates (Hack Club) skip
 * this entirely, and a city seen twice in one run is looked up once.
 */
const geocoded = new Map();
async function politeGeocode(query) {
  if (!geocoded.has(query)) {
    await sleep(1100);
    geocoded.set(query, await geocode(query));
  }
  return geocoded.get(query);
}

/** The Firecrawl page list from the admin panel. Failures are reported, never swallowed. */
async function fetchConfig() {
  try {
    const res = await fetch(`${SITE_URL}/api/ingest/config`, {
      headers: { Authorization: `Bearer ${INGEST_TOKEN}` },
    });
    if (!res.ok) return { firecrawl_urls: [], error: `config returned HTTP ${res.status}` };
    return await res.json();
  } catch (err) {
    return { firecrawl_urls: [], error: `config fetch failed: ${err.message}` };
  }
}

/**
 * Firecrawl spends credits and its pages (program and award listings) change
 * slowly, so the timer runs it on the first Sunday of each month only. A
 * manual run from the Actions tab always includes it.
 */
const firecrawlDue =
  process.env.GITHUB_EVENT_NAME !== 'schedule' || new Date().getUTCDate() <= 7;

async function main() {
  const collected = [];
  const report = [];

  for (const source of SOURCES) {
    try {
      const items = await source.fetchAll();
      collected.push(...items.map((i) => ({ ...i, source: source.id })));
      report.push(`${source.label}: ${items.length} found`);
    } catch (err) {
      // One dead source must never abort the whole run.
      report.push(`${source.label}: FAILED -- ${err.message}`);
    }
  }

  if (!firecrawlEnabled()) {
    report.push('Firecrawl: off (no FIRECRAWL_API_KEY)');
  } else if (!firecrawlDue) {
    report.push('Firecrawl: skipped (runs on the first Sunday of the month, or on a manual run)');
  } else {
    const { firecrawl_urls = [], error } = await fetchConfig();
    if (error) report.push(`Firecrawl: FAILED -- ${error}`);
    else if (!firecrawl_urls.length) report.push('Firecrawl: no pages listed in the admin panel');
    else {
      const { items, errors } = await runFirecrawl(firecrawl_urls);
      collected.push(...items.map((i) => ({ ...i, source: 'firecrawl' })));
      report.push(`Firecrawl: ${items.length} found from ${firecrawl_urls.length} pages`);
      for (const e of errors) report.push(`Firecrawl error: ${e}`);
    }
  }

  // Overdue listings are useless to students, so drop them before they reach
  // the Pending queue. Rolling listings (no deadline) always pass.
  const today = new Date().toISOString().slice(0, 10);
  const current = collected.filter((i) => !i.deadline || i.deadline >= today);
  const expired = collected.length - current.length;

  // The 15-mile rule. Online and residential pass automatically; in-person
  // listings get geocoded and dropped if they are too far to drive to.
  const kept = [];
  let rejected = 0;
  for (const item of current) {
    const geo = await withinRadius(item, { geocodeImpl: politeGeocode });
    if (!geo.keep) {
      rejected++;
      continue;
    }
    kept.push({
      ...item,
      lat: geo.lat,
      lng: geo.lng,
      distance_mi: geo.distance_mi,
      needs_review: geo.needs_review,
    });
  }

  const res = await fetch(`${SITE_URL}/api/ingest`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${INGEST_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ items: kept }),
  });

  const result = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`Push failed (HTTP ${res.status}):`, result.error ?? '');
    process.exit(1);
  }

  console.log(report.join('\n'));
  console.log(
    `\nScraped ${collected.length}, dropped ${expired} expired and ${rejected} as too far, sent ${kept.length}.`
  );
  console.log(`Site added ${result.added} new, skipped ${result.skipped} already known.`);
  if (result.errors?.length) console.log('Errors:', result.errors.join('; '));
  console.log('\nNew items are waiting for approval in the admin panel under Pending.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
