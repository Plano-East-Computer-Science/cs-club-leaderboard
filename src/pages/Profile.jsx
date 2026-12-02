/**
 * One profile per member, at /me (yours, with the private bits), /student/:id
 * (a points record) and /u/:id (a portfolio). Tabs: Overview, Projects, Points.
 *
 * Students and users are different tables (users.student_id links them), so the
 * two halves load separately and either may be missing: a student with no
 * account has points but no projects; an account with no student row has
 * projects but no points. Privacy is the server's: /student/:id never carries a
 * grade and shows first names; /portfolio/:id is a 404 unless its owner made it
 * public, so a private portfolio looks like no portfolio to everyone else.
 */
import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Printer } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import { TIERS, tierIndex, tierProgress } from '../lib/tiers.js';
import { tierOf, TIER_NAMES } from '../../shared/standings.js';
import { pointLabel } from '../../shared/points.js';
import { formatDate, initials } from '../lib/format.js';
import { parseTs } from '../lib/season.js';
import RepoStats from '../components/RepoStats.jsx';
import { Mentoring, Resume, SeasonCard } from './SeasonCard.jsx';
import { Button, Card, EmptyState, ErrorState, Pill, SkeletonList, Stat, Tabs, useSession } from '../ui/index.js';
import './profile.css';

const TRACKS = {
  cp: 'Competitive programming', cyber: 'Cybersecurity', projects: 'Projects and tools', llm: 'LLMs and AI',
  data: 'Data analysis', labs: 'Labs', circuits: 'Circuits and hardware',
};
const KIND = { compete: 'Competed in', place: 'Placed in', ship: 'Shipped' };

/** Which of the two records to load first depends on the URL; the other id is read from it. */
export async function loadProfile({ mode, id, user }) {
  const get = (p) => api.get(p);
  const soft = (p) => get(p).catch(() => null);
  if (mode === 'student') {
    const stu = await get(`/student/${id}`);
    return { stu, pf: stu.portfolio_id ? await soft(`/portfolio/${stu.portfolio_id}`) : null };
  }
  if (mode === 'user') {
    const pf = await get(`/portfolio/${encodeURIComponent(id)}`);
    return { stu: pf.student_id ? await soft(`/student/${pf.student_id}`) : null, pf };
  }
  const [stu, pf] = await Promise.all([user.student_id ? soft(`/student/${user.student_id}`) : null, soft(`/portfolio/${user.id}`)]);
  return { stu, pf };
}

export default function Profile({ mode = 'student' }) {
  const params = useParams();
  const { user, loading } = useSession();
  const [state, setState] = useState({ data: null, error: null });
  const [stand, setStand] = useState(null);
  const id = params.id;
  const own = user && ((mode === 'student' && user.student_id != null && String(user.student_id) === id) || (mode === 'user' && String(user.id) === id));

  // A page about a minor is not for search engines.
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  const ready = mode !== 'me' || (!loading && user);
  const load = () => {
    setState({ data: null, error: null });
    loadProfile({ mode, id, user })
      .then((data) => setState({ data, error: null }))
      .catch((e) => setState({ data: null, error: e.message }));
  };
  useEffect(() => {
    if (ready && !own) load();
  }, [mode, id, ready, own, user?.id]);
  useEffect(() => {
    api.get('/standings').then(setStand).catch(() => {});
  }, [user?.id]);

  if (own) return <Navigate to="/me" replace />;
  if (mode === 'me' && loading) return <div className="ui-page"><SkeletonList rows={4} label="Loading your profile" /></div>;
  if (mode === 'me' && !user) {
    return (
      <div className="ui-page">
        <EmptyState action={<Button to="/signin" variant="primary">Sign in</Button>}>Sign in to see your profile.</EmptyState>
      </div>
    );
  }
  if (state.error) {
    return (
      <div className="ui-page">
        <ErrorState onRetry={load}>{state.error}</ErrorState>
        <p style={{ marginTop: 12 }}><Button to="/compete" variant="ghost">Back to standings</Button></p>
      </div>
    );
  }
  if (!state.data) return <div className="ui-page"><SkeletonList rows={4} label="Loading profile" /></div>;

  const { stu, pf } = state.data;
  const isMe = mode === 'me';
  const name = (isMe && user.name) || stu?.name || pf?.name || 'Member';
  const tab = new URLSearchParams(location.search).get('tab');

  return (
    <div className="ui-page pf2">
      <Header name={name} stu={stu} pf={pf} stand={stand} canPrint={isMe || Boolean(pf?.owner)} />
      <Resume name={name} stu={stu} pf={pf} rankName={stu ? TIERS[tierIndex(stu.peak)].name : pf?.rank} tracks={TRACKS} />
      <Tabs
        label="Profile"
        defaultValue={['overview', 'projects', 'points'].includes(tab) ? tab : 'overview'}
        items={[
          { value: 'overview', label: 'Overview', content: <Overview stu={stu} pf={pf} stand={stand} isMe={isMe} /> },
          { value: 'projects', label: 'Projects', content: <Projects pf={pf} isMe={isMe} /> },
          { value: 'points', label: 'Points', content: <Points stu={stu} /> },
        ]}
      />
    </div>
  );
}

