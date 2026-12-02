/**
 * /learn: AP CSA first (the lesson engine in src/next/learn), then the club's own
 * courses by track. The AP CSA card loads on demand: the lessons are large.
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { PageHeader, Section, Card, Pill, EmptyState, ErrorState, SkeletonList } from '../ui/index.js';

const FeaturedCourses = lazy(() => import('../next/learn/Catalog.jsx'));

export default function Learn() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = () => {
    setError(null);
    api.get('/learn').then(setData).catch((e) => setError(e.message));
  };
  useEffect(load, []);
  useEffect(() => {
    document.title = 'Learn | Plano East CS Club';
  }, []);

  return (
    <div className="ui-page lr">
      <PageHeader title="Learn" subtitle="Short lessons with code you run in the page. Nothing to install." />
      <Suspense fallback={<SkeletonList rows={1} label="Loading AP CSA" />}>
        <FeaturedCourses />
      </Suspense>

      {error && <ErrorState onRetry={load}>{error}</ErrorState>}
      {!error && !data && <SkeletonList rows={3} label="Loading courses" />}
      {data && (
        <>
          {!data.signedIn && (
            <p className="lr-note">
              <Link to="/signin" className="uline">Sign in</Link> to keep your progress on the club courses.
            </p>
          )}
          {data.tracks.length === 0 && <EmptyState>No club courses yet.</EmptyState>}
          {data.tracks.map((t) => {
            const list = data.courses.filter((c) => c.track === t.id);
            return (
              <Section key={t.id} title={t.name} action={t.soon ? <Pill>Coming soon</Pill> : null}>
                {t.blurb && <p className="lr-sub">{t.blurb}</p>}
                {!t.soon && (
                  <ul className="lr-courses">
                    {list.map((c) => <CourseRow key={c.slug} c={c} signedIn={data.signedIn} />)}
                  </ul>
                )}
              </Section>
            );
          })}
        </>
      )}
    </div>
  );
}

function CourseRow({ c, signedIn }) {
  const pct = c.steps ? Math.round(((c.passed || 0) / c.steps) * 100) : 0;
  return (
    <li>
      <Card to={`/learn/${c.slug}`} className="lr-course">
        <div>
          <p className="ui-heading">{c.title}</p>
          <p className="ui-small">{c.blurb}</p>
          <p className="ui-small lr-course__meta">{c.level} · {c.minutes} min · {c.steps} steps</p>
        </div>
        {signedIn && (
          <div className="lr-meter">
            <p className="lr-meter__label">{c.passed || 0} of {c.steps}</p>
            <div className="lr-meter__bar" role="progressbar" aria-label={`${c.title} progress`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
      </Card>
    </li>
  );
}
