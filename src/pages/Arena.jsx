/**
 * Practice (`/practice`, B3): a trail, not a syllabus. Pick a track, see the one
 * step to take next, and walk the trail of steps (done, here, ahead). The other
 * ways to practise sit below as mode cards. Progress logic is in shared/board.js;
 * the board API is unchanged apart from the extra fields it now returns (streak,
 * points, rules). Signed out, it is the same page with no progress.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowSquareOut,
  Books,
  CalendarCheck,
  ChartBar,
  Check,
  Fire,
  Flag,
  FlagBanner,
  GraduationCap,
  Play,
  Timer,
  TrendUp,
} from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import CodeforcesPanel from '../components/CodeforcesPanel.jsx';
import { Button, Card, Difficulty, EmptyState, ErrorState, PageHeader, Pill, Section, SkeletonList, Stat, cx, trackClass } from '../ui';
import { TRACKS, PLACEMENT, ladderOf, nextStep, rungStates, hostOf, isInSite, effortOf, trailWindow, trackOf } from '../../shared/board.js';

const fmtDay = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const solvedLine = (n) => `${n} ${n === 1 ? 'member' : 'members'} solved this`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ------------------------------- placement ------------------------------- */

function Placement({ onDone }) {
  const [a, setA] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ready = PLACEMENT.every((q) => a[q.id] !== undefined);
  const send = async (answers) => {
    setBusy(true);
    setErr('');
    try {
      onDone(await api.post('/board/placement', { answers }));
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  };
  return (
    <Card className="pt-place" aria-labelledby="place-h">
      <h2 id="place-h" className="ui-title">Three questions, then you get a starting step on every track</h2>
      {PLACEMENT.map((q) => (
        <fieldset key={q.id} className="pt-q">
          <legend className="ui-heading">{q.q}</legend>
          <div className="pt-opts">
            {q.options.map((o, i) => (
              <button key={o} type="button" className="pt-opt" aria-pressed={a[q.id] === i} onClick={() => setA({ ...a, [q.id]: i })}>{o}</button>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="pt-row">
        <Button variant="primary" disabled={!ready || busy} onClick={() => send(a)}>Place me</Button>
        <Button disabled={busy} onClick={() => send({ coded: 0, contest: 0, focus: 0 })}>Start at the bottom</Button>
        {err && <span className="pt-err" role="alert">{err}</span>}
      </div>
    </Card>
  );
}

/* ------------------------------- one step ------------------------------- */

/** The step's details and buttons. Used big at the top and small under a node you tapped. */
function StepPanel({ rung, state, signedIn, rules, onProgress, big }) {
  const [answer, setAnswer] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setAnswer('');
    setMsg('');
  }, [rung.id]);

  const done = state === 'done';
  const host = hostOf(rung.url);
  const inSite = isInSite(rung.url);
  const verify = rung.verify;

  const start = () => signedIn && !done && api.post(`/board/rungs/${rung.id}/start`).then(() => onProgress(rung.id, 'started')).catch(() => {});
  const tick = async (body = {}) => {
    setBusy(true);
    setMsg('');
    try {
      const r = await api.post(`/board/rungs/${rung.id}/done`, body);
      if (r.correct) onProgress(rung.id, 'done', r.method);
      else setMsg('Not it. Check it and try again.');
    } catch (e) {
      setMsg(e.message);
    }
    setBusy(false);
  };
  const undo = async () => {
    setBusy(true);
    await api.post(`/board/rungs/${rung.id}/undo`).catch(() => {});
    onProgress(rung.id, 'started');
    setBusy(false);
  };

  const label = verify === 'internal' ? 'Solve it here' : inSite ? (rung.url.startsWith('/learn/') ? 'Start the lesson' : 'Open') : `Go to ${host}`;
  const go = inSite
    ? <Button variant={done ? 'secondary' : 'primary'} size={big ? 'lg' : undefined} to={rung.url} onClick={start}>{label}</Button>
    : <Button variant={done ? 'secondary' : 'primary'} size={big ? 'lg' : undefined} href={rung.url} iconRight={ArrowSquareOut} onClick={start}>{label}<span className="sr-only"> (opens another site in a new tab)</span></Button>;

  return (
    <div className={cx('pt-step', big && 'pt-step--big')} aria-live="polite">
      <div className="pt-facts">
        <Pill icon={inSite ? undefined : ArrowSquareOut}>{inSite ? `On this site: ${host}` : `Leaves this site: ${host}`}</Pill>
        <Difficulty level={rung.difficulty} />
        <span className="ui-small"><Timer size={14} aria-hidden="true" className="pt-ic" /> {effortOf(rung)}</span>
        {rung.n > 0 && <span className="ui-small">{solvedLine(rung.n)}</span>}
      </div>
      {rung.hint && <p className="pt-hint">{rung.hint}</p>}
      <div className="pt-row">
        {go}
        {signedIn && !done && (verify === 'checkbox' || verify === 'codeforces') && <Button disabled={busy} onClick={() => tick()}>Mark done</Button>}
        {signedIn && done && <span className="pt-ok"><Check size={16} weight="bold" aria-hidden="true" /> Done{rung.method === 'answer' ? ', answer checked' : rung.method === 'judge' ? ', tests passed' : ''}</span>}
        {signedIn && done && rung.method === 'self' && <Button variant="ghost" disabled={busy} onClick={undo}>Undo</Button>}
        {!done && rules?.solve > 0 && <Pill tone="gold">+{plural(rules.solve, 'point')} when you finish{rules.solveWeek ? `, up to ${rules.solveWeek} a week` : ''}</Pill>}
      </div>
      {signedIn && !done && verify === 'answer' && (
        <form className="pt-answer" onSubmit={(e) => { e.preventDefault(); if (answer.trim()) tick({ answer }); }}>
          <label htmlFor={`ans-${rung.id}`} className="ui-small">Your answer</label>
          <div className="pt-row">
            <input id={`ans-${rung.id}`} className="pt-input" value={answer} onChange={(e) => setAnswer(e.target.value)} autoComplete="off" spellCheck={false} />
            <Button disabled={busy || !answer.trim()} type="submit">Check</Button>
          </div>
        </form>
      )}
      {signedIn && !done && verify === 'internal' && <p className="ui-small pt-note">Ticks itself when every test passes.</p>}
      {signedIn && !done && verify === 'codeforces' && <p className="ui-small pt-note">Solve it on Codeforces. It ticks itself once your handle is linked below, or mark it done by hand.</p>}
      {!signedIn && <p className="ui-small pt-note"><Link to="/signin" className="pt-link">Sign in</Link> to keep your place and earn points.</p>}
      {msg && <p className="pt-err" role="status">{msg}</p>}
    </div>
  );
}

/* ------------------------------- the trail ------------------------------- */

function Trail({ track, b, picked, setPicked, d, onProgress }) {
  const [all, setAll] = useState(false);
  useEffect(() => setAll(false), [track]);
  const t = trackOf(track);
  const idx = trailWindow(b.ladder, b.states, { all });
  const hidden = b.ladder.length - idx.length;
  const tierName = (id) => t.tiers.find(([x]) => x === id)?.[1];
  let lastTier = null;

  return (
    <ol className="pt-trail" aria-label={`${t.name} trail`}>
      {idx.map((i, k) => {
        const r = b.ladder[i];
        const s = b.states[r.id];
        const open = picked === r.id && s !== 'next';
        const head = r.tier !== lastTier;
        lastTier = r.tier;
        const inTier = b.ladder.filter((x) => x.tier === r.tier);
        const tierDone = inTier.filter((x) => b.states[x.id] === 'done').length;
        const host = hostOf(r.url);
        const meta = (
          <>
            <span className="ui-small pt-n__m">
              {isInSite(r.url) ? <>On this site</> : <><ArrowSquareOut size={13} aria-hidden="true" className="pt-ic" /> {host}<span className="sr-only"> (leaves this site)</span></>}
            </span>
            {r.n > 0 && <span className="ui-small pt-n__m">{solvedLine(r.n)}</span>}
            {s === 'skipped' && <span className="ui-small pt-n__m">Below your start</span>}
          </>
        );
        return (
          <li key={r.id} className="pt-li">
            {head && (
              <div className="pt-tier">
                <FlagBanner size={18} weight="fill" aria-hidden="true" />
                <h3 className="ui-heading">{tierName(r.tier)}</h3>
                <span className="ui-small">{tierDone} of {inTier.length} done</span>
              </div>
            )}
            <div className={cx('pt-n', `s-${s}`, open && 'is-open', k === idx.length - 1 && 'is-last')}>
              {s === 'next' ? (
                <div className="pt-n__row">
                  <span className="pt-dot" aria-hidden="true"><Play size={18} weight="fill" /></span>
                  <span className="pt-n__t">
                    <span className="pt-n__name">{r.title}</span>
                    <span className="pt-n__m ui-small pt-here">You are here. Your next step is at the top.</span>
                  </span>
                </div>
              ) : (
                <button type="button" className="pt-n__row pt-n__btn" aria-expanded={open} onClick={() => setPicked(open ? null : r.id)}>
                  <span className="pt-dot" aria-hidden="true">{s === 'done' ? <Check size={18} weight="bold" /> : <i />}</span>
                  <span className="pt-n__t">
                    <span className="pt-n__name">{r.title}<span className="sr-only">, {s === 'done' ? 'done' : s === 'skipped' ? 'below your start' : 'ahead'}</span></span>
                    <span className="pt-n__meta">{meta}</span>
                  </span>
                </button>
              )}
              {open && <StepPanel rung={{ ...r, method: d.progress[r.id]?.method }} state={s} signedIn={d.signedIn} rules={d.rules} onProgress={onProgress} />}
            </div>
          </li>
        );
      })}
      {(hidden > 0 || all) && b.ladder.length > 8 && (
        <li className="pt-more">
          <Button variant="ghost" onClick={() => setAll(!all)}>{all ? 'Show fewer steps' : `Show all ${b.ladder.length} steps`}</Button>
        </li>
      )}
    </ol>
  );
}

function Usaco({ c }) {
  return (
    <p className="pt-usaco">
      <strong>USACO.</strong>{' '}
      {c ? (
        c.live ? (
          <>{c.name} is open now, until {fmtDay(c.end)}.</>
        ) : (
          <>{c.name} opens in {plural(c.days, 'day')}, {fmtDay(c.start)} to {fmtDay(c.end)}.</>
        )
      ) : (
        <>This season's contest dates are not posted yet. <a className="pt-link" href="https://usaco.org/" target="_blank" rel="noreferrer noopener">usaco.org</a></>
      )}
    </p>
  );
}

/* ------------------------------- mode cards ------------------------------- */

function Modes({ d }) {
  const rules = d.rules;
  const modes = [
    {
      to: '/daily', icon: CalendarCheck, title: 'Daily problem', time: '5 minutes',
      line: d.signedIn && d.streak > 0 ? `One short problem, new every day. You are on a ${plural(d.streak, 'day')} streak.` : 'One short problem, the same for everyone, new every day.',
      pts: rules?.daily > 0 ? `+${plural(rules.daily, 'point')}` : null,
    },
    { to: '/practice/mock', icon: Timer, title: 'Mock USACO', time: '60 minutes or 4 hours', line: 'Three Bronze or Silver problems against a real clock, then a review with editorials.' },
    { to: '/learn/ap-csa', icon: GraduationCap, title: 'AP CSA', time: '10 minutes a lesson', line: 'Java lessons and practice for the exam, one unit at a time.' },
    { to: '/learn', icon: Books, title: 'All courses', time: '10 minutes a step', line: 'Python, Java, web and more, written for this club.' },
    { to: '/arena/ctf', icon: Flag, title: 'Capture the flag', time: '10 to 20 minutes', line: 'Decode, inspect and break in, legally. A scoreboard and events.' },
    { to: '/arena/data', icon: ChartBar, title: 'Data challenges', time: '20 to 30 minutes', line: 'Predict a hidden column with pandas on real data.' },
    { to: '/arena/quant', icon: TrendUp, title: 'Quant game', time: '10 minutes', line: 'A trading game on made-up prices, plus a Python backtest sandbox. Not investment advice.' },
  ];
  return (
    <Section title="Other ways to practise">
      <ul className="pt-modes">
        {modes.map((m) => (
          <li key={m.to}>
            <Card to={m.to} className="pt-mode">
              <m.icon size={24} aria-hidden="true" className="pt-mode__i" />
              <h3 className="ui-heading">{m.title}</h3>
              <p className="ui-small">{m.line}</p>
              <p className="pt-mode__f">
                <span className="ui-small"><Timer size={14} aria-hidden="true" className="pt-ic" /> {m.time}</span>
                {m.pts && <Pill tone="gold">{m.pts}</Pill>}
              </p>
            </Card>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* --------------------------------- page --------------------------------- */

export default function Arena() {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [track, setTrack] = useState(null);
  const [picked, setPicked] = useState(null); // a node opened on the trail
  const tabs = useRef([]);

  const load = () => {
    setError('');
    api.get('/board').then((x) => {
      setD(x);
      setTrack((t) => t ?? x.placement?.focus ?? 'contest');
    }).catch((e) => setError(e.message));
  };
  useEffect(load, []);

  const boards = useMemo(() => {
    if (!d) return {};
    const start = d.placement?.start ?? {};
    return Object.fromEntries(TRACKS.map((t) => {
      const ladder = ladderOf(d.rungs, t.id);
      const lv = start[t.id] ?? 1;
      const states = rungStates(ladder, d.progress, lv);
      return [t.id, { ladder, states, next: ladder.find((r) => states[r.id] === 'next') ?? null, done: ladder.filter((r) => d.progress[r.id]?.status === 'done').length }];
    }));
  }, [d]);

  if (error) return <div className="ui-page"><ErrorState onRetry={load}>{error}</ErrorState></div>;
  if (!d) return <div className="ui-page"><SkeletonList rows={4} label="Loading Practice" /></div>;

  const onProgress = (id, status, method) => {
    setD((x) => ({
      ...x,
      progress: { ...x.progress, [id]: { status, method: method ?? x.progress[id]?.method ?? '' } },
      rungs: x.rungs.map((r) => (r.id === id && status === 'done' && x.progress[id]?.status !== 'done' ? { ...r, n: r.n + 1 } : r)),
    }));
    if (status === 'done') setPicked(null);
  };

  const needsPlacement = d.signedIn && !d.placement;
  const b = boards[track];
  const t = trackOf(track);
  const totalDone = Object.values(d.progress).filter((p) => p.status === 'done').length;
  const step = b.next;
  const stepNo = step ? b.ladder.indexOf(step) + 1 : 0;

  const onTabKey = (e) => {
    const i = TRACKS.findIndex((x) => x.id === track);
    const j = e.key === 'ArrowRight' ? (i + 1) % TRACKS.length : e.key === 'ArrowLeft' ? (i + TRACKS.length - 1) % TRACKS.length : -1;
    if (j < 0) return;
    e.preventDefault();
    setTrack(TRACKS[j].id);
    setPicked(null);
    tabs.current[j]?.focus();
  };

  return (
    <div className="ui-page pt">
      <PageHeader title="Practice" subtitle="Pick a track. Take the next step. Five minutes counts." />

      {needsPlacement ? (
        <Placement onDone={(p) => { setD({ ...d, placement: p }); setTrack(p.focus); }} />
      ) : (
        <>
          <div className="ui-tabs__list pt-tabs" role="tablist" aria-label="Tracks" onKeyDown={onTabKey}>
            {TRACKS.map((x, i) => (
              <button
                key={x.id}
                ref={(el) => { tabs.current[i] = el; }}
                type="button"
                role="tab"
                id={`tab-${x.id}`}
                className={cx('ui-tab', trackClass(x.id))}
                data-state={x.id === track ? 'active' : 'inactive'}
                aria-selected={x.id === track}
                aria-controls="pt-panel"
                tabIndex={x.id === track ? 0 : -1}
                onClick={() => { setTrack(x.id); setPicked(null); }}
              >
                {x.name}
                {d.signedIn && <span className="pt-tab__n">{boards[x.id].done}/{boards[x.id].ladder.length}</span>}
              </button>
            ))}
          </div>

          <div id="pt-panel" role="tabpanel" aria-labelledby={`tab-${track}`} className="pt-panel">
            <Card className={cx('pt-hero', trackClass(track))} track={track} aria-labelledby="pt-hero-t">
              {step ? (
                <>
                  <div className="pt-hero__top">
                    <Pill track={track}>{t.name}</Pill>
                    <span className="ui-small">Step {stepNo} of {b.ladder.length}</span>
                  </div>
                  <h2 id="pt-hero-t" className="pt-hero__t">{step.title}</h2>
                  <StepPanel big rung={{ ...step, method: d.progress[step.id]?.method }} state="next" signedIn={d.signedIn} rules={d.rules} onProgress={onProgress} />
                </>
              ) : b.ladder.length ? (
                <>
                  <h2 id="pt-hero-t" className="pt-hero__t">You cleared the {t.name} trail</h2>
                  <p className="pt-hint">Try another track, or the daily problem below.</p>
                </>
              ) : (
                <>
                  <h2 id="pt-hero-t" className="pt-hero__t">{t.name}</h2>
                  <EmptyState icon={Play}>No steps on this track yet. Officers add them from Officer HQ.</EmptyState>
                </>
              )}
            </Card>

            {d.signedIn && (
              <div className="pt-stats">
                <Stat value={d.streak > 0 ? <><Fire size={22} weight="fill" aria-hidden="true" className="pt-fire" /> {d.streak}</> : '0'} label={`Daily streak, ${d.streak === 1 ? 'day' : 'days'} in a row`} />
                {d.points != null && <Stat value={d.points} label="Points this season" />}
                <Stat value={totalDone} label={`${totalDone === 1 ? 'Step' : 'Steps'} done, all tracks`} />
                <p className="ui-small pt-stats__n">
                  Solves earn {plural(d.rules.solve, 'point')}{d.rules.solveWeek ? `, up to ${d.rules.solveWeek} a week` : ''}. <Link to="/quests" className="pt-link">Quests</Link> pay {plural(d.rules.quest, 'point')} each.
                </p>
              </div>
            )}

            {b.ladder.length > 0 && (
              <Section title={`The ${t.name} trail`} className="pt-trailsec">
                <p className="ui-small pt-blurb">{t.blurb} Nothing is locked: open any step.</p>
                <Trail track={track} b={b} picked={picked} setPicked={setPicked} d={d} onProgress={onProgress} />
              </Section>
            )}

            <div className="pt-extras">
            {track === 'contest' && <Usaco c={d.usaco} />}
            {track === 'contest' && d.signedIn && <CodeforcesPanel onSynced={load} />}
            {d.signedIn && d.placement && (
              <p className="ui-small pt-redo">
                {d.placement.fromCompass && 'Your starting steps come from your compass answers. '}
                <button type="button" className="pt-link pt-link--b" onClick={() => setD({ ...d, placement: null })}>{d.placement.fromCompass ? 'Place me differently' : 'Retake placement'}</button>
              </p>
            )}
            </div>
          </div>

          <Modes d={d} />
        </>
      )}
    </div>
  );
}