/* --------------------------------- header --------------------------------- */

function Header({ name, stu, pf, stand, canPrint }) {
  const t = stu ? TIERS[tierIndex(stu.peak)] : null;
  const st = seasonTier(stu, stand);
  return (
    <header className="pf2-head">
      <span className="pf2-av" style={{ '--c': t?.color }} aria-hidden="true">{initials(name)}</span>
      <div>
        <h1 className="ui-display-l">{name}</h1>
        <p className="pf2-pills">
          {t && <Pill tone="gold">{t.name}</Pill>}
          {st && <Pill>{st}</Pill>}
          {stu?.squad && <Pill>{`Squad ${stu.squad.name}`}</Pill>}
          {(stu?.joined_at || pf?.since) && <span className="pf2-since">Member since {formatDate(stu?.joined_at ?? pf.since)}</span>}
        </p>
        {canPrint && <Button className="no-print" variant="ghost" icon={Printer} onClick={() => window.print()}>Print or save as PDF</Button>}
      </div>
    </header>
  );
}

/** "Gold tier" from the season points and the club's tier thresholds, or null. */
function seasonTier(stu, stand) {
  if (!stu || !stand?.tiers) return null;
  const i = tierOf(stu.points, stand.tiers);
  return i >= 0 ? `${TIER_NAMES[i]} tier this season` : null;
}

/* -------------------------------- overview -------------------------------- */

