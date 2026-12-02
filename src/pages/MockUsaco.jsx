/**
 * /practice/mock: a solo mock USACO. Pick a division and a length, get three
 * bank problems, race a real countdown, then review. Judging is in the browser
 * like the rest of the bank; a pass is saved the same way the problem page
 * saves it (board tick plus a solve time, which also unlocks the editorial).
 * Pure rules are in shared/mock-usaco.js; the attempt lives in localStorage so
 * a refresh does not lose the clock.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useUser } from '../lib/useUser.js';
import { warmUp } from '../lib/run/index.js';
import CodeRunner from '../components/CodeRunner.jsx';
import Editorials from '../components/Editorials.jsx';
import { Body } from './Course.jsx';
import { Button, Card, ErrorState, PageHeader, Pill, Section, SkeletonList, Stat, cx } from '../ui';
import { formatMs } from '../../shared/daily.js';
import { DIVISIONS, LENGTHS, pickMock, newSession, remainingMs, isOver, applySolve, finish, summarize, parseSession } from '../../shared/mock-usaco.js';
import './mock-usaco.css';

const KEY = 'mock-usaco:v1';
const load = () => {
  try {
    return parseSession(localStorage.getItem(KEY));
  } catch {
    return null;
  }
};
const store = (s) => {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: the attempt just will not survive a refresh */
  }
};

const clock = (ms) => formatMs(Math.ceil(ms / 1000) * 1000);

/* --------------------------------- setup --------------------------------- */

function Setup({ onStart, error }) {
  const [division, setDivision] = useState('bronze');
  const [length, setLength] = useState('short');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true);
    setErr('');
    try {
      const { problems } = await api.get('/problems');
      const slugs = pickMock(problems, division);
      if (!slugs.length) throw new Error('The problem bank does not have three problems yet. Ask an officer to add some.');
      const picked = await Promise.all(slugs.map((s) => api.get(`/problems/${encodeURIComponent(s)}`)));
      warmUp();
      onStart(newSession({ division, length, slugs, now: Date.now() }), picked);
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  };
  const Choice = ({ value, set, id, name, line }) => (
    <button type="button" className="mk-opt" aria-pressed={value === id} onClick={() => set(id)}>
      <b>{name}</b>
      <span className="ui-small">{line}</span>
    </button>
  );
  return (
    <Card className="mk-setup" aria-labelledby="mk-setup-h">
      <h2 id="mk-setup-h" className="ui-title">Set up your contest</h2>
      <fieldset className="mk-fs">
        <legend className="ui-heading">Division</legend>
        <div className="mk-opts">
          <Choice value={division} set={setDivision} id="bronze" name="Bronze" line="Simulation, loops, careful reading." />
          <Choice value={division} set={setDivision} id="silver" name="Silver" line="Harder problems, same format." />
        </div>
      </fieldset>
      <fieldset className="mk-fs">
        <legend className="ui-heading">Length</legend>
        <div className="mk-opts">
          <Choice value={length} set={setLength} id="short" name="60 minutes" line="A short version for a weeknight." />
          <Choice value={length} set={setLength} id="full" name="4 hours" line="The full contest length." />
        </div>
      </fieldset>
      <p className="ui-small">Three problems from the club bank, easiest first. The clock starts when you press start and keeps running if you leave the page. You see editorials at the end for problems you solved.</p>
      {(err || error) && <p role="alert" className="mk-err">{err || error}</p>}
      <div><Button variant="primary" onClick={go} disabled={busy}>{busy ? 'Picking problems' : 'Start the clock'}</Button></div>
    </Card>
  );
}

/* ------------------------------- in progress ------------------------------ */

function Live({ session, problems, onSolve, onFinish }) {
  const [now, setNow] = useState(Date.now());
  const [active, setActive] = useState(0);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = remainingMs(session, now);
  useEffect(() => {
    if (left === 0) onFinish();
  }, [left, onFinish]);
  const low = left < 5 * 60_000;
  const solvedN = Object.keys(session.solved).length;
  return (
    <>
      <div className="mk-bar" role="group" aria-label="Contest clock">
        <div className={cx('mk-clock', low && 'mk-clock--low')}>
          <span className="mk-clock__v" role="timer" aria-live="off">{clock(left)}</span>
          <span className="ui-small">left of {LENGTHS[session.length].minutes} minutes</span>
        </div>
        <Pill tone="gold">{DIVISIONS[session.division].name}</Pill>
        <span className="ui-small">{solvedN} of {session.slugs.length} solved</span>
        <span className="mk-bar__sp" />
        {confirm ? (
          <>
            <span className="ui-small">End the contest now?</span>
            <Button variant="danger" onClick={onFinish}>Yes, end it</Button>
            <Button variant="ghost" onClick={() => setConfirm(false)}>Keep going</Button>
          </>
        ) : (
          <Button variant="secondary" onClick={() => setConfirm(true)}>Finish</Button>
        )}
      </div>

      <div className="mk-tabs" role="group" aria-label="Problems">
        {problems.map((p, i) => (
          <button key={p.slug} type="button" className="mk-tab" aria-pressed={i === active} onClick={() => setActive(i)}>
            {String.fromCharCode(65 + i)}. {p.title}
            {session.solved[p.slug] != null && <span className="mk-tab__ok"> solved</span>}
          </button>
        ))}
      </div>

      {problems.map((p, i) => (
        <div key={p.slug} className="mk-prob" hidden={i !== active}>
          <Card className="mk-stmt">
            <h2 className="ui-title">{p.title}</h2>
            <Body text={p.body} />
            {p.cases[0] && (
              <div className="mk-ex">
                <div><p className="ui-small">Example input</p><pre className="mono">{p.cases[0].stdin || '(none)'}</pre></div>
                <div><p className="ui-small">Example output</p><pre className="mono">{p.cases[0].stdout}</pre></div>
              </div>
            )}
          </Card>
          <section className="mk-work" aria-label={`Your solution to problem ${String.fromCharCode(65 + i)}`}>
            <CodeRunner id={`mock-${p.slug}`} cases={p.cases} initial={p.starter} onResults={(_r, passed) => passed && onSolve(p.slug)} />
            {session.solved[p.slug] != null && <p className="ui-small mk-ok" role="status">Solved at {formatMs(session.solved[p.slug])}.</p>}
          </section>
        </div>
      ))}
    </>
  );
}

