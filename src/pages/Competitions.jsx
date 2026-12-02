/**
 * Competitions, the Compete door's fixture list. Each contest is a fixture card:
 * its date (or "Date not set yet"), a result medal once it is past, and the
 * roster and prep link.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Medal, Trophy } from '@phosphor-icons/react';
import { useData } from '../lib/data.jsx';
import { daysUntil } from '../lib/format.js';
import { useApi } from '../lib/ui.js';
import { EmptyState, ErrorState, PageHeader, Pill, SkeletonList } from '../ui/index.js';
import './compete.css';

/** Medal colour from the free-text result ("1st place", "Silver", "Top 10"). */
export function medalOf(result = '') {
  const r = String(result).toLowerCase();
  if (/\b(1st|first|gold|champion|winner)\b/.test(r)) return 'gold';
  if (/\b(2nd|second|silver)\b/.test(r)) return 'silver';
  if (/\b(3rd|third|bronze)\b/.test(r)) return 'bronze';
  return 'other';
}

export function Result({ result }) {
  const m = medalOf(result);
  const Icon = m === 'other' ? Trophy : Medal;
  return <span className={`cp-medal cp-medal--${m}`}><Icon size={20} weight="fill" aria-hidden="true" />{result}</span>;
}

const parts = (iso) => {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? null : { m: d.toLocaleDateString('en-US', { month: 'short' }), d: d.getDate(), y: d.getFullYear() };
};

function Fixture({ c }) {
  const past = c.status === 'past';
  const dt = c.event_date ? parts(c.event_date) : null;
  const days = c.event_date && !past ? daysUntil(c.event_date) : null;
  return (
    <li className={`cp-fx${past ? ' cp-fx--done' : ''}`}>
      <div className="cp-fx-date">
        {dt ? <><span>{dt.m}</span><b>{dt.d}</b><small>{dt.y}</small></> : <small>Date not set yet</small>}
      </div>
      <div className="cp-fx-body">
        <h2><Link to={`/competitions/${c.id}`}>{c.name}</Link></h2>
        <div>
          {past ? (
            c.result ? <Result result={c.result} /> : <Pill>Result not posted</Pill>
          ) : days != null && days >= 0 ? (
            <Pill tone="gold">{days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`}</Pill>
          ) : (
            <Pill>Upcoming</Pill>
          )}
        </div>
        {c.description && <p>{c.description}</p>}
        <div className="cp-fx-links">
          <Link to={`/competitions/${c.id}`}>Roster and prep</Link>
          {c.url && <a href={c.url} target="_blank" rel="noreferrer noopener">More info</a>}
        </div>
      </div>
    </li>
  );
}

export default function Competitions() {
  const { data, error, reload } = useApi('/competitions');
  const { opportunities } = useData();
  const [cur, setCur] = useState('all');

  // Coming up first (soonest date first, undated last), then past, newest first.
  const all = [...(data?.competitions ?? [])].sort((a, b) => {
    const pa = a.status === 'past', pb = b.status === 'past';
    if (pa !== pb) return pa ? 1 : -1;
    const da = a.event_date || (pa ? '' : '9999'), db = b.event_date || (pb ? '' : '9999');
    return pa ? db.localeCompare(da) : da.localeCompare(db);
  });
  const done = all.filter((c) => c.status === 'past').length;
  const list = all.filter((c) => cur === 'all' || (cur === 'past') === (c.status === 'past'));
  const more = opportunities.filter((o) => o.type === 'competition');

  return (
    <div className="cp">
      <PageHeader title="Competitions" subtitle="Where the club competes, and how we did." />
      {error ? (
        <ErrorState onRetry={reload}>{error}</ErrorState>
      ) : !data ? (
        <SkeletonList rows={3} label="Loading competitions" />
      ) : all.length === 0 ? (
        <EmptyState icon={Trophy}>Nothing posted yet.</EmptyState>
      ) : (
        <>
          <div className="cp-filter" role="group" aria-label="Filter competitions">
            <button type="button" aria-pressed={cur === 'all'} onClick={() => setCur('all')}>All {all.length}</button>
            <button type="button" aria-pressed={cur === 'upcoming'} onClick={() => setCur('upcoming')}>Coming up {all.length - done}</button>
            <button type="button" aria-pressed={cur === 'past'} onClick={() => setCur('past')}>Results {done}</button>
          </div>
          <ul className="cp-fixtures">{list.map((c) => <Fixture key={c.id} c={c} />)}</ul>
        </>
      )}

      <div className="cp-rules">
        <div><b>20 to 40 points</b>Entering a competition.</div>
        <div><b>40 to 60 points</b>Placing in a competition.</div>
        <div><b>Priority spots</b>Attendance counts toward future teams, win or lose.</div>
      </div>

      {more.length > 0 && (
        <section aria-labelledby="cp-more">
          <h2 id="cp-more">More places to compete</h2>
          <p className="cp-sub">Outside contests from the opportunity board that fit a club team or a solo entry.</p>
          <div className="cp-more">
            {more.map((o) => <Link key={o.id} to={`/future?q=${encodeURIComponent(o.title)}`}>{o.title}</Link>)}
          </div>
        </section>
      )}
    </div>
  );
}
