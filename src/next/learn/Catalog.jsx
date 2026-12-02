/** Course progress and the featured course card, used on /learn and the Practice board. */
import { CheckCircle } from '@phosphor-icons/react';

import { Button } from '../../ui/index.js';
import { COURSES } from '../../../shared/next/learn/courses/index.js';
import { lessonsOf } from '../../../shared/next/learn/schema.js';
import { readProgress, pickNext, courseHref } from './progress.js';
import './learn.css';

export function courseProgress(course, p = readProgress()) {
  const lessons = lessonsOf(course).map((l) => ({ ...l, key: `${course.id}/${l.id}` }));
  const done = lessons.filter((l) => p.lessons[l.key]?.done).length;
  const started = lessons.some((l) => p.lessons[l.key]);
  return { lessons, done, started, next: pickNext(lessons, { ...p, last: p.last?.startsWith(`${course.id}/`) ? p.last : null }) };
}

/** One course as a card. `compact` drops the blurb and the map button (for the Practice board). */
export function Featured({ course, compact = false }) {
  const { lessons, done, started, next } = courseProgress(course);
  const pct = Math.round((done / lessons.length) * 100);
  const hid = `c-${course.id}${compact ? '-c' : ''}`;
  return (
    <section className={`lr-feature${compact ? ' lr-feature--compact' : ''}`} aria-labelledby={hid}>
      <div className="lr-feature__text">
        <h2 id={hid} className="lr-feature__title">{course.title}</h2>
        {!compact && <p className="lr-feature__blurb">{course.blurb}</p>}
        <p className="lr-feature__meta">
          {course.units.length - 1} units and exam practice, {lessons.length} lessons, runs Java in the page.
        </p>
      </div>
      <div className="lr-feature__side">
        {started && (
          <div className="lr-meter">
            <div className="lr-meter__label">
              {done === lessons.length && <CheckCircle size={16} weight="fill" aria-hidden="true" />} {done} of {lessons.length} lessons done
            </div>
            <div className="lr-meter__bar" role="progressbar" aria-label={`${course.title} progress`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
        <div className="lr-feature__actions">
          {next && (
            <Button variant="primary" to={courseHref(course.id, next.id)}>
              {started ? `Continue: ${next.title}` : 'Start the first lesson'}
            </Button>
          )}
          {!compact && <Button variant="secondary" to={courseHref(course.id)}>See every lesson</Button>}
        </div>
      </div>
    </section>
  );
}

/** Every featured course (today: AP CSA). Lazy-loaded by pages that only sometimes show it. */
export default function FeaturedCourses({ compact }) {
  return COURSES.map((c) => <Featured key={c.id} course={c} compact={compact} />);
}
