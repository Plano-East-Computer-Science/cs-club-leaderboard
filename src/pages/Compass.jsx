/**
 * The onboarding compass (E1): six questions, one at a time, then the path
 * they lead to and the first three things to do. Retake any time.
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useUser } from '../lib/useUser.js';
import { Button, Card, EmptyState, SkeletonList } from '../ui/index.js';
import './compass.css';
import { QUESTIONS, PATHS } from '../../shared/compass.js';

export default function Compass() {
  const { user, loading } = useUser();
  const nav = useNavigate();
  const [answers, setAnswers] = useState({});
  const [i, setI] = useState(0);
  const [path, setPath] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // Retaking starts from the last answers.
  useEffect(() => {
    if (user) api.get('/me/compass').then((r) => r.answers && setAnswers(r.answers)).catch(() => {});
  }, [user]);

  if (loading) return <div className="ui-page cp"><SkeletonList label="Loading the compass" /></div>;
  if (!user)
    return (
      <div className="ui-page cp">
        <EmptyState action={<Button variant="primary" to="/signin">Sign in</Button>}>
          The compass picks a path for you and shapes your Today page. Sign in to take it.
        </EmptyState>
      </div>
    );

  if (path) return <Result path={path} />;

  const q = QUESTIONS[i];
  const val = answers[q.id];
  const picked = q.multi ? (Array.isArray(val) ? val : []) : val;
  const ready = q.multi ? picked.length > 0 : Boolean(picked);
  const last = i === QUESTIONS.length - 1;

  const choose = (v) => {
    setErr('');
    if (!q.multi) return setAnswers((a) => ({ ...a, [q.id]: v }));
    // "Not sure" and a real pick do not go together.
    const cur = picked.filter((x) => (v === 'unsure' ? false : x !== 'unsure'));
    setAnswers((a) => ({ ...a, [q.id]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] }));
  };

  const next = async (e) => {
    e.preventDefault();
    if (!ready) return;
    if (!last) return setI(i + 1);
    setBusy(true);
    try {
      const r = await api.put('/me/compass', { answers });
      setPath(r.path);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const skip = async () => {
    await api.post('/me/compass/skip').catch(() => {});
    nav('/');
  };

  return (
    <div className="ui-page cp">
      <div className="cp-bar" role="progressbar" aria-label="Compass progress" aria-valuemin={1} aria-valuemax={QUESTIONS.length} aria-valuenow={i + 1} aria-valuetext={`Question ${i + 1} of ${QUESTIONS.length}`}>
        {QUESTIONS.map((x, k) => <i key={x.id} className={k <= i ? 'on' : undefined} />)}
      </div>
      <p className="cp-step">Question {i + 1} of {QUESTIONS.length}</p>
      <form onSubmit={next}>
        <fieldset className="cp-q">
          <legend><h1 className="ui-display-l">{q.q}</h1></legend>
          {q.hint && <p className="cp-hint">{q.hint}</p>}
          <div className="cp-opts" role={q.multi ? 'group' : 'radiogroup'} aria-label={q.q}>
            {q.options.map(([v, label]) => {
              const on = q.multi ? picked.includes(v) : picked === v;
              return (
                <label key={v} className={on ? 'on' : undefined}>
                  <input type={q.multi ? 'checkbox' : 'radio'} name={q.id} value={v} checked={on} onChange={() => choose(v)} />
                  <span className={q.multi ? 'cp-mark cp-mark--box' : 'cp-mark'} aria-hidden="true" />
                  <span>{label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        {err && <p className="cp-err" role="alert">{err}</p>}
        <div className="cp-nav">
          <Button type="submit" variant="primary" disabled={!ready || busy}>{last ? 'See my path' : 'Next'}</Button>
          {i > 0 && <Button onClick={() => setI(i - 1)}>Back</Button>}
          <Button variant="ghost" className="cp-skip" onClick={skip}>Skip for now</Button>
        </div>
      </form>
    </div>
  );
}

function Result({ path }) {
  const p = PATHS[path];
  return (
    <div className="ui-page cp">
      <h1 className="ui-display-l">Your path: <span className="cp-path">{p.name}</span></h1>
      <p className="cp-about">{p.about}</p>
      <h2 className="ui-title">Start with these three</h2>
      <ol className="cp-first">
        {p.first.map((f) => (
          <li key={f.title}><Card as="div" to={f.to}>{f.title}</Card></li>
        ))}
      </ol>
      <p className="cp-about">Have a goal in mind, like USACO Silver or a first internship? <Link to="/pathways">Pick a pathway</Link> and Today will show its next step.</p>
      <div className="cp-nav">
        <Button variant="primary" to="/">Go to Today</Button>
        <Button variant="ghost" onClick={() => location.reload()}>Retake it</Button>
      </div>
    </div>
  );
}
