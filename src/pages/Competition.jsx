/**
 * One club competition (E4): what it is, who is signed up, and what to
 * practice first. Officers set the prep plan and enter results from HQ, not here.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useUser } from '../lib/useUser.js';
import { formatDate, daysUntil } from '../lib/format.js';
import { Button, ErrorState, PageHeader, SkeletonList, Stat } from '../ui/index.js';
import { Result } from './Competitions.jsx';
import './compete.css';

const ord = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th')}`;

export default function Competition() {
  const { id } = useParams();
  const { user } = useUser();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get(`/competitions/${id}`).then(setD).catch((e) => setError(e.message)), [id]);
  useEffect(() => { load(); }, [load, user?.id]);

  if (error && !d) return <div className="cp"><ErrorState onRetry={load}>{error}</ErrorState><Button to="/competitions" variant="ghost">All competitions</Button></div>;
  if (!d) return <div className="cp"><SkeletonList rows={4} label="Loading competition" /></div>;

  const { competition: c, roster, prep } = d;
  const past = c.status === 'past';
  const days = c.event_date ? daysUntil(c.event_date) : null;

  const toggle = async () => {
    setBusy(true);
    setError('');
    try {
      await (roster.mine ? api.del(`/competitions/${id}/roster`) : api.post(`/competitions/${id}/roster`));
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cp">
      <PageHeader
        title={c.name}
        subtitle={c.description}
        actions={<Button to="/competitions" variant="ghost">All competitions</Button>}
      />
      <div className="cp-facts">
        <Stat value={c.event_date ? formatDate(c.event_date) : 'Not set'} label="date" />
        {past ? (
          <div className="ui-stat"><span className="ui-stat__v" style={{ fontSize: 20 }}>{c.result ? <Result result={c.result} /> : 'Posted'}</span><span className="ui-stat__l">result</span></div>
        ) : (
          <Stat value={days == null ? 'n/a' : days < 0 ? 'Passed' : `${days} days`} label="countdown" />
        )}
        <Stat value={roster.count} label="signed up" />
      </div>
      {error && <p role="alert" style={{ color: 'var(--need)' }}>{error}</p>}

      <div className="cp-two">
        <section className="cp-card" aria-labelledby="cp-roster">
          <h2 id="cp-roster">Roster</h2>
          {!d.signedIn ? (
            <p className="cp-sub"><Link className="cp-link" to="/signin">Sign in</Link> to join the roster and see who else is on it.</p>
          ) : (
            <>
              <ul className="cp-roster" aria-label="Roster">
                {roster.members.map((m, i) => (
                  <li key={i}>
                    <span>{m.name}</span>
                    {past && m.placement ? <b>{ord(m.placement)} place</b> : past && !m.participated ? <em>did not go</em> : null}
                  </li>
                ))}
                {!roster.members.length && <li><em>Nobody yet. Be first.</em></li>}
              </ul>
              {!past && (
                <Button variant={roster.mine ? 'secondary' : 'primary'} disabled={busy} aria-pressed={roster.mine} onClick={toggle}>
                  {roster.mine ? 'Leave the roster' : 'Join the roster'}
                </Button>
              )}
              {past && <p className="cp-note">The roster is closed. Points for taking part and placing are on the standings.</p>}
            </>
          )}
        </section>

        <section className="cp-card" aria-labelledby="cp-prep">
          <h2 id="cp-prep">What to practice</h2>
          {!prep.rungs.length && !prep.problems.length ? (
            <p className="cp-sub">The officers have not posted a plan yet.</p>
          ) : (
            <>
              {prep.rungs.length > 0 && (
                <>
                  <h3 className="ui-heading">Arena rungs</h3>
                  <ol className="cp-list">
                    {prep.rungs.map((r) => (
                      <li key={r.id} className={r.done ? 'done' : ''}>
                        {r.url.startsWith('/') ? <Link to={r.url}>{r.title}</Link> : <a href={r.url} target="_blank" rel="noreferrer noopener">{r.title}</a>}
                        <span className="cp-note"> {r.track}, {r.tier}{r.done ? ', done' : ''}</span>
                      </li>
                    ))}
                  </ol>
                </>
              )}
              {prep.problems.length > 0 && (
                <>
                  <h3 className="ui-heading">Practice problems</h3>
                  <ol className="cp-list">
                    {prep.problems.map((p) => (
                      <li key={p.id}>
                        <Link to={`/p/${p.slug}`}>{p.title}</Link>
                        <span className="cp-note"> difficulty {p.difficulty} of 5</span>
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </>
          )}
        </section>
      </div>
      {c.url && <p><a className="cp-link" href={c.url} target="_blank" rel="noreferrer noopener">Official page</a></p>}
    </div>
  );
}