function Overview({ stu, pf, stand, isMe }) {
  const ti = stu ? tierIndex(stu.peak) : 0;
  const nx = stu ? TIERS[ti + 1] : null;
  const badges = stu?.badges ?? [];
  const quest = pf?.badges ?? [];
  const mine = isMe ? stand?.me : null;
  return (
    <div className="pf2-stack">
      {stu ? (
        <div className="pf2-stats">
          <Stat value={stu.points} label="season points" />
          <Stat value={`#${stu.place}`} label={`of ${stu.total_students}`} />
          <Stat value={stu.lifetime} label="all time" />
          {pf && <Stat value={pf.streak || 0} label="day streak" />}
          {pf && <Stat value={pf.meetings} label={pf.meetings === 1 ? 'meeting' : 'meetings'} />}
        </div>
      ) : (
        <p className="pf2-note">No points record yet. Points start with the first meeting.</p>
      )}

      {stu && (
        <section className="pf2-rank" aria-label="Rank">
          <div className="pf2-rank-t"><b style={{ color: TIERS[ti].color }}>{TIERS[ti].name}</b><span>{nx ? `${nx.min - stu.peak} points to ${nx.name}` : 'Top rank'}</span></div>
          <div className="pf2-bar" role="img" aria-label={`Progress to the next rank, ${Math.round(tierProgress(stu.peak) * 100)} percent`}>
            <i style={{ width: `${Math.round(tierProgress(stu.peak) * 100)}%`, background: TIERS[ti].color }} />
          </div>
          <p className="pf2-note">Rank counts every point you have ever earned and never goes down.</p>
        </section>
      )}

      {isMe && <SeasonCard />}

      {mine && (
        <section className="pf2-private" aria-label="Only you can see this">
          <b>This season</b>
          <p>
            {mine.nextTier ? `${mine.nextTier.gap} points to ${TIER_NAMES[mine.nextTier.index]}. ` : 'Top tier reached. '}
            {mine.tickets ? `You hold ${mine.tickets} raffle tickets.` : `Reach ${stand.tiers[0]} points to enter the raffle.`}{' '}
            <Link to="/compete">See the standings</Link>
          </p>
        </section>
      )}

      {(badges.length > 0 || quest.length > 0) && (
        <section aria-labelledby="pf2-badges">
          <h2 id="pf2-badges" className="ui-title">Badges</h2>
          <ul className="pf2-badges">
            {badges.map((b) => <li key={b.id} title={b.description}><Pill tone="gold">{b.name}</Pill></li>)}
            {quest.map((b) => <li key={b}><Pill>{b}</Pill></li>)}
          </ul>
        </section>
      )}

      {isMe && <Mentoring />}

      {pf?.signoffs?.length > 0 && (
        <section aria-labelledby="pf2-sign">
          <h2 id="pf2-sign" className="ui-title">From the officers</h2>
          <ul className="pf2-list">
            {pf.signoffs.map((g) => (
              <li key={g.id}>
                <p>{g.line}</p>
                <small>Signed {g.by}, {formatDate(g.date)}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* -------------------------------- projects -------------------------------- */

function Projects({ pf, isMe }) {
  const [pub, setPub] = useState(pf?.public);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const setPublic = async (on) => {
    setBusy(true);
    setErr('');
    try {
      await api.put('/me/portfolio', { public: on });
      setPub(on);
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  if (!pf) return <EmptyState>No public projects.</EmptyState>;
  const owner = isMe || pf.owner;
  return (
    <div className="pf2-stack">
      {owner && (
        <div className="pf2-private no-print">
          <p>
            {pub
              ? 'Anyone with this link can see Projects. It shows your first name unless you chose to show your full name, and never your email or grade.'
              : 'Only you can see Projects. Make it public to share the link on an application.'}
          </p>
          <div className="pf2-actions">
            <Button disabled={busy} onClick={() => setPublic(!pub)}>{pub ? 'Make private' : 'Make public'}</Button>
          </div>
          {err && <p role="alert" style={{ color: 'var(--need)' }}>{err}</p>}
        </div>
      )}

      {pf.results?.length > 0 && (
        <section aria-labelledby="pf2-res">
          <h2 id="pf2-res" className="ui-title">Competitions and shipped work</h2>
          <ul className="pf2-list">
            {pf.results.map((r, i) => (
              <li key={i} className="pf2-row">
                <span><b>{KIND[r.kind] ?? r.kind}</b> {r.title}{r.place ? ` (place ${r.place})` : ''}</span>
                <small>{r.date ? formatDate(r.date) : ''}</small>
              </li>
            ))}
          </ul>
          <p className="pf2-note">Each line was approved by a club officer.</p>
        </section>
      )}

      <section aria-labelledby="pf2-proj">
        <h2 id="pf2-proj" className="ui-title">Projects</h2>
        {pf.projects?.length ? (
          <ul className="pf2-cards">
            {pf.projects.map((p) => (
              <li key={p.id}>
                <Card>
                  <h3 className="ui-heading">{p.title}</h3>
                  <p className="pf2-note">{TRACKS[p.track] ?? p.track}</p>
                  {p.description && <p className="ui-small">{p.description}</p>}
                  <p className="pf2-links">
                    {p.repo_url && <a href={p.repo_url} target="_blank" rel="noreferrer noopener">Code</a>}
                    {p.demo_url && <a href={p.demo_url} target="_blank" rel="noreferrer noopener">Demo</a>}
                  </p>
                  <RepoStats stats={p.stats} />
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pf2-note">No projects shared yet.</p>
        )}
      </section>

      {pf.artifacts?.length > 0 && (
        <section aria-labelledby="pf2-art">
          <h2 id="pf2-art" className="ui-title">Shown at meetings</h2>
          <ul className="pf2-list">
            {pf.artifacts.map((a) => (
              <li key={a.id}>
                <p><b>{a.line}</b>{a.shown ? ' (on the projector)' : ''}</p>
                <small>
                  {a.url ? <a href={a.url} target="_blank" rel="noreferrer noopener">{a.url}</a> : a.result}
                  {' '}{a.meeting || 'Meeting'}{a.kudos > 0 && `, ${a.kudos} kudos`}
                </small>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="pf2-course">
        <h2 id="pf2-course" className="ui-title">Courses</h2>
        {pf.courses?.length ? (
          <ul className="pf2-list">
            {pf.courses.map((c) => (
              <li key={c.slug} className="pf2-row">
                <span><b>{c.title}</b> <small>{TRACKS[c.track] ?? c.track}</small></span>
                <small>{c.complete ? 'Completed' : `${c.passed} of ${c.steps} steps`}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pf2-note">No courses started yet.</p>
        )}
      </section>
    </div>
  );
}

/* --------------------------------- points --------------------------------- */

function Points({ stu }) {
  if (!stu) return <EmptyState>No points record for this member.</EmptyState>;
  const asc = [...stu.events].sort((a, b) => parseTs(a.created_at) - parseTs(b.created_at) || a.id - b.id);
  let run = 0;
  const total = new Map(asc.map((e) => [e.id, (run += e.delta)]));
  const rows = [...asc].reverse();
  if (!rows.length) return <EmptyState>No points awarded yet. Show up to a meeting and that changes.</EmptyState>;
  return (
    <div className="pf2-tw">
      <table className="pf2-table">
        <caption className="sr-only">Points record, newest first</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Reason</th><th scope="col">Points</th><th scope="col">Total</th></tr></thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id}>
              <td>{formatDate((e.created_at || '').slice(0, 10))}</td>
              <td>{e.reason ? pointLabel(e.reason) : 'No reason recorded'}</td>
              <td className={e.delta < 0 ? 'neg' : 'pos'}>{e.delta > 0 ? '+' : ''}{e.delta}</td>
              <td>{total.get(e.id)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
