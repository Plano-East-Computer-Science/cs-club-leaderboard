/**
 * Standings, the Compete door's scoreboard. A big season clock and the prize,
 * the top five with their movement since last week, where you stand, tiers and
 * the raffle as bands, squads as team cards, the rank race and the points table.
 * Nobody sees a wall of names; the full ranked list is for officers.
 * Movement comes from the ledger (worker weekMoves); with no history, no arrows.
 */
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Ticket, Trophy } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import { TIERS } from '../lib/tiers.js';
import { parseTs, dayOf, shortDate, seasonOf } from '../lib/season.js';
import { first, reducedMotion } from '../lib/ui.js';
import { TIER_NAMES } from '../../shared/standings.js';
import { useClub, pointsOf } from '../lib/club.js';
import { Button, EmptyState, ErrorState, SkeletonList, Stat } from '../ui/index.js';
import './compete.css';

const COL = ['#ffc20e', '#f4f1e8', '#6cb6ff', '#4fd1c5', '#ff7a59'];
const TIER_COL = ['#c98a4b', '#c9c9c0', '#ffc20e', '#7fd6ff', '#b093ff'];
const rankOf = (id) => TIERS.find((t) => t.id === id) ?? TIERS[0];

export default function Leaderboard() {
  const [key, setKey] = useState(() => new URLSearchParams(location.search).get('season') || '');
  const [d, setD] = useState(null);
  const [error, setError] = useState(null);
  const club = useClub();

  const load = () => {
    setError(null);
    api
      .get(`/standings${key ? `?season=${encodeURIComponent(key)}` : ''}`)
      .then(setD)
      .catch((e) => setError(e.message));
  };
  useEffect(load, [key]);

  const season = useMemo(() => {
    if (!d) return null;
    // Start the chart a week before the first award, not on an empty June 1.
    const since = d.race.length ? new Date(parseTs(d.race[0].created_at).getTime() - 7 * 86_400_000) : null;
    return seasonOf({}, new Date(), d.season, since);
  }, [d]);

  const cum = useMemo(() => {
    if (!d || !season) return null;
    const bySid = new Map();
    for (const e of d.race) {
      const t = parseTs(e.created_at);
      if (!t) continue;
      bySid.set(e.student_id, [...(bySid.get(e.student_id) ?? []), { p: e.delta, d: dayOf(season, t) }]);
    }
    return (sid, day) => (bySid.get(sid) ?? []).reduce((a, e) => (e.d <= day ? a + e.p : a), 0);
  }, [d, season]);

  if (error && !d) return <div className="cp"><ErrorState onRetry={load}>{error}</ErrorState></div>;
  if (!d) return <div className="cp"><SkeletonList rows={5} label="Loading standings" /></div>;

  const prize = d.prize || 'Meta Ray-Ban Display Glasses';
  const current = d.season === d.seasons[0].key;

  return (
    <div className="cp">
      <section className="cp-band" aria-label="Season">
        <div>
          <div className="cp-seasons" role="group" aria-label="Season">
            {d.seasons.map((s) => (
              <button key={s.key} type="button" aria-pressed={d.season === s.key} onClick={() => setKey(s.key === d.seasons[0].key ? '' : s.key)}>
                {s.key === d.seasons[0].key ? `${s.label} (now)` : s.label}
              </button>
            ))}
          </div>
          {current ? (
            <>
              <p className="cp-prize-l"><Trophy size={18} weight="fill" aria-hidden="true" />This season wins</p>
              <h1 className="cp-prize">{prize}</h1>
            </>
          ) : (
            <h1 className="cp-prize">{d.label}</h1>
          )}
          <div className="cp-totals">
            <Stat value={d.members} label="members" />
            <Stat value={d.totalPoints} label="points awarded" />
            <Stat value={d.raffle.tickets} label="raffle tickets" />
          </div>
        </div>
        {current && <Clock end={season.end} />}
      </section>

      {d.top.length > 0 ? (
        <section aria-labelledby="cp-top">
          <h2 id="cp-top">Top five</h2>
          <p className="cp-sub">
            The front of the race this season. Everyone else is counted by tier below.
            {d.top.some((m) => m.move != null) && ' Arrows show places gained or lost in the last 7 days.'}
          </p>
          <ol className="cp-board">
            {d.top.map((m, i) => <BoardRow key={m.id} m={m} i={i} top={d.top} prize={current ? prize : null} you={d.me?.id === m.id} />)}
          </ol>
        </section>
      ) : (
        <EmptyState icon={Trophy}>No points awarded in this season yet. Show up to a meeting and the board starts.</EmptyState>
      )}

      <You d={d} club={club} />
      <Tiers d={d} />
      <Squads d={d} />
      {d.top.length > 0 && season.today > 0 && <RankRace top={d.top} cum={cum} season={season} />}

      {club && (
        <section id="points" aria-labelledby="cp-points">
          <h2 id="cp-points">How points work</h2>
          <p className="cp-sub">Every award goes on one ledger. Season points decide the prize; rank counts everything you have ever earned.</p>
          <table className="cp-table">
            <thead><tr><th scope="col">What you did</th><th scope="col">Points</th></tr></thead>
            <tbody>
              {club.points.map((p) => (
                <tr key={p.kind}>
                  <td>{p.label}{p.cap && <small> ({p.cap})</small>}</td>
                  <td>{p.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {d.officer && (
        <p className="cp-note">
          Officers: the full ranked list and the raffle draw are in <Link className="cp-link" to="/hq">Officer HQ</Link>.
        </p>
      )}
    </div>
  );
}

/* ------------------------------- scoreboard ------------------------------- */

function Move({ move }) {
  if (move == null || move === 0) return <span className="cp-move" aria-hidden="true" />;
  const up = move > 0;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span className={`cp-move cp-move--${up ? 'up' : 'down'}`}>
      <Icon size={16} weight="bold" aria-hidden="true" />
      {Math.abs(move)}
      <span className="sr-only">{up ? ` up ${move} places this week` : ` down ${-move} places this week`}</span>
    </span>
  );
}

function BoardRow({ m, i, top, prize, you }) {
  const t = rankOf(m.rank);
  const gap = i ? `${top[i - 1].points - m.points} behind #${top[i - 1].place}` : top[1] ? `${m.points - top[1].points} clear of #2` : 'only member so far';
  return (
    <li>
      <Link to={`/student/${m.id}`} className={`cp-row${i === 0 ? ' cp-row--lead' : ''}${you ? ' cp-row--me' : ''}`} aria-label={`${m.name}, place ${m.place}, ${m.points} points`}>
        <span className="cp-place">{m.place}</span>
        <span className="cp-who">
          <strong>{m.name}{you ? ' (you)' : ''}</strong>
          <span>
            <span className="cp-tier" style={{ '--c': t.color }}><i aria-hidden="true" />{t.name}</span>
            <span>{i === 0 && prize ? `on track for the prize, ${gap}` : gap}</span>
          </span>
        </span>
        <span className="cp-pts">{m.points}<small>{m.week > 0 ? `+${m.week} this week` : 'season pts'}</small></span>
        <Move move={m.move} />
      </Link>
    </li>
  );
}

/* --------------------------------- you --------------------------------- */

function You({ d, club }) {
  const me = d.me;
  if (!me)
    return (
      <section aria-labelledby="cp-you">
        <h2 id="cp-you">Where you stand</h2>
        <p className="cp-sub" style={{ marginBottom: 12 }}>Sign in to see your place, the members either side of you, and how far you are from the next tier.</p>
        <Button to="/signin" variant="primary">Sign in</Button>
      </section>
    );
  const meeting = pointsOf(club, 'attend');
  const next = me.nextTier;
  const r = rankOf(me.rank);
  return (
    <section aria-labelledby="cp-you">
      <h2 id="cp-you">Where you stand</h2>
      <div className="cp-you" style={{ marginTop: 14 }}>
        <div>
          <div className="cp-you-big"><b>#{me.place}</b><span>of {d.members} in {d.label}</span></div>
          <div className="cp-you-facts">
            <div><span>Season points</span><b>{me.points}</b></div>
            <div><span>Tier</span><b style={{ color: me.tier >= 0 ? TIER_COL[me.tier] : undefined }}>{me.tier >= 0 ? TIER_NAMES[me.tier] : 'Not yet'}</b></div>
            <div><span>Raffle tickets</span><b>{me.tickets || `none, ${d.tiers[0]} points to enter`}</b></div>
            <div><span>Rank (all time)</span><b style={{ color: r.color }}>{r.name}</b></div>
          </div>
          <p className="cp-next">
            {next ? (
              <><b style={{ color: "var(--gold)" }}>{next.gap}</b> points to {TIER_NAMES[next.index]}.{meeting != null && ` One meeting is ${meeting}.`}</>
            ) : (
              'Top tier reached. Every point is another raffle ticket.'
            )}
          </p>
        </div>
        <ul className="cp-near" aria-label="You and the members either side">
          {me.window.map((m) => (
            <li key={m.id}>
              <Link to={`/student/${m.id}`} className={m.you ? 'me' : ''} aria-current={m.you ? 'true' : undefined}>
                <b>#{m.place}</b><span>{m.you ? `${m.name} (you)` : m.name}</span><b>{m.points}</b>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* --------------------------------- tiers --------------------------------- */

function Tiers({ d }) {
  const most = Math.max(1, d.counts.below, ...d.counts.tiers.map((t) => t.n));
  const cells = [
    { name: 'Warming up', min: `under ${d.tiers[0]}`, n: d.counts.below, c: 'var(--line-2)' },
    ...d.counts.tiers.map((t, i) => ({ name: t.name, min: `${t.min}+ points`, n: t.n, c: TIER_COL[i] })),
  ];
  return (
    <section aria-labelledby="cp-tiers">
      <h2 id="cp-tiers">Tiers and the raffle</h2>
      <p className="cp-sub">Reach {TIER_NAMES[0]} and every season point is a raffle ticket, so you do not have to finish first to win something.</p>
      <div className="cp-tiers">
        {cells.map((t) => (
          <div key={t.name} style={{ '--c': t.c }}>
            <b>{t.name}</b>
            <small>{t.min}</small>
            <strong>{t.n}</strong>
            <i style={{ width: `${Math.max(4, (t.n / most) * 100)}%` }} aria-hidden="true" />
          </div>
        ))}
      </div>
      <p className="cp-raffle">
        <Ticket size={22} weight="fill" aria-hidden="true" />
        <span>
          <b>{d.raffle.entrants}</b> member{d.raffle.entrants === 1 ? '' : 's'} hold <b>{d.raffle.tickets}</b> tickets.{' '}
          {d.raffle.winner ? <>Drawn: <b style={{ color: "var(--gold)" }}>{d.raffle.winner}</b>.</> : 'An officer draws the winner at the end of the season.'}
        </span>
      </p>
    </section>
  );
}

/* --------------------------------- squads --------------------------------- */

function Squads({ d }) {
  return (
    <section aria-labelledby="cp-squads">
      <h2 id="cp-squads">Squads</h2>
      <p className="cp-sub">
        A squad scores its middle member&apos;s season points, so helping your newest member is the winning move.
      </p>
      {d.squads.length ? (
        <ul className="cp-squads">
          {d.squads.map((s) => (
            <li key={s.id} className={`cp-squad${s.mine ? ' cp-squad--mine' : ''}`} style={{ '--c': s.color || 'var(--line-2)' }}>
              <h3>{s.name}{s.mine ? ' (yours)' : ''}<span>#{s.place}</span></h3>
              <strong>{s.score}</strong>
              <small>squad score, {s.size} member{s.size === 1 ? '' : 's'}</small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="cp-note" style={{ marginTop: 10 }}>
          {d.season === 'all' ? 'Squads change every season. Pick a season to see them.' : 'No squads yet this season. Officers set them up.'}
        </p>
      )}
    </section>
  );
}

/* --------------------------------- clock --------------------------------- */

function Clock({ end }) {
  const calc = () => {
    const s = Math.max(0, Math.floor((end - Date.now()) / 1e3));
    return [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
  };
  const [v, setV] = useState(calc);
  useEffect(() => {
    const t = setInterval(() => setV(calc()), 1000);
    return () => clearInterval(t);
  }, [end]);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    <div className="cp-clock" role="timer" aria-label="Time left in the season">
      <span className="cp-clock-l">Season closes in</span>
      <div className="cp-clock-d">
        <div><b>{v[0]}</b><small>days</small></div>
        <div><b>{pad(v[1])}</b><small>hours</small></div>
        <div><b>{pad(v[2])}</b><small>minutes</small></div>
        <div><b>{pad(v[3])}</b><small>seconds</small></div>
      </div>
    </div>
  );
}

/* --------------------------------- rank race --------------------------------- */

function RankRace({ top, cum, season }) {
  const today = season.today;
  const W = 760, H = 300, pl = 34, pr = 96, pt = 14, pb = 28;
  const maxPts = Math.max(10, ...top.map((m) => m.points));
  const step = [10, 20, 25, 50, 100, 200, 250, 500].find((s) => maxPts / s <= 4.4) ?? 500;
  const ymax = step * Math.ceil((maxPts * 1.05) / step);
  const X = (dd) => pl + (Math.min(dd, today) / today) * (W - pl - pr);
  const Y = (v) => H - pb - (v / ymax) * (H - pt - pb);
  const days = [];
  for (let k = 0; k < today; k += 7) days.push(k);
  days.push(today);
  const ticks = [];
  for (let v = 0; v <= ymax; v += step) ticks.push(v);
  // End labels: keep at least 15px apart so close finishers stay readable.
  const labelY = top.map((m) => Y(cum(m.id, today)));
  [...labelY.keys()].sort((a, b) => labelY[a] - labelY[b]).forEach((i, k, order) => {
    if (k && labelY[i] - labelY[order[k - 1]] < 15) labelY[i] = labelY[order[k - 1]] + 15;
  });
  const months = [];
  for (let k = 0; k < 40; k++) {
    const d0 = new Date(season.start.getFullYear(), season.start.getMonth() + 1 + k, 1);
    const dd = dayOf(season, d0);
    if (dd > today - 2) break;
    months.push([dd, d0.toLocaleDateString('en-US', { month: 'short' })]);
  }

  const [hl, setHl] = useState(null);
  const [read, setRead] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [drawn, setDrawn] = useState(reducedMotion() || /static/.test(location.search));
  const svgRef = useRef(null);

  useEffect(() => {
    if (drawn) return;
    const io = new IntersectionObserver((es) => {
      if (es[0].isIntersecting) {
        setDrawn(true);
        io.disconnect();
      }
    }, { threshold: 0.3 });
    io.observe(svgRef.current);
    return () => io.disconnect();
  }, [drawn]);

  const move = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W;
    const dd = Math.max(0, Math.min(today, Math.round(((sx - pl) / (W - pl - pr)) * today)));
    setCursor(dd);
    setRead(`${shortDate(season, dd)}  ${top.map((m) => `${first(m.name)} ${cum(m.id, dd)}`).join('  ')}`);
  };

  const txt = { fill: '#8f8973', fontSize: 12, fontFamily: 'JetBrains Mono' };
  return (
    <section aria-labelledby="cp-race">
      <h2 id="cp-race">The race</h2>
      <p className="cp-sub">Cumulative points for the top five, {shortDate(season, 0)} to {shortDate(season, today)}.</p>
      <div className="cp-chart">
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Line chart of cumulative points for the top five members">
          {ticks.map((v) => (
            <Fragment key={v}>
              <line x1={pl} x2={W - pr} y1={Y(v)} y2={Y(v)} stroke="rgba(255,255,255,.07)" strokeDasharray="2 4" />
              <text x={pl - 8} y={Y(v) + 4} textAnchor="end" {...txt}>{v}</text>
            </Fragment>
          ))}
          {months.map(([dd, l]) => (
            <text key={dd} x={X(dd)} y={H - 8} textAnchor="middle" {...txt}>{l}</text>
          ))}
          {top.map((m, i) => {
            const pts = days.map((dd) => [X(dd), Y(cum(m.id, dd))]);
            const path = pts.map((p, j) => `${j ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
            const end = pts[pts.length - 1];
            return (
              <g key={m.id} onMouseEnter={() => setHl(i)} onMouseLeave={() => setHl(null)}>
                <path
                  className={`ln ${hl != null && hl !== i ? 'd' : ''} ${hl === i ? 'h' : ''}`}
                  d={path}
                  stroke={COL[i]}
                  pathLength="1"
                  strokeDasharray="1"
                  style={{ strokeDashoffset: drawn ? 0 : 1, transition: `stroke-dashoffset 1.6s cubic-bezier(.65,0,.35,1) ${i * 120}ms,opacity .25s,stroke-width .25s` }}
                />
                <circle cx={end[0]} cy={end[1]} r="4" fill={COL[i]} />
                <text x={end[0] + 10} y={labelY[i] + 4} fill={COL[i]} fontSize="12" fontFamily="JetBrains Mono" fontWeight="700">{first(m.name)} {m.points}</text>
              </g>
            );
          })}
          <line y1={pt} y2={H - pb} x1={cursor == null ? 0 : X(cursor)} x2={cursor == null ? 0 : X(cursor)} stroke="rgba(255,194,14,.6)" strokeDasharray="3 3" opacity={cursor == null ? 0 : 1} />
          <rect x={pl} y="0" width={W - pl - pr} height={H} fill="transparent" onPointerMove={move} onPointerLeave={() => { setCursor(null); setRead(null); }} />
        </svg>
        <div className="cp-read" aria-live="off">{read ?? 'Move across the chart to read any day.'}</div>
        <div className="cp-legend">
          {top.map((m, i) => (
            <button key={m.id} type="button" style={{ '--c': COL[i] }} className={hl === i ? 'h' : ''} onMouseEnter={() => setHl(i)} onFocus={() => setHl(i)} onMouseLeave={() => setHl(null)} onBlur={() => setHl(null)}>
              <i />{m.name}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
