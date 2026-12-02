/**
 * Pieces every Play game uses: Java code with light highlighting, hearts,
 * the result panel with its copyable share text, and a key handler.
 */
import { createContext, Fragment, useContext, useEffect, useRef, useState } from 'react';
import { Copy, DownloadSimple, Heart } from '@phosphor-icons/react';
import { Button, Dialog, useToast, cx } from '../../ui/index.js';

/* ----------------------------------- code ----------------------------------- */

const KW = 'int|double|char|boolean|long|short|byte|float|void|static|public|private|protected|class|extends|new|return|if|else|for|while|do|break|continue|true|false|null|this|super|final|import';
const TOKEN = new RegExp(`(//.*$)|("(?:\\\\.|[^"\\\\])*")|('(?:\\\\.|[^'\\\\])')|\\b(${KW})\\b|\\b(\\d+(?:\\.\\d+)?)\\b|\\b([A-Z]\\w*)\\b`, 'g');
const KIND = ['', 'c', 's', 's', 'k', 'n', 't'];

/** One line of Java as spans. */
export function Hl({ line }) {
  const out = [];
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    if (m.index > last) out.push(line.slice(last, m.index));
    const kind = KIND[m.slice(1).findIndex((g) => g !== undefined) + 1];
    out.push(<span key={m.index} className={`pl-hl-${kind}`}>{m[0]}</span>);
    last = m.index + m[0].length;
  }
  out.push(line.slice(last));
  return <>{out.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</>;
}

/** A read-only block of code. */
export function Code({ code, className }) {
  return (
    <pre className={cx('pl-code', className)}>
      <code>
        {code.split('\n').map((l, i) => (
          <span key={i} className="pl-code__l">
            <Hl line={l} />
            {'\n'}
          </span>
        ))}
      </code>
    </pre>
  );
}

/* ---------------------------------- hearts ---------------------------------- */

export function Hearts({ left, of = 3 }) {
  return (
    <span className="pl-hearts" role="img" aria-label={`${left} of ${of} lives left`}>
      {Array.from({ length: of }, (_, i) => (
        <Heart key={i} size={20} weight={i < left ? 'fill' : 'regular'} className={i < left ? 'pl-heart' : 'pl-heart pl-heart--gone'} aria-hidden="true" />
      ))}
    </span>
  );
}

/* --------------------------------- results --------------------------------- */

const CELL = { '🟩': 'hit', '🟨': 'near', '⬛': 'miss', '🟥': 'bad', '🟦': 'blue', '🟪': 'purple' };

