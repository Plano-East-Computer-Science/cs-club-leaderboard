/**
 * Play Live (launch C1): a daily game in a play block, every phone at once.
 * The room (worker/hub/room-do.js, rules in shared/next/play/live.js) decides
 * what each screen gets; these only draw it.
 *
 *   PlayScreen   projector: the clock is in the top bar; a wall of everyone's
 *                progress (colours and counts, no letters), callouts, then the
 *                podium and the answer once the host reveals
 *   PlayPhone    member phone: their own board, nobody else's
 *   PlayConsole  officer laptop: start, end early, reveal, who has finished
 *
 * A new game adds a Tile, a phone board and an Answer case here.
 */
import { useEffect, useRef, useState } from 'react';
import { Backspace } from '@phosphor-icons/react';
import { cx } from '../../ui/index.js';
import { gameBySlug } from '../../../shared/next/play/core.js';
import { Code, useKeys } from '../../next/play/kit.jsx';
import { clock } from '../Duel.jsx';
import { useLeft } from '../Session.jsx';
import '../../next/play/play.css';
import './live.css';

const MARK = { h: 'hit', n: 'near', m: 'miss' };
const MARK_WORD = { hit: 'correct', near: 'in the word, wrong spot', miss: 'not in the word' };
const PLACE = ['1st', '2nd', '3rd'];
const Output = ({ text }) => (text === '' ? <em className="pl-none">(nothing printed)</em> : <code>{text}</code>);

/* --------------------------------- projector -------------------------------- */

function Tile({ x, game }) {
  return (
    <li className={cx('lv-tile', x.done && 'is-done', x.won && 'is-won')}>
      <span className="lv-tile__n">{x.name}</span>
      {game === 'keyword' ? (
        <span className="lv-mini" aria-label={`${x.rows.length} of 6 guesses${x.won ? ', solved' : ''}`}>
          {Array.from({ length: 6 }, (_, r) => (
            <span key={r} className="lv-mini__r">
              {Array.from({ length: 5 }, (_, i) => <span key={i} className={cx('lv-sq', x.rows[r] && `is-${MARK[x.rows[r][i]]}`)} />)}
            </span>
          ))}
        </span>
      ) : (
        <span className="lv-count">
          <span className="lv-pips" aria-hidden="true">
            {Array.from({ length: x.of }, (_, k) => <span key={k} className={cx('lv-pip', k < x.answered && 'is-on')} />)}
          </span>
          <b>{x.correct}</b> right of {x.answered}
        </span>
      )}
    </li>
  );
}