/* --------------------------------- review --------------------------------- */

function Review({ session, problems, onAgain }) {
  const sum = summarize(session, Date.now());
  return (
    <>
      <div className="mk-stats">
        <Stat value={`${sum.solvedCount} of ${session.slugs.length}`} label="Problems solved" />
        <Stat value={formatMs(sum.usedMs)} label={`Time used of ${LENGTHS[session.length].minutes}:00`} />
        <Stat value={DIVISIONS[session.division].name} label={LENGTHS[session.length].name} />
      </div>
      <Section title="Problem by problem">
        <ol className="mk-rev">
          {sum.problems.map((r, i) => {
            const p = problems.find((x) => x.slug === r.slug);
            return (
              <li key={r.slug}>
                <Card>
                  <div className="mk-rev__h">
                    <h3 className="ui-heading">{String.fromCharCode(65 + i)}. {p?.title ?? r.slug}</h3>
                    <Pill tone={r.solved ? 'live' : 'need'}>{r.solved ? `Solved at ${formatMs(r.ms)}` : 'Not solved'}</Pill>
                  </div>
                  {r.solved ? (
                    <Editorials slug={r.slug} refreshKey={1} />
                  ) : (
                    <p className="ui-small">The editorial opens once you have solved the problem. <Link className="pt-link" to={`/p/${r.slug}`}>Keep working on it</Link> with no clock.</p>
                  )}
                </Card>
              </li>
            );
          })}
        </ol>
      </Section>
      <div className="mk-again"><Button variant="primary" onClick={onAgain}>Run another mock</Button> <Button variant="ghost" to="/practice">Back to Practice</Button></div>
    </>
  );
}

/* ---------------------------------- page ---------------------------------- */

export default function MockUsaco() {
  const { user, loading } = useUser();
  const [session, setSession] = useState(load);
  const [problems, setProblems] = useState(null);
  const [error, setError] = useState('');

  // Resuming after a refresh: fetch the saved problem set again.
  useEffect(() => {
    if (!session || problems) return;
    Promise.all(session.slugs.map((s) => api.get(`/problems/${encodeURIComponent(s)}`)))
      .then((p) => {
        setProblems(p);
        warmUp();
      })
      .catch((e) => setError(e.message));
  }, [session, problems]);

  const update = (s) => {
    store(s);
    setSession(s);
  };
  const start = (s, picked) => {
    setProblems(picked);
    update(s);
  };
  const solve = (slug) => {
    const now = Date.now();
    const next = applySolve(session, slug, now);
    if (next === session) return;
    update(next);
    // Same two saves as the problem page: the board rung, then the time (which unlocks the editorial).
    api.post('/board/solve', { slug, passed: true }).catch(() => {});
    api.post(`/problems/${encodeURIComponent(slug)}/solve`, { ms: Math.max(1000, next.solved[slug]) }).catch(() => {});
  };
  const end = () => update(finish(session, Date.now()));
  const again = () => {
    store(null);
    setSession(null);
    setProblems(null);
  };

  const over = session && isOver(session, Date.now());
  let body;
  if (loading) body = <SkeletonList rows={3} label="Loading" />;
  else if (!user) body = <Card><p>Sign in to run a mock contest, so your solves and editorials are saved. <Link className="pt-link" to="/signin">Sign in</Link></p></Card>;
  else if (!session) body = <Setup onStart={start} error={error} />;
  else if (error && !problems) body = <ErrorState onRetry={() => { setError(''); }}>{error}</ErrorState>;
  else if (!problems) body = <SkeletonList rows={3} label="Loading your problems" />;
  else if (over) body = <Review session={session} problems={problems} onAgain={again} />;
  else body = <Live session={session} problems={problems} onSolve={solve} onFinish={end} />;

  return (
    <div className="ui-page mk">
      <PageHeader title="Mock USACO" subtitle="Three problems, a real clock, and a review at the end." actions={<Button variant="ghost" to="/practice">Practice</Button>} />
      {body}
    </div>
  );
}
