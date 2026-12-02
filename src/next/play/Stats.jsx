/**
 * /play/stats: a player's own numbers for each game: played, win rate, streaks, and the
 * guess spread or best time. Read from the same local-plus-synced results as the Play page.
 */
import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from '@phosphor-icons/react';
import { Button, useSession } from '../../ui/index.js';
import { GAMES, chicagoDate, gameBySlug, gameStats } from '../../../shared/next/play/core.js';
import { sync, useResults } from './store.js';
import { fmtTime } from './kit.jsx';
import './play.css';

const fmtMs = (ms) => (ms < 60000 ? `${(ms / 1000).toFixed(1)}s` : fmtTime(ms));

function Num({ n, label }) {
  return (
    <div className="pl-st__n">
      <strong>{n}</strong>
      <span>{label}</span>
    </div>
  );
}

export default function Stats() {
  const { user } = useSession();
  const results = useResults();
  useEffect(() => {
    if (user) sync(); // a new device has no local history until the server's results are pulled
  }, [user]);
  const [params, setParams] = useSearchParams();
  const meta = gameBySlug(params.get('game')) ?? GAMES[0];
  const rows = Object.values(results).filter((r) => r.game === meta.slug);
  const st = gameStats(meta.slug, rows, chicagoDate());
  const max = st.dist ? Math.max(1, ...st.dist.counts) : 1;

  return (
    <div className="ui-page pl-st" data-tile={meta.tile}>
      <header className="pl-bar">
        <Link to="/play" className="pl-bar__back" aria-label="All games">
          <ArrowLeft size={22} aria-hidden="true" />
        </Link>
        <div className="pl-bar__t">
          <h1>Your stats</h1>
          <p>{meta.name}</p>
        </div>
        <span />
      </header>

      <div className="pl-st__tabs" role="group" aria-label="Game">
        {GAMES.map((g) => (
          <button key={g.slug} type="button" aria-pressed={g.slug === meta.slug} onClick={() => setParams({ game: g.slug }, { replace: true })}>{g.name}</button>
        ))}
      </div>

      {!st.played ? (
        <p className="pl-st__empty">No finished {meta.name} games yet. Play today's puzzle and your numbers show up here.</p>
      ) : (
        <>
          <div className="pl-st__nums">
            <Num n={st.played} label="Played" />
            <Num n={st.wins == null ? '-' : `${Math.round((100 * st.wins) / st.played)}%`} label="Win rate" />
            <Num n={st.current} label="Current streak" />
            <Num n={st.best} label="Best streak" />
          </div>
          {st.record && <p className="pl-st__rec">{st.record.label}: <strong>{st.record.ms != null ? fmtMs(st.record.ms) : st.record.value}</strong></p>}
          {st.dist && (
            <section>
              <h2 className="pl-st__h">{meta.slug === 'trace' ? 'Right answers out of five' : 'Guesses to solve'}</h2>
              <ol className="pl-st__dist">
                {st.dist.labels.map((l, i) => (
                  <li key={l}>
                    <span className="pl-st__l">{l}</span>
                    <span className="pl-st__bar" style={{ '--w': `${(100 * st.dist.counts[i]) / max}%` }} data-zero={st.dist.counts[i] === 0 || undefined}>{st.dist.counts[i]}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}

      {!user && <p className="pl-st__note">These numbers live in this browser. Sign in to keep them on every device.</p>}
      <div className="pl-st__a">
        <Button to={`/play/${meta.slug}`} variant="primary">Play {meta.name}</Button>
        <Button to="/play" variant="ghost">All games</Button>
      </div>
    </div>
  );
}
