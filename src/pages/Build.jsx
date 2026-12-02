/**
 * Build door: a maker's workshop and gallery. Work first (BuildProjects), the
 * current cycle as a banner, starter templates as guided projects, past
 * cycles last. Code reviews and the ideas board are secondary links.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Lightbulb, Users, ListChecks, Code } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import TeamPosts from '../components/TeamPosts.jsx';
import BuildGallery from './BuildProjects.jsx';
import ClubProject from './ClubProject.jsx';
import { STARTERS } from '../lib/starters.js';
import { Button, Card, Dialog, ErrorState, Field, HowItWorks, PageHeader, Pill, Section, SkeletonList, Stat } from '../ui';
import './build.css';

const STATE_NOTE = {
  open: 'Entries and devlogs are open.',
  demo: 'Demo day. Teams show their work, then everyone votes.',
  closed: 'Closed.',
};

const dayOf = (v) => {
  const d = new Date(String(v).includes('T') ? v : `${String(v).replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};
const daysLeft = (iso) => (iso ? Math.ceil((Date.parse(`${iso}T23:59:59`) - Date.now()) / 86400000) : null);

export default function Build() {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api.get('/cycles').then(setD).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const cur = d?.current ?? null;
  const left = cur ? daysLeft(cur.cycle.demo_on) : null;
  const mine = cur?.entries.find((e) => e.id === cur.myEntryId) ?? null;

  return (
    <div className="ui-page bd">
      <PageHeader title="Build" subtitle="Make something real, put it here, show the club." />
      <nav className="bd-more" aria-label="More from Build">
        <Link to="/build/reviews"><ListChecks size={18} aria-hidden="true" />Code reviews</Link>
        <Link to="/ideas"><Lightbulb size={18} aria-hidden="true" />Ideas board</Link>
        <Link to="/workspace"><Code size={18} aria-hidden="true" />Your workspace</Link>
      </nav>

      {error && <ErrorState onRetry={load}>{error}</ErrorState>}
      {!d && !error && <SkeletonList rows={1} label="Loading the current cycle" />}
      {d && (cur ? <Banner cur={cur} left={left} d={d} reload={load} /> : (
        <p className="bd-quiet">No cycle is running right now. <Link to="/ideas">Suggest a theme</Link> and officers can open the next one.</p>
      ))}
      {cur && mine && <MyEntry cur={cur} entry={mine} d={d} reload={load} />}

      <BuildGallery />
      <ClubProject />

      {cur && cur.entries.length > 0 && (
        <Section title="Entries this cycle">
          <div className="bd-entries">
            {cur.entries.map((e) => <EntryCard key={e.id} e={e} cur={cur} d={d} reload={load} />)}
          </div>
        </Section>
      )}

      <Section title="Start from a template" id="templates">
        <div className="bd-tpl">
          {STARTERS.map((s) => (
            <Card key={s.slug} className="bd-t">
              <h3 className="ui-heading">{s.name}</h3>
              <p className="ui-small">You will make: {s.blurb.charAt(0).toLowerCase() + s.blurb.slice(1)}</p>
              <p className="bd-t__m"><Pill icon={Clock}>{s.time.replace('about ', '')}</Pill><span className="ui-small">{s.steps.length} steps</span></p>
              <details className="bd-steps">
                <summary>See the steps</summary>
                <ol>{s.steps.map((t) => <li key={t}>{t}</li>)}</ol>
              </details>
              <Button to={`/build/start/${s.slug}`} variant="secondary" className="bd-t__go">Start this one</Button>
            </Card>
          ))}
        </div>
      </Section>

      {cur && (
        <Section title="Looking for a team">
          <TeamPosts type="cycle" id={cur.cycle.id} />
        </Section>
      )}

      {d && d.past.length > 0 && (
        <Section title="Past cycles">
          <div className="bd-past">
            {d.past.map((p) => (
              <div key={p.cycle.id}>
                <h3 className="ui-heading">{p.cycle.title}</h3>
                <p className="ui-small">{p.entries} entries, {p.shipped} shipped.</p>
                {p.winners.length === 0 ? (
                  <p className="ui-small">No votes were cast.</p>
                ) : p.winners.map((w) => (
                  <p key={w.id} className="ui-small"><Pill tone="gold">Winner</Pill> {w.title}, by {w.team.map((t) => t.name).join(', ')}, {w.votes} {w.votes === 1 ? 'vote' : 'votes'}</p>
                ))}
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

function Banner({ cur, left, d, reload }) {
  const c = cur.cycle;
  const [open, setOpen] = useState(false);
  const canJoin = d.signedIn && c.status === 'open' && cur.myEntryId == null;
  const when = left == null ? 'No demo date yet' : left < 0 ? 'Demo date passed' : left === 0 ? 'Demo is today' : `${left} ${left === 1 ? 'day' : 'days'} to demo`;
  return (
    <Card track="build" className="bd-banner">
      <div className="bd-banner__t">
        <h2 className="ui-title">{c.title}</h2>
        <p className="ui-body">{c.theme}</p>
        <p className="ui-small">{STATE_NOTE[c.status]}{c.demo_on ? ` Demo ${dayOf(`${c.demo_on}T12:00:00`)}.` : ''}</p>
        {c.rubric && <HowItWorks label="How it is judged">{c.rubric}</HowItWorks>}
      </div>
      <div className="bd-banner__s">
        <Stat value={left == null ? '-' : Math.max(left, 0)} label={when} />
        <Stat value={cur.entries.length} label={cur.entries.length === 1 ? 'entry' : 'entries'} />
      </div>
      <div className="bd-banner__a">
        {!d.signedIn && <Button variant="primary" to="/signin">Sign in to pitch</Button>}
        {canJoin && <Button variant="primary" onClick={() => setOpen(true)}>Pitch your project</Button>}
        {d.signedIn && cur.myEntryId != null && <Pill tone="live">You are in</Pill>}
      </div>
      {canJoin && <PitchDialog open={open} onClose={() => setOpen(false)} cur={cur} d={d} reload={reload} />}
    </Card>
  );
}

function PitchDialog({ open, onClose, cur, d, reload }) {
  const c = cur.cycle;
  const [pitch, setPitch] = useState('');
  const [title, setTitle] = useState('');
  const [project, setProject] = useState('new');
  const [projects, setProjects] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (open) api.get('/projects').then((r) => setProjects(r.projects.filter((p) => p.user_id === d.me))).catch(() => {});
  }, [open, d.me]);
  const join = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.post(`/cycles/${c.id}/entries`, project === 'new' ? { pitch, title } : { pitch, project_id: Number(project) });
      await reload();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title="Pitch your project" description={`Entering ${c.title}. One line is enough.`}>
      <form onSubmit={join} className="bd-form">
        <Field label="Your pitch" maxLength={140} value={pitch} onChange={(e) => setPitch(e.target.value)} placeholder="A Discord bot that nags me about homework" required />
        <Field as="select" label="Project" value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="new">A new project</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </Field>
        {project === 'new' && <Field label="Project name" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} required />}
        {error && <p className="ui-field__e" role="alert">{error}</p>}
        <div className="bd-form__a">
          <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Entering' : "I'm in"}</Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}

function MyEntry({ cur, entry, d, reload }) {
  const c = cur.cycle;
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn) => {
    setError('');
    try { await fn(); await reload(); } catch (err) { setError(err.message); }
  };
  const post = async (e) => {
    e.preventDefault();
    setBusy(true);
    await run(async () => {
      await api.post(`/cycles/${c.id}/entries/${entry.id}/devlogs`, { text, url });
      setText('');
      setUrl('');
    });
    setBusy(false);
  };
  const open = c.status === 'open';
  return (
    <Section title="Your entry">
      <Card className="bd-mine">
        <h3 className="ui-heading">{entry.title}</h3>
        <p className="ui-small">{entry.pitch}</p>
        <div className="bd-team" aria-label="Team">
          {entry.team.map((m) => (
            <span key={m.id} className="bd-person">
              {m.name}
              {open && !entry.owner && m.id === d.me && <button type="button" aria-label="Leave this team" onClick={() => run(() => api.del(`/cycles/${c.id}/entries/${entry.id}/team/${m.id}`))}>leave</button>}
              {open && entry.owner && m.id !== d.me && <button type="button" aria-label={`Remove ${m.name}`} onClick={() => run(() => api.del(`/cycles/${c.id}/entries/${entry.id}/team/${m.id}`))}>remove</button>}
            </span>
          ))}
          <span className="ui-small">{entry.team.length} of {d.maxTeam} on the team</span>
        </div>
        {open && entry.team.length < d.maxTeam && <AddMember cycleId={c.id} entryId={entry.id} onAdded={reload} />}
        {open && entry.owner && (
          <p><Button size="sm" variant="ghost" onClick={() => window.confirm('Withdraw your entry? Devlogs go with it.') && run(() => api.del(`/cycles/${c.id}/entries/${entry.id}`))}>Withdraw entry</Button></p>
        )}
        <h4 className="ui-heading bd-sub">Devlog</h4>
        <form onSubmit={post} className="bd-form">
          <Field as="textarea" rows={2} maxLength={280} label="What did you get working today?" value={text} onChange={(e) => setText(e.target.value)} required />
          <Field type="url" label="Link or screenshot (optional)" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
          {error && <p className="ui-field__e" role="alert">{error}</p>}
          <div className="bd-form__a">
            <Button type="submit" disabled={busy || text.trim().length < 3}>{busy ? 'Posting' : 'Post'}</Button>
            <span className="ui-small">{text.length}/280</span>
          </div>
        </form>
        <Devlogs logs={entry.devlogs} />
      </Card>
    </Section>
  );
}

function AddMember({ cycleId, entryId, onAdded }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  const [error, setError] = useState('');
  const seq = useRef(0);
  useEffect(() => {
    const n = ++seq.current;
    if (q.trim().length < 2) { setFound([]); return undefined; }
    const t = setTimeout(() => api.get(`/members/search?q=${encodeURIComponent(q.trim())}`).then((r) => n === seq.current && setFound(r.members)).catch(() => {}), 200);
    return () => clearTimeout(t);
  }, [q]);
  const add = async (m) => {
    setError('');
    try {
      await api.post(`/cycles/${cycleId}/entries/${entryId}/team`, { user_id: m.id });
      setQ('');
      onAdded();
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <div className="bd-add">
      <Field label="Add a teammate" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members by name" autoComplete="off" error={error} />
      {found.length > 0 && (
        <ul className="bd-found">
          {found.map((m) => <li key={m.id}><button type="button" onClick={() => add(m)}>Add {m.name}</button></li>)}
        </ul>
      )}
    </div>
  );
}

function Devlogs({ logs }) {
  if (!logs.length) return <p className="ui-small">No devlogs yet. Post the first one.</p>;
  return (
    <ul className="bd-logs">
      {logs.map((l) => (
        <li key={l.id}>
          <span className="ui-small">{l.author}, {dayOf(l.at)}</span>
          <p className="ui-body">{l.text}</p>
          {l.url && <a href={l.url} target="_blank" rel="noreferrer noopener">link</a>}
        </li>
      ))}
    </ul>
  );
}

function EntryCard({ e, cur, d, reload }) {
  const demo = cur.cycle.status === 'demo';
  const [error, setError] = useState('');
  const voted = cur.myVote === e.id;
  const vote = async () => {
    setError('');
    try { await api.post(`/cycles/${cur.cycle.id}/vote`, { entry_id: e.id }); await reload(); } catch (err) { setError(err.message); }
  };
  return (
    <Card className="bd-entry">
      <h3 className="ui-heading">{e.title}</h3>
      <p className="ui-small">{e.pitch}</p>
      <p className="ui-small"><Users size={14} aria-hidden="true" /> {e.team.map((t) => t.name).join(', ')}, {e.devlog_count} {e.devlog_count === 1 ? 'devlog' : 'devlogs'}{e.demoed ? ', demoed' : ''}</p>
      {e.devlogs[0] && <p className="ui-small ui-clamp2">Latest: {e.devlogs[0].text}</p>}
      <div className="bd-links">
        {e.demo_url && <Button size="sm" href={e.demo_url}>Live</Button>}
        {e.repo_url && <Button size="sm" variant="ghost" href={e.repo_url}>Repo</Button>}
        {demo && d.signedIn && !e.mine && <Button size="sm" aria-pressed={voted} onClick={vote}>{voted ? 'Your vote' : 'Vote'}</Button>}
        {demo && e.mine && <span className="ui-small">your team</span>}
      </div>
      {error && <p className="ui-field__e" role="alert">{error}</p>}
    </Card>
  );
}
