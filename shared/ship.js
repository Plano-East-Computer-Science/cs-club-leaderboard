/**
 * What it takes for a project to count as shipped, and the generated cover used
 * when a project has no screenshot. Pure, so the page and the tests share it.
 */
const https = (s) => {
  try { return new URL(String(s ?? '').trim()).protocol === 'https:'; } catch { return false; }
};

export const WRITEUP_MIN = 40;

/** Four things a visitor needs: the code, something to try, a picture, and the story. */
export function shipChecklist(p = {}) {
  const items = [
    { key: 'repo', label: 'Repository link', done: https(p.repo_url) },
    { key: 'demo', label: 'Live demo link', done: https(p.demo_url) },
    { key: 'screenshot', label: 'Screenshot', done: https(p.screenshot_url) },
    { key: 'writeup', label: 'One-paragraph write-up', done: String(p.writeup ?? '').trim().length >= WRITEUP_MIN },
  ];
  const done = items.filter((i) => i.done).length;
  return { items, done, total: items.length, shipped: done === items.length, missing: items.filter((i) => !i.done) };
}

/** A stable angle and glyph from the title, so the same project always gets the same cover. */
export function coverSeed(title = '') {
  const t = String(title).trim();
  let h = 0;
  for (const ch of t) h = (h * 31 + ch.codePointAt(0)) % 360;
  const words = t.split(/\s+/).filter(Boolean);
  const glyph = (words.length > 1 ? words[0][0] + words[1][0] : t.slice(0, 2)).toUpperCase() || '?';
  return { angle: h, glyph };
}
