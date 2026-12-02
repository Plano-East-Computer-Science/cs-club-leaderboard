/**
 * Play pieces for the front door and Today. Both read the local play results
 * (src/next/play/store.js), so they work signed out and signed in.
 *   KeywordTaste  front door: today's Keyword, one tap away
 *   PlayRow       Today: x of 6 done and the streak, one row linking to /play
 */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, GameController, CheckCircle } from '@phosphor-icons/react';
import { Button } from '../ui/index.js';
import { useResults, streakFrom, sync } from '../next/play/store.js';
import { playToday } from '../next/play/today.js';
import './g1-home.css';

// A made-up board, not today's answer: five tiles in each of three rows.
const BOARD = [
  ['miss', 'near', 'miss', 'miss', 'miss'],
  ['hit', 'hit', 'miss', 'near', 'miss'],
  ['hit', 'hit', 'hit', 'hit', 'hit'],
];
const LETTERS = ['STACK', 'QUEUE', 'ARRAY'].map((w) => [...w]);

export function KeywordTaste() {
  const done = Boolean(playToday(useResults()).find((g) => g.slug === 'keyword')?.done);
  return (
    <div className="ui-card g1-kw">
      <p className="ui-heading">Today's Keyword</p>
      <p className="ui-small">Guess the hidden computer science term in six tries. It takes about two minutes and needs no account.</p>
      <div className="g1-kw__board" aria-hidden="true">
        {BOARD.map((row, r) => (
          <div key={r} className="g1-kw__row">
            {row.map((m, c) => <span key={c} className={`g1-tile g1-tile--${m}`}>{LETTERS[r][c]}</span>)}
          </div>
        ))}
      </div>
      <Button to="/play/keyword" variant={done ? 'secondary' : 'primary'} size="lg" iconRight={done ? undefined : ArrowRight} icon={done ? CheckCircle : undefined}>
        {done ? 'Done today. See your result' : "Play today's Keyword"}
      </Button>
    </div>
  );
}

export function PlayRow({ signedIn }) {
  const results = useResults();
  useEffect(() => {
    if (signedIn) sync().catch(() => {});
  }, [signedIn]);
  const games = playToday(results);
  const n = games.filter((g) => g.done).length;
  const streak = streakFrom(results);
  return (
    <Link to="/play" className="g1-play">
      <GameController size={22} aria-hidden="true" />
      <span className="g1-play__t">Today's puzzles</span>
      <span className="g1-play__m">
        {n} of {games.length} done{streak > 0 ? `, ${streak} day streak` : ''}
      </span>
      <ArrowRight size={18} aria-hidden="true" />
    </Link>
  );
}
