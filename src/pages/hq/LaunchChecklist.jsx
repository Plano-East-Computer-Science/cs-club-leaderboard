/**
 * HQ Home: the launch checklist. Every board of the site that is empty or
 * unset, worked out live (shared/launch-checklist.js), each with a button to
 * the HQ place that fixes it. Collapsible; shows "Ready" once nothing is open.
 */
import { useState } from 'react';
import { CheckCircle, CaretDown, WarningCircle } from '@phosphor-icons/react';
import { Button, Pill } from '../../ui/index.js';
import './launch.css';

const KEY = 'hq-launch-collapsed';
const read = () => {
  try {
    const v = localStorage.getItem(KEY);
    return v == null ? null : v === '1';
  } catch {
    return null;
  }
};

export default function LaunchChecklist({ launch }) {
  const [shut, setShut] = useState(read);
  if (!launch) return null;
  // Until the officer chooses, an all-done list starts folded: it has nothing to ask.
  const closed = shut ?? launch.ready;
  const toggle = () => {
    const next = !closed;
    setShut(next);
    try {
      localStorage.setItem(KEY, next ? '1' : '0');
    } catch {
      /* the choice just does not stick */
    }
  };
  return (
    <section className="hq-panel hq-launch" aria-label="Launch checklist">
      <div className="hq-panel__h">
        <h2>Launch checklist</h2>
        {launch.ready ? (
          <Pill tone="live" icon={CheckCircle}>Ready, {launch.total} of {launch.total}</Pill>
        ) : (
          <span className="hq-score">{launch.done} of {launch.total} done</span>
        )}
        <button type="button" className="hq-launch__tog" aria-expanded={!closed} aria-controls="hq-launch-list" onClick={toggle}>
          <CaretDown size={18} aria-hidden="true" className={closed ? '' : 'is-open'} />
          <span className="sr-only">{closed ? 'Show the checklist' : 'Hide the checklist'}</span>
        </button>
      </div>
      {!closed && (
        <ul id="hq-launch-list" className="hq-launch__list">
          {launch.items.map((i) => (
            <li key={i.id} className={`hq-launch__row ${i.ok ? 'hq-launch__row--ok' : ''}`}>
              {i.ok ? <CheckCircle size={20} weight="fill" aria-label="Done" /> : <WarningCircle size={20} weight="fill" aria-label="Needs work" />}
              <span className="hq-launch__l">{i.ok ? i.okLabel : i.label}</span>
              {!i.ok && <Button to={i.to}>{i.cta}</Button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
