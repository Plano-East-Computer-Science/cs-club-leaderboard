/**
 * Launch B1, presenter mode on the officer console (/host/:code). Meetings run
 * from the teacher's PC: one monitor is the projector, the other is private.
 *
 *   usePresent       one click opens the projector page full screen on the other
 *                    monitor (Window Management API), or a tab plus a short hint
 *   PresenterPanel   a live thumbnail of what the room sees, blackout and freeze,
 *                    and the keyboard legend
 *   usePresenterKeys Space/Right next block, B blackout, F freeze, R reveal, T +1 minute
 *   TicketConsole    the exit ticket on the close block: set the question, read answers
 *
 * Blackout and freeze are room state (worker/hub/room-do.js `screen`), so the
 * projector socket honours them whichever window it is in.
 */
import { useEffect, useRef, useState } from 'react';
import { projectorFeatures } from '../../../shared/live.js';

const HINT = 'Drag the projector tab to the projector screen and press F11. If the projector shows your console, press Win+P and pick Extend.';

/** Returns [present, hint]. present() must run from a click: browsers only open windows on a user action. */
export function usePresent(code) {
  const [hint, setHint] = useState('');
  const present = async () => {
    const url = `/host/${code}/screen`;
    // isExtended false means one screen (or the projector set to Duplicate): no permission prompt, just the hint.
    if ('getScreenDetails' in window && window.screen.isExtended !== false) {
      try {
        // `fullscreen` asks Chrome for a full-screen popup on that monitor; a browser that ignores it still places the window there.
        const features = projectorFeatures(await window.getScreenDetails());
        if (features) {
          const w = window.open(url, 'cs-projector', features);
          if (w) {
            w.focus();
            setHint('Opened on the other screen. If it is not full screen, click it and press F11.');
          } else {
            // The first time, answering the permission prompt uses up the click, so the browser blocks the window.
            setHint('Click Present on projector once more to open it on the projector. If nothing opens, allow pop-ups for this site.');
          }
          return;
        }
      } catch {
        /* permission refused: fall through to a plain tab */
      }
    }
    const w = window.open(url, 'cs-projector');
    setHint(w ? HINT : 'The browser blocked the projector tab. Allow pop-ups for this site, then click Present on projector again.');
  };
  return [present, hint];
}

/** Keys that run the meeting without the mouse. Ignored while typing in a field. */
export function usePresenterKeys(state, send) {
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      const st = latest.current;
      if (!st || st.ended) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      let m = null;
      if (k === ' ' || k === 'ArrowRight') {
        // Space on a button reached by keyboard presses that button. A button that only has focus
        // because it was clicked (no focus ring) does not swallow it, so Space after a click still advances.
        if (k === ' ' && el?.closest('button, a, summary, [role="button"]')?.matches(':focus-visible')) return;
        m = { t: 'block_next' };
      } else if (k === 'b') m = { t: 'screen', blackout: !st.screen?.blackout };
      else if (k === 'f') m = { t: 'screen', freeze: !st.screen?.frozen };
      else if (k === 'r') m = st.q && !st.q.revealed ? { t: 'reveal' } : st.check && st.check.phase !== 'reveal' ? { t: 'check_reveal' } : st.play && st.play.phase !== 'revealed' ? { t: 'play_reveal' } : null;
      else if (k === 't') m = { t: 'block_time', minutes: 1 };
      if (!m) return;
      e.preventDefault();
      send(m);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [send]);
}

const KEYS = [
  [['Space', '→'], 'Next block'],
  [['B'], 'Blackout'],
  [['F'], 'Freeze'],
  [['R'], 'Reveal answer'],
  [['T'], 'Add a minute'],
];

/** The projector page itself, scaled down. It is the real page, so it shows exactly what the room sees. */
function Thumb({ code }) {
  const box = useRef(null);
  const [scale, setScale] = useState(0.2);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / 1920));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="pr-thumb">
      <iframe src={`/host/${code}/screen?static=1`} title="Projector preview" tabIndex={-1} style={{ transform: `scale(${scale})` }} />
    </div>
  );
}

export function PresenterPanel({ code, state, send }) {
  const sc = state.screen ?? {};
  const status = sc.blackout ? 'Blacked out' : sc.frozen ? 'Frozen' : 'Live';
  return (
    <section className="card pr-panel" aria-label="Projector">
      <div className="pr-row">
        <h2 className="pr-h">What the room sees</h2>
        <span className={`pr-state ${sc.blackout || sc.frozen ? 'is-held' : ''}`} role="status">{status}</span>
      </div>
      <Thumb code={code} />
      <div className="pr-row pr-row--start">
        <button type="button" className="btn btn-ghost" aria-pressed={Boolean(sc.blackout)} onClick={() => send({ t: 'screen', blackout: !sc.blackout })}>
          {sc.blackout ? 'Show screen' : 'Blackout'}
        </button>
        <button type="button" className="btn btn-ghost" aria-pressed={Boolean(sc.frozen)} onClick={() => send({ t: 'screen', freeze: !sc.frozen })}>
          {sc.frozen ? 'Unfreeze' : 'Freeze'}
        </button>
      </div>
      <ul className="pr-keys" aria-label="Keyboard shortcuts">
        {KEYS.map(([keys, what]) => (
          <li key={what}>
            <span>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</span>
            {what}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The close block's exit ticket: one question, answers with names. Officers only; the projector gets a count. */
export function TicketConsole({ ticket, send }) {
  const [q, setQ] = useState(ticket?.q ?? '');
  useEffect(() => setQ(ticket?.q ?? ''), [ticket?.q]);
  if (!ticket) return null;
  const answers = ticket.answers ?? [];
  return (
    <section className="card pr-ticket" aria-label="Exit ticket">
      <form
        className="pr-row"
        onSubmit={(e) => {
          e.preventDefault();
          send({ t: 'ticket_set', text: q.trim() });
        }}
      >
        <label className="pr-h" htmlFor="ticket-q">Exit ticket</label>
        <input id="ticket-q" className="field" maxLength={120} value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-ghost" disabled={q.trim().length < 3 || q.trim() === ticket.q}>Set question</button>
      </form>
      <p className="text-sm">{answers.length} answered. Answers are saved with this meeting in HQ. The projector shows only the count.</p>
      {answers.length > 0 && (
        <ul className="pr-answers">
          {answers.map((a, i) => (
            <li key={i}>
              <b>{a.name}</b> {a.text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
