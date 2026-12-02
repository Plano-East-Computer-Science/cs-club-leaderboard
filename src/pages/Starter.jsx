import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Clock } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import { useUser } from '../lib/useUser.js';
import { starterBySlug } from '../lib/starters.js';
import { ENTRY } from '../../shared/workspace.js';
import { Button, Card, EmptyState, PageHeader, Pill, Section } from '../ui';
import './build.css';

/** One starter as a guided project: the steps up front, then a workspace opened with the first file in it. */
export default function Starter() {
  const { slug } = useParams();
  const s = starterBySlug(slug);
  const { user, loading } = useUser();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!s) {
    return <div className="ui-page"><EmptyState action={<Button to="/build">Back to Build</Button>}>No such starter.</EmptyState></div>;
  }
  const links = [...(s.repo ? [s.repo] : []), ...(s.links ?? [])];

  // Makes a workspace of the right kind and swaps the club's first file in for the generic one.
  const open = async () => {
    setBusy(true);
    setError('');
    try {
      const { id } = await api.post('/workspaces', { kind: s.workspace, title: s.name });
      const entry = ENTRY[s.workspace];
      const files = [{ path: entry, content: s.file.code }];
      await api.put(`/workspaces/${id}`, { files, deleted: s.workspace === 'python' ? ['helpers.py'] : [] });
      nav(`/workspace/${id}`);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <div className="ui-page bd">
      <PageHeader title={s.name} subtitle={s.blurb} actions={<Pill icon={Clock}>{s.time.replace('about ', '')}</Pill>} />
      <div className="bd-st">
        <Section title="The steps">
          <Card>
            <ol className="bd-ststeps">{s.steps.map((t) => <li key={t}><span>{t}</span></li>)}</ol>
          </Card>
          <p className="ui-small" style={{ marginTop: 16 }}>
            When you have something running, <Link to="/build" style={{ textDecoration: 'underline' }}>share it on Build</Link> and post a devlog if a cycle is open.
          </p>
        </Section>
        <div className="bd-side">
          {s.workspace && s.file && (
            <Card>
              <h2 className="ui-heading">Work on it here</h2>
              <p className="ui-small" style={{ margin: '6px 0 12px' }}>Opens your own workspace with {s.file.name} already in it. It runs in the browser and saves to your account.</p>
              {!loading && !user ? <Button variant="primary" to="/signin">Sign in to open it</Button> : <Button variant="primary" onClick={open} disabled={busy || loading}>{busy ? 'Opening' : 'Open in workspace'}</Button>}
              {error && <p className="ui-field__e" role="alert">{error}</p>}
            </Card>
          )}
          {links.length > 0 && (
            <Card>
              <h2 className="ui-heading">Get the code</h2>
              <div style={{ display: 'grid', gap: 8, margin: '10px 0' }}>
                {links.map((l) => <Button key={l.url} href={l.url} variant="secondary">{l.label}</Button>)}
              </div>
              <p className="ui-small">If GitHub is blocked on school wifi, use the <Link to="/gateway" style={{ textDecoration: 'underline' }}>gateway</Link> during meetings.</p>
            </Card>
          )}
          {s.file && (
            <Card>
              <h2 className="ui-heading">{s.file.name}</h2>
              <pre className="bd-code" tabIndex={0}><code>{s.file.code}</code></pre>
            </Card>
          )}
          {!s.file && links.length === 0 && <Card><p className="ui-small">Follow the steps. There is no starter code for this one.</p></Card>}
        </div>
      </div>
    </div>
  );
}
