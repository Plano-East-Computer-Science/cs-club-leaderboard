/**
 * Public showcase (F2): shipped projects from members with a public
 * portfolio, first names only. One grid, made to be shared with colleges and
 * parents, so no filters and no sign-in prompts.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, GithubLogo } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import RepoStats from '../components/RepoStats.jsx';
import { Button, Card, EmptyState, ErrorState, PageHeader, SkeletonList, TrackChip } from '../ui';
import { Cover } from './BuildProjects.jsx';
import './build.css';

export default function Showcase() {
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    setError('');
    api.get('/showcase').then((d) => setProjects(d.projects)).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  return (
    <div className="ui-page bd">
      <PageHeader title="Showcase" subtitle="Projects students at Plano East have built and shipped, each with its code and a live demo." />
      {error && <ErrorState onRetry={load}>{error}</ErrorState>}
      {!projects && !error && <SkeletonList rows={3} label="Loading projects" />}
      {projects && projects.length === 0 && <EmptyState>Nothing here yet. Projects appear once they are shipped and the maker makes their portfolio public.</EmptyState>}
      {projects && projects.length > 0 && (
        <div className="bd-grid">
          {projects.map((p) => (
            <Card key={p.id} track={p.track} className="bd-card">
              <Cover p={p} />
              <div className="bd-card__b">
                <TrackChip track={p.track} />
                <h2 className="ui-heading">{p.title}</h2>
                {p.description && <p className="ui-small">{p.description}</p>}
                <RepoStats stats={p.stats} />
                <p className="ui-small bd-by">by <Link to={`/u/${p.user_id}`}>{p.author}</Link></p>
                <p className="bd-links">
                  <Button size="sm" href={p.demo_url} iconRight={ArrowUpRight}>Live</Button>
                  <Button size="sm" variant="ghost" href={p.repo_url} icon={GithubLogo}>Code</Button>
                </p>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
