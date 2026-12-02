/**
 * The program library: a curated list (shared/next/future/programs.js) of
 * CS and engineering programs with their usual months, under its own filters,
 * each one a tap from the tracker. Live dated opportunities are the board
 * in src/pages/Opportunities.jsx; this is the evergreen list beside it.
 */
import { useState } from 'react';
import { ArrowSquareOut, Check, Plus, MagnifyingGlass } from '@phosphor-icons/react';
import { Button, EmptyState, useToast } from '../../ui/index.js';
import { PROGRAMS, TYPE_LABEL, COST_LABEL, WHERE_LABEL, SELECT_LABEL, MONTHS, fitsGrade } from '../../../shared/next/future/programs.js';
import { monthsUntil } from '../../../shared/next/future/tracker.js';
import { useGrade, useTracker, fromProgram } from './store.js';
import './future.css';

const KINDS = [
  ['competition', 'Competitions'],
  ['summer', 'Summer programs'],
  ['research', 'Research'],
  ['internship', 'Internships'],
  ['scholarship', 'Scholarships'],
  ['hackathon', 'Hackathons'],
];
const progKind = (p) => (p.type === 'program' ? 'summer' : p.type);

export default function Library() {
  const { grade } = useGrade();
  const [q, setQ] = useState('');
  const [g, setG] = useState(grade ? String(grade) : '');
  const [kind, setKind] = useState('');
  const [free, setFree] = useState(false);
  const [soon, setSoon] = useState(false);
  const [where, setWhere] = useState('');
  const tracker = useTracker();
  const toast = useToast();
  const month0 = new Date().getMonth();

  const needle = q.trim().toLowerCase();
  const tracked = new Set(tracker.items.map((i) => i.ref));
  const curated = PROGRAMS.filter(
    (p) =>
      (!kind || progKind(p) === kind) &&
      fitsGrade(p, g) &&
      (!free || p.cost === 'free' || p.cost === 'stipend') &&
      (!soon || (p.month && monthsUntil(month0, p.month) <= 1)) &&
      (!where || p.where === where) &&
      (!needle || `${p.name} ${p.org} ${p.why} ${p.eligibility}`.toLowerCase().includes(needle))
  ).sort((a, b) => (a.month ? monthsUntil(month0, a.month) : 99) - (b.month ? monthsUntil(month0, b.month) : 99) || a.name.localeCompare(b.name));

  const filtered = Boolean(q || g || kind || free || soon || where);
  const reset = () => {
    setQ('');
    setG('');
    setKind('');
    setFree(false);
    setSoon(false);
    setWhere('');
  };

  const track = (p) => {
    tracker.upsert(fromProgram(p));
    toast(`${p.name} is in your tracker.`);
  };

  return (
    <div className="fu">
      <div className="fu-filters" role="search" aria-label="Filter opportunities">
        <label className="fu-search">
          <MagnifyingGlass size={18} aria-hidden="true" />
          <span className="sr-only">Search</span>
          <input className="ui-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search programs: research, summer, free" />
        </label>
        <label className="fu-select">
          <span className="sr-only">Grade</span>
          <select className="ui-input" value={g} onChange={(e) => setG(e.target.value)}>
            <option value="">Any grade</option>
            {[9, 10, 11, 12].map((n) => (
              <option key={n} value={n}>Open to {n}th grade</option>
            ))}
          </select>
        </label>
        <div className="fu-chips" role="group" aria-label="Type">
          {KINDS.map(([k, label]) => (
            <button key={k} type="button" className="fu-chip" aria-pressed={kind === k} onClick={() => setKind(kind === k ? '' : k)}>
              {label}
            </button>
          ))}
        </div>
        <div className="fu-chips" role="group" aria-label="More filters">
          <button type="button" className="fu-chip" aria-pressed={free} onClick={() => setFree(!free)}>Free</button>
          <button type="button" className="fu-chip" aria-pressed={soon} onClick={() => setSoon(!soon)}>Due soon</button>
          <button type="button" className="fu-chip" aria-pressed={where === 'dfw'} onClick={() => setWhere(where === 'dfw' ? '' : 'dfw')}>In DFW</button>
          <button type="button" className="fu-chip" aria-pressed={where === 'online'} onClick={() => setWhere(where === 'online' ? '' : 'online')}>Online</button>
          {filtered && <Button variant="ghost" onClick={reset}>Clear filters</Button>}
        </div>
      </div>

      <section className="fu-sec" aria-labelledby="fu-lib">
        <div className="fu-sec__h">
          <h2 id="fu-lib" className="ui-title">The list that matters</h2>
          <span className="fu-count">{curated.length}</span>
        </div>
        <p className="fu-lede">
          Hand-picked for CS and engineering students and checked in November 2026. Dates move, so always confirm on the official site.
        </p>
        {curated.length ? (
          <ul className="fu-list">
            {curated.map((p) => {
              const inTracker = tracked.has(`prog:${p.id}`);
              const m = p.month ? monthsUntil(month0, p.month) : null;
              return (
                <li key={p.id} className="fu-row fu-row--lib">
                  <div className="fu-row__main">
                    <h3 className="fu-row__t">{p.name}</h3>
                    <p className="fu-row__org">{p.org}</p>
                    <p className="fu-why">{p.why}</p>
                    <p className="fu-meta">
                      <span>{TYPE_LABEL[p.type]}</span>
                      <span>{WHERE_LABEL[p.where]}</span>
                      {p.cost && <span>{COST_LABEL[p.cost]}</span>}
                      <span>{SELECT_LABEL[p.selectivity]}</span>
                    </p>
                    <p className="fu-elig">{p.eligibility}{p.costNote ? ` ${p.costNote}` : ''}</p>
                  </div>
                  <div className="fu-row__side">
                    <span className={`fu-due ${m === 0 ? 'fu-due--soon' : ''}`}>
                      {p.month ? (
                        <>
                          <b>{m === 0 ? 'This month' : m === 1 ? 'Next month' : `In ${m} months`}</b>
                          <span>Usually {MONTHS[p.month - 1]}</span>
                        </>
                      ) : (
                        <b>{p.monthNote ? 'Varies' : 'Check site'}</b>
                      )}
                    </span>
                    <div className="fu-acts">
                      {inTracker ? (
                        <Button variant="ghost" to="/future/tracker" icon={Check}>In tracker</Button>
                      ) : (
                        <Button icon={Plus} onClick={() => track(p)} aria-label={`Add ${p.name} to tracker`}>Track</Button>
                      )}
                      <Button variant="ghost" href={p.url} iconRight={ArrowSquareOut} aria-label={`${p.name} official site (opens in a new tab)`}>Site</Button>
                    </div>
                  </div>
                  {p.monthNote && <p className="fu-note">{p.monthNote}</p>}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState action={<Button onClick={reset}>Clear filters</Button>}>No program in the library matches these filters.</EmptyState>
        )}
      </section>

    </div>
  );
}
