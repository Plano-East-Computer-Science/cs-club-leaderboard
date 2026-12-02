/**
 * The Build gallery: member projects as cards (screenshot, or a cover made
 * from the title and track colour), a share/edit dialog, and the ship
 * checklist a maker sees on their own projects. Checklist rules live in
 * shared/ship.js so the tests cover them.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, Circle, Hammer, Plus, ArrowUpRight, GithubLogo } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import { useUser } from '../lib/useUser.js';
import { shipChecklist, coverSeed, WRITEUP_MIN } from '../../shared/ship.js';
import { Button, Card, Dialog, EmptyState, ErrorState, Field, Pill, Section, SkeletonList, TrackChip, trackClass, cx } from '../ui';
import RepoStats from '../components/RepoStats.jsx';
import { TRACKS } from './Projects.jsx';

export function Cover({ p }) {
  const [broken, setBroken] = useState(false);
  const { angle, glyph } = coverSeed(p.title);
  if (p.screenshot_url && !broken) {
    return (
      <div className="bd-cover">
        <img src={p.screenshot_url} alt={`Screenshot of ${p.title}`} loading="lazy" decoding="async" onError={() => setBroken(true)} />
      </div>
    );
  }
  return (
    <div className="bd-cover bd-cover--gen" style={{ '--a': `${angle}deg` }} aria-hidden="true">
      <span>{glyph}</span>
    </div>
  );
}

function ShipList({ p, onFinish }) {
  const c = shipChecklist(p);
  if (c.shipped) return <p className="bd-shipped"><CheckCircle size={18} weight="fill" aria-hidden="true" /> Shipped</p>;
  return (
    <div className="bd-ship">
      <p className="bd-ship__h">
        <span>{c.done} of {c.total} to ship</span>
        <span className="bd-bar" aria-hidden="true">{c.items.map((i) => <i key={i.key} className={i.done ? 'on' : undefined} />)}</span>
      </p>
      <ul>
        {c.items.map((i) => (
          <li key={i.key} className={i.done ? 'done' : undefined}>
            {i.done ? <CheckCircle size={16} weight="fill" aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}
            {i.label}<span className="sr-only">{i.done ? ', done' : ', missing'}</span>
          </li>
        ))}
      </ul>
      <Button size="sm" onClick={onFinish}>Fill in what is missing</Button>
    </div>
  );
}

function ProjectTile({ p, mine, onEdit }) {
  const shipped = shipChecklist(p).shipped;
  return (
    <Card track={p.track} className="bd-card">
      <Cover p={p} />
      <div className="bd-card__b">
        <div className="bd-card__top">
          <TrackChip track={p.track} />
          {shipped && !mine && <Pill tone="gold">Shipped</Pill>}
        </div>
        <h3 className="ui-heading">{p.title}</h3>
        {p.description && <p className="ui-small ui-clamp2">{p.description}</p>}
        <RepoStats stats={p.stats} />
        <p className="ui-small bd-by">by <Link to={`/u/${p.user_id}`}>{p.author}</Link></p>
        {(p.repo_url || p.demo_url) && (
          <p className="bd-links">
            {p.demo_url && <Button size="sm" href={p.demo_url} iconRight={ArrowUpRight}>Live</Button>}
            {p.repo_url && <Button size="sm" variant="ghost" href={p.repo_url} icon={GithubLogo}>Repo</Button>}
          </p>
        )}
        {mine && <ShipList p={p} onFinish={() => onEdit(p)} />}
        {mine && <Button size="sm" variant="ghost" onClick={() => onEdit(p)} className="bd-edit">Edit project</Button>}
      </div>
    </Card>
  );
}

const blank = { title: '', description: '', track: 'projects', repo_url: '', demo_url: '', screenshot_url: '', writeup: '' };
const isHttps = (s) => { try { return new URL(s).protocol === 'https:'; } catch { return false; } };

/** Create (project null) or edit. Links are optional here; the checklist says what is still missing. */
function ProjectDialog({ project, open, onClose, onSaved }) {
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) { setF(project ? { ...blank, ...Object.fromEntries(Object.keys(blank).map((k) => [k, project[k] ?? blank[k]])) } : blank); setErrors({}); }
  }, [open, project]);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (f.title.trim().length < 3) errs.title = 'Give it a title.';
    for (const k of ['repo_url', 'demo_url', 'screenshot_url']) if (f[k].trim() && !isHttps(f[k].trim())) errs[k] = 'Must be an https:// link.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()]));
      if (project) await api.patch(`/projects/${project.id}`, body);
      else await api.post('/projects', body);
      onSaved();
      onClose();
    } catch (err) {
      setErrors({ form: err.status === 401 ? 'Your session ended. Sign in again.' : err.message });
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!window.confirm('Delete this project? This cannot be undone.')) return;
    try { await api.del(`/projects/${project.id}`); onSaved(); onClose(); } catch (err) { setErrors({ form: err.message }); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={project ? 'Edit project' : 'Share a project'} description="Only the title is needed to start. Add the rest to ship it.">
      <form onSubmit={submit} className="bd-form" noValidate>
        <Field label="Title" value={f.title} maxLength={80} onChange={set('title')} error={errors.title} />
        <Field label="One-line pitch" value={f.description} maxLength={140} onChange={set('description')} helper="What it does, in a sentence." />
        <Field as="select" label="Track" value={f.track} onChange={set('track')}>
          {Object.entries(TRACKS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Field>
        <Field label="Repository link" type="url" placeholder="https://github.com/you/thing" value={f.repo_url} onChange={set('repo_url')} error={errors.repo_url} />
        <Field label="Live demo link" type="url" placeholder="https://" value={f.demo_url} onChange={set('demo_url')} error={errors.demo_url} />
        <Field label="Screenshot link" type="url" placeholder="https://link-to-an-image.png" value={f.screenshot_url} onChange={set('screenshot_url')} error={errors.screenshot_url} helper="A direct link to an image of it running." />
        <Field as="textarea" rows={4} label="Write-up" value={f.writeup} maxLength={1200} onChange={set('writeup')} helper={`One paragraph: what you made, how, what you learned. ${f.writeup.trim().length}/${WRITEUP_MIN} characters to count.`} />
        {errors.form && <p className="ui-field__e" role="alert">{errors.form}</p>}
        <div className="bd-form__a">
          <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving' : project ? 'Save' : 'Post project'}</Button>
          <Button onClick={onClose}>Cancel</Button>
          {project && <Button variant="danger" onClick={remove} className="bd-form__del">Delete</Button>}
        </div>
      </form>
    </Dialog>
  );
}

export default function BuildGallery() {
  const { user, loading } = useUser();
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState('');
  const [track, setTrack] = useState('all');
  const [dlg, setDlg] = useState({ open: false, project: null });
  const load = useCallback(() => {
    setError('');
    api.get('/projects').then((d) => setProjects(d.projects)).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const share = user ? <Button icon={Plus} onClick={() => setDlg({ open: true, project: null })}>Share a project</Button> : <Button icon={Plus} to="/signin">Sign in to share</Button>;
  const tracks = projects ? [...new Set(projects.map((p) => p.track).filter(Boolean))] : [];
  const shown = projects ? projects.filter((p) => track === 'all' || p.track === track) : [];

  return (
    <Section title="What members have built" action={!loading && share} id="gallery">
      {tracks.length > 1 && (
        <div className="bd-filter" role="group" aria-label="Filter by track">
          {['all', ...tracks].map((t) => (
            <button key={t} type="button" aria-pressed={track === t} className={cx('bd-chip', t !== 'all' && trackClass(t))} onClick={() => setTrack(t)}>
              {t === 'all' ? 'All' : TRACKS[t] ?? t}
            </button>
          ))}
        </div>
      )}
      {error && <ErrorState onRetry={load}>{error}</ErrorState>}
      {!projects && !error && <SkeletonList rows={3} label="Loading projects" />}
      {projects && shown.length === 0 && (
        <EmptyState icon={Hammer} action={!loading && (user ? <Button variant="primary" onClick={() => setDlg({ open: true, project: null })}>Share the first project</Button> : <Button variant="primary" to="/signin">Sign in to share</Button>)}>
          {projects.length ? 'Nothing in this track yet.' : 'No projects here yet. The first one sets the bar, and a half-finished one counts.'}
        </EmptyState>
      )}
      {shown.length > 0 && (
        <div className="bd-grid">
          {shown.map((p) => <ProjectTile key={p.id} p={p} mine={user?.id === p.user_id} onEdit={(pr) => setDlg({ open: true, project: pr })} />)}
        </div>
      )}
      <ProjectDialog project={dlg.project} open={dlg.open} onClose={() => setDlg((d) => ({ ...d, open: false }))} onSaved={load} />
    </Section>
  );
}
