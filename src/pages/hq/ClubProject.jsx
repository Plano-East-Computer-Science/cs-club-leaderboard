/**
 * HQ Settings, Club project: the one GitHub repo (owner/repo) whose open
 * "good first issue" issues Build lists. The Worker validates and caches.
 */
import { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
import { Button, Field, Section } from '../../ui/index.js';
import '../g1-home.css';

export default function ClubProject({ say }) {
  const [info, setInfo] = useState(null);
  const [repo, setRepo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/admin/hub/club-repo').then((d) => { setInfo(d); setRepo(d.repo); }).catch((e) => say(e.message, 'bad'));
  }, [say]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const d = await api.put('/admin/hub/club-repo', { repo });
      setRepo(d.repo);
      setInfo({ repo: d.repo, error: d.error });
      say(d.error ? `Saved, but GitHub said: ${d.error}` : d.repo ? 'Saved. Build now lists its issues.' : 'Cleared. Build shows no club project.', d.error ? 'bad' : 'ok');
    } catch (err) {
      say(err.message, 'bad');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Club project">
      <p className="ui-small">The club's own open-source repo. Build lists its open issues labelled good first issue, so new members have a real place to start. Leave blank to show nothing.</p>
      <form className="hq-cp" onSubmit={save}>
        <Field label="GitHub repository" value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="owner/repo" maxLength={160} spellCheck="false" autoComplete="off"
          helper={info?.error ? `Last lookup failed: ${info.error}` : info?.count != null ? `${info.count} open good first issue${info.count === 1 ? '' : 's'} found. Refreshed every hour.` : undefined} />
        <Button type="submit" variant="primary" disabled={busy || !info}>Save</Button>
      </form>
    </Section>
  );
}