/** The share grid drawn as coloured squares (emoji stay in the copied text only). */
export function Grid({ text, label = 'Your result' }) {
  if (!text) return null;
  return (
    <div className="pl-grid" role="img" aria-label={label}>
      {text.split('\n').map((row, r) => (
        <div key={r} className="pl-grid__r">
          {Array.from(row).filter((c) => CELL[c]).map((c, i) => (
            <span key={i} className={`pl-grid__c pl-c-${CELL[c]}`} />
          ))}
        </div>
      ))}
    </div>
  );
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const t = document.createElement('textarea');
    t.value = text;
    document.body.append(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}

export const shareLink = () => `${location.host}/play`;

/** { name, date, daily } for the game on screen, so the result panel can title its share card. */
export const PlayCtx = createContext(null);

/* -------------------------------- share image -------------------------------- */

const css = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

/** The colour a grid square class paints, read from the live stylesheet so the card matches the site. */
function squareColor(kind) {
  const el = document.createElement('span');
  el.className = `pl-grid__c pl-c-${kind}`;
  el.style.cssText = 'position:absolute;visibility:hidden';
  document.body.append(el);
  const c = getComputedStyle(el).backgroundColor;
  el.remove();
  return c;
}

/**
 * The share card as a canvas: game, date, the coloured result grid and the site name. Nothing
 * that reveals an answer (no word, no headline), only the squares.
 */
export function drawCard({ name, date, grid, daily }) {
  const W = 1080;
  const H = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const font = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  g.fillStyle = css('--s1', '#16181d');
  g.fillRect(0, 0, W, H);
  g.fillStyle = css('--tc-deep', '#1f6f5b');
  g.fillRect(0, 0, W, 16);
  g.textAlign = 'center';
  g.fillStyle = css('--t1', '#f3f4f6');
  g.font = `800 120px ${font}`;
  g.fillText(name, W / 2, 190);
  g.fillStyle = css('--t3', '#9aa0aa');
  g.font = `500 44px ${font}`;
  g.fillText(daily ? date : 'Practice round', W / 2, 262);

  const rows = grid.split('\n').map((r) => Array.from(r).filter((c) => CELL[c]));
  const cols = Math.max(...rows.map((r) => r.length));
  const cell = Math.min(140, 800 / cols, 560 / rows.length);
  const gap = cell * 0.14;
  const gw = cols * cell + (cols - 1) * gap;
  const gh = rows.length * cell + (rows.length - 1) * gap;
  const x0 = (W - gw) / 2;
  const y0 = 330 + (560 - gh) / 2;
  const color = {};
  rows.forEach((row, r) =>
    row.forEach((c, i) => {
      g.fillStyle = color[c] ??= squareColor(CELL[c]);
      g.beginPath();
      g.roundRect(x0 + i * (cell + gap), y0 + r * (cell + gap), cell, cell, cell * 0.16);
      g.fill();
    })
  );

  g.fillStyle = css('--t1', '#f3f4f6');
  g.font = `700 46px ${font}`;
  g.fillText('Plano East CS Club', W / 2, 960);
  g.fillStyle = css('--t3', '#9aa0aa');
  g.font = `500 38px ${font}`;
  g.fillText(shareLink(), W / 2, 1018);
  return canvas;
}

/** Preview dialog for the share card with a Save button (the system share sheet where it takes files). */
function ShareImage({ open, onOpenChange, info }) {
  const [url, setUrl] = useState(null);
  const blob = useRef(null);
  useEffect(() => {
    if (!open) return;
    let off = false;
    drawCard(info).toBlob((b) => {
      if (off || !b) return;
      blob.current = b;
      setUrl(URL.createObjectURL(b));
    }, 'image/png');
    return () => {
      off = true;
      setUrl((u) => (u && URL.revokeObjectURL(u), null));
    };
  }, [open, info.name, info.date, info.grid, info.daily]);
  const file = `${info.name.toLowerCase().replace(/\W+/g, '-')}-${info.daily ? info.date : 'practice'}.png`;
  const save = async () => {
    const f = new File([blob.current], file, { type: 'image/png' });
    if (navigator.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f] });
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return;
      }
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = file;
    a.click();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Share image" className="pl-card-dlg">
      {url ? <img className="pl-card-img" src={url} alt={`Share card for ${info.name}: the colored squares of your result, no answers shown.`} /> : <p>Drawing the card.</p>}
      <Button variant="primary" icon={DownloadSimple} onClick={save} disabled={!url}>Save image</Button>
    </Dialog>
  );
}

/**
 * The end of a round: a big headline, the grid, Copy result, then whatever
 * the game wants to explain. `footer` comes from the game page (next game,
 * practice round).
 */
export function Result({ headline, sub, grid, share, footer, children }) {
  const toast = useToast();
  const ctx = useContext(PlayCtx);
  const [card, setCard] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, []);
  const copy = async () => toast((await copyText(share)) ? 'Result copied. Paste it anywhere.' : 'Copy did not work in this browser.', { tone: 'ok' });
  return (
    <section className="pl-result" aria-labelledby="pl-result-h">
      <h2 id="pl-result-h" className="pl-result__h" tabIndex={-1} ref={ref}>{headline}</h2>
      {sub && <p className="pl-result__s">{sub}</p>}
      <Grid text={grid} />
      <div className="pl-result__a">
        {share && <Button variant="primary" icon={Copy} onClick={copy}>Copy result</Button>}
        {ctx && grid && <Button variant="secondary" icon={DownloadSimple} onClick={() => setCard(true)}>Share image</Button>}
        {footer}
      </div>
      {children}
      {ctx && grid && <ShareImage open={card} onOpenChange={setCard} info={{ ...ctx, grid }} />}
    </section>
  );
}

/* ----------------------------------- keys ----------------------------------- */

/** Window key handler that stays out of the way of dialogs, fields and shortcuts. */
export function useKeys(handler, active = true) {
  const h = useRef(handler);
  h.current = handler;
  useEffect(() => {
    if (!active) return;
    const f = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (document.querySelector('.ui-dialog, .ui-overlay')) return;
      const t = e.target;
      if (t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable)) return;
      if (e.key === 'Enter' && t?.closest?.('button, a')) return; // the focused control handles Enter itself
      h.current(e);
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [active]);
}

export const fmtTime = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