function Answer({ play, big }) {
  const a = play.answer;
  if (!a) return null;
  if (play.game === 'keyword') {
    return (
      <div className="lv-answer">
        <p className="lp-k">The word</p>
        <p className="lv-word">{a.word}</p>
        <p className={big ? 'lp-sub' : 'text-sm'}>{a.def}</p>
      </div>
    );
  }
  // The most missed snippet in full; the rest as one line each.
  const hard = a.items.reduce((h, x, k) => (x.tried && x.right / x.tried < (a.items[h].tried ? a.items[h].right / a.items[h].tried : 1) ? k : h), 0);
  return (
    <div className="lv-answer">
      <p className="lp-k">Most missed: {a.items[hard].topic}, {a.items[hard].right} of {a.items[hard].tried} right</p>
      <Code code={a.items[hard].code} className="lv-code" />
      <p className={big ? 'lp-sub' : 'text-sm'}>Prints <Output text={a.items[hard].out} />. {a.items[hard].why}</p>
      <ol className="lv-outs">
        {a.items.map((x, k) => (
          <li key={k}>
            <span>{x.topic}</span> <Output text={x.out} /> <span className="lv-dim">{x.right} of {x.tried}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function PlayScreen({ play }) {
  const done = play.phase !== 'live';
  if (play.phase === 'revealed') {
    const order = [1, 0, 2].map((i) => play.podium[i]).filter(Boolean); // second, first, third
    return (
      <div className="lv-reveal">
        <ol className="lv-podium" aria-label="Podium">
          {order.map((p) => (
            <li key={p.place} className={`is-${p.place}`}>
              <b className="lv-podium__name">{p.name}</b>
              <span className="lv-podium__d">{p.detail}</span>
              <span className="lv-podium__step">{PLACE[p.place - 1]}</span>
            </li>
          ))}
          {!order.length && <li className="lp-sub">Nobody finished this one.</li>}
        </ol>
        <Answer play={play} big />
      </div>
    );
  }
  return (
    <div className="lv-screen">
      <div className="lv-head">
        <div>
          <h1 className="lp-title">{play.name}</h1>
          <p className="lp-sub">{done ? 'Time. The answer is next.' : play.how}</p>
        </div>
        <p className="lp-meta" aria-live="polite"><b className="lp-gold">{play.finished}</b> of {play.playing} finished</p>
      </div>
      {play.callouts.length > 0 && (
        <ul className="lv-calls" aria-live="polite">
          {play.callouts.map((c) => (
            <li key={c.label}>
              <span className="lp-k">{c.label}</span>
              <b>{c.name}</b>
              <span className="lv-dim">{c.detail}</span>
            </li>
          ))}
        </ul>
      )}
      {play.wall?.length ? (
        <ul className={cx('lv-wall', play.wall.length > 24 && 'is-dense')}>
          {play.wall.map((x) => <Tile key={x.n} x={x} game={play.game} />)}
        </ul>
      ) : (
        <p className="lp-sub">Play on your phone: open the room page and the game is there.</p>
      )}
    </div>
  );
}

/* ----------------------------------- phone ---------------------------------- */

const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const RANK = { miss: 1, near: 2, hit: 3 };

function KeywordPhone({ play, send }) {
  const me = play.me;
  const [current, setCurrent] = useState('');
  const live = play.phase === 'live' && !me.done;
  const keyState = {};
  for (const g of me.guesses) [...g.w].forEach((ch, i) => {
    const m = MARK[g.m[i]];
    if (RANK[m] > (RANK[keyState[ch]] ?? 0)) keyState[ch] = m;
  });
  const press = (k) => {
    if (!live) return;
    if (k === 'enter') {
      if (current.length === 5) send({ t: 'play_move', id: play.id, word: current });
      setCurrent('');
    } else if (k === 'back') setCurrent((c) => c.slice(0, -1));
    else if (/^[a-z]$/.test(k)) setCurrent((c) => (c.length < 5 ? c + k : c));
  };
  useKeys((e) => {
    const k = e.key === 'Enter' ? 'enter' : e.key === 'Backspace' ? 'back' : e.key.toLowerCase();
    if (k === 'enter' || k === 'back' || /^[a-z]$/.test(k)) {
      e.preventDefault();
      press(k);
    }
  }, live);
  const rows = Array.from({ length: me.rows }, (_, r) => me.guesses[r] ?? (r === me.guesses.length && live ? { w: current, now: true } : { w: '' }));

  return (
    <div className="pl-kw">
      <div className="pl-kw__board" role="grid" aria-label="Your guesses">
        {rows.map((row, r) => (
          <div key={r} role="row" className="pl-kw__row">
            {Array.from({ length: 5 }, (_, i) => {
              const ch = row.w[i] ?? '';
              const m = row.m && MARK[row.m[i]];
              return (
                <span key={i} role="gridcell" aria-label={ch ? `${ch.toUpperCase()}${m ? `, ${MARK_WORD[m]}` : ''}` : 'empty'} className={cx('pl-kw__t', ch && 'pl-kw__t--full', m && `pl-kw__t--${m}`)}>
                  {ch}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      {live ? (
        <div className="pl-kb" role="group" aria-label="Keyboard" onClick={(e) => e.target.closest('button')?.blur()}>
          {KEYS.map((row, r) => (
            <div key={r} className="pl-kb__r">
              {r === 2 && <button type="button" className="pl-kb__k pl-kb__k--wide" onClick={() => press('enter')}>Enter</button>}
              {[...row].map((k) => (
                <button key={k} type="button" className={cx('pl-kb__k', keyState[k] && `pl-kb__k--${keyState[k]}`)} onClick={() => press(k)} aria-label={`${k.toUpperCase()}${keyState[k] ? `, ${MARK_WORD[keyState[k]]}` : ''}`}>
                  {k}
                </button>
              ))}
              {r === 2 && (
                <button type="button" className="pl-kb__k pl-kb__k--wide" onClick={() => press('back')} aria-label="Delete letter">
                  <Backspace size={20} aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="lv-done" role="status">
          {me.won ? `Solved in ${me.guesses.length}.` : me.done ? 'Out of guesses.' : 'Time.'} {play.phase === 'revealed' ? '' : 'The answer goes up on the screen.'}
        </p>
      )}
    </div>
  );
}

function TracePhone({ play, send }) {
  const me = play.me;
  const k = me.picks.length;
  const item = me.items[k];
  const lastPick = me.picks[k - 1];
  if (play.phase === 'revealed' || me.done || play.phase !== 'live' || !item) {
    const right = me.picks.filter((p) => p.ok).length;
    return (
      <div className="grid gap-3">
        <p className="lv-done" role="status">{right} of {me.items.length} right. {play.phase === 'revealed' ? '' : 'The answers go up on the screen.'}</p>
        {play.answer && (
          <ol className="lv-recap">
            {play.answer.items.map((x, i) => (
              <li key={i} className={me.picks[i]?.ok ? 'is-ok' : ''}>
                <p className="font-bold">{x.topic}: {me.picks[i] ? (me.picks[i].ok ? 'right' : 'missed') : 'not answered'}</p>
                <p className="text-sm">Prints <Output text={x.out} />. {x.why}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    );
  }
  return (
    <div className="pl-tr">
      <div className="pl-status">
        <span>Snippet {k + 1} of {me.items.length}</span>
        {lastPick && <span role="status" className={lastPick.ok ? 'lv-ok' : 'lv-bad'}>Last one: {lastPick.ok ? 'right' : 'not quite'}</span>}
      </div>
      <p className="pl-q">What does this print?</p>
      <Code code={item.code} />
      <div className="pl-opts" role="group" aria-label="Possible outputs">
        {item.options.map((o, c) => (
          <button key={c} type="button" className="pl-opt" onClick={() => send({ t: 'play_move', id: play.id, k, choice: c })} aria-label={`${c + 1}: ${o === '' ? 'nothing printed' : o}`}>
            <span className="pl-opt__k" aria-hidden="true">{c + 1}</span>
            {o === '' ? <em className="pl-none">(nothing printed)</em> : <pre>{o}</pre>}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PlayPhone({ play, send, skew }) {
  const left = useLeft(play.phase === 'live' ? play.endsAt : 0, skew);
  const box = useRef(null);
  // Under the room header the keyboard starts below the fold on most phones (and in landscape, the whole game does).
  useEffect(() => {
    if (play.phase === 'live') box.current?.scrollIntoView({ block: 'nearest' });
  }, [play.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section ref={box} className="card lv-phone grid gap-4 p-4" aria-label={play.name} data-tile={gameBySlug(play.game)?.tile}>
      <div className="lv-phone-h">
        <h2 className="text-xl font-bold">{play.name}</h2>
        {play.phase === 'live' ? <span className="lv-clock" role="timer" aria-label={`${clock(left)} left`}>{clock(left)}</span> : <span className="mono">{play.phase === 'revealed' ? 'Revealed' : 'Time'}</span>}
      </div>
      {play.phase === 'revealed' && (
        <p className="lv-done">{play.me.place ? `You came ${PLACE[play.me.place - 1] ?? `${play.me.place}th`}.` : 'No place this time: the podium is for those who finished.'}</p>
      )}
      {play.phase === 'revealed' && play.game === 'keyword' && <Answer play={play} />}
      {play.game === 'keyword' ? <KeywordPhone play={play} send={send} /> : <TracePhone play={play} send={send} />}
    </section>
  );
}

/* ---------------------------------- console --------------------------------- */

export function PlayConsole({ play, block, send, skew }) {
  const left = useLeft(play?.phase === 'live' ? play.endsAt : 0, skew);
  const planned = block.play?.game ?? 'keyword';
  const other = planned === 'keyword' ? 'trace' : 'keyword';
  const startBtns = (
    <div className="flex flex-wrap gap-2">
      <button type="button" className="btn btn-primary" onClick={() => send({ t: 'play_start' })}>
        {play ? 'New puzzle' : 'Start'}: {gameBySlug(planned).name}, {block.play?.minutes ?? 3} min
      </button>
      <button type="button" className="btn btn-ghost" onClick={() => send({ t: 'play_start', game: other })}>Play {gameBySlug(other).name} instead</button>
    </div>
  );
  if (!play) {
    return (
      <section className="card grid gap-3 p-5" aria-label="Play live">
        <p>Everyone checked in plays the same puzzle on their phone. The projector shows progress without letters, then the podium and the answer when you reveal. Scores never count toward season points.</p>
        {startBtns}
      </section>
    );
  }
  const waiting = play.standings.filter((x) => !x.done);
  return (
    <section className="card grid gap-4 p-5" aria-label="Play live">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-lg font-bold">{play.name}</h3>
        <span className="mono g">{play.phase === 'live' ? `${clock(left)} left` : play.phase === 'over' ? 'Time is up' : 'Revealed'}</span>
        <span className="mono m text-sm">{play.finished} of {play.playing} finished</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {play.phase === 'live' && <button type="button" className="btn btn-ghost" onClick={() => send({ t: 'play_end' })}>End early</button>}
        {play.phase !== 'revealed' && <button type="button" className="btn btn-primary" onClick={() => send({ t: 'play_reveal' })}>Reveal podium and answer (R)</button>}
      </div>
      {play.standings.length > 0 ? (
        <ol className="lv-standings">
          {play.standings.map((x, i) => (
            <li key={i}>
              <span className="mono m">{i + 1}</span>
              <b>{x.name}</b>
              <span>{x.done ? x.detail : play.phase === 'live' ? 'still playing' : 'did not finish'}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="m text-sm">Nobody has played yet.</p>
      )}
      {waiting.length > 0 && play.phase === 'live' && <p className="text-sm">Still playing: {waiting.map((x) => x.name).join(', ')}</p>}
      <details>
        <summary className="text-sm">Answer (officers only)</summary>
        <Answer play={play} />
      </details>
      {play.phase === 'revealed' && startBtns}
    </section>
  );
}
