/**
 * Today's "your three things this week": one line each for the next Practice
 * step, the daily problem and the nearest deadline. Pure and total: every line
 * falls back to a sensible nudge when its source is missing, so a signed-in
 * member always sees three.
 *
 *   practice  { title, to, external } from shared/board.js nextStep, or null
 *   daily     { available, done, title } or null
 *   deadlines [{ title, deadline, status?, to? }] from the Future tracker and saved opportunities
 *   today     YYYY-MM-DD, Central
 * Each line is { id, title, meta, cta, to, external?, done?, soon? }.
 */
import { upcoming, countdown } from './next/future/tracker.js';

export function threeThings({ practice, daily, deadlines = [], today }) {
  const lines = [];

  lines.push(
    practice
      ? { id: 'practice', title: practice.title, meta: 'Next on your Practice path', cta: practice.external ? 'Open the step' : 'Start', to: practice.to, external: Boolean(practice.external) }
      : { id: 'practice', title: 'Pick a starting step', meta: 'Practice sets your path in three questions', cta: 'Open Practice', to: '/practice' }
  );

  if (daily?.available && !daily.done) lines.push({ id: 'daily', title: `Daily problem: ${daily.title}`, meta: 'One short problem, new today', cta: 'Solve it', to: '/daily' });
  else if (daily?.available) lines.push({ id: 'daily', title: 'Daily problem solved', meta: 'Back tomorrow for the next one', cta: 'See it', to: '/daily', done: true });
  else lines.push({ id: 'daily', title: 'Warm up on Practice', meta: 'No daily problem today', cta: 'Open Practice', to: '/practice' });

  const next = upcoming(deadlines, today, 1)[0];
  lines.push(
    next
      ? { id: 'deadline', title: next.title, meta: countdown(next.days), cta: 'Open', to: next.to || '/future/tracker', soon: next.days <= 7 }
      : { id: 'deadline', title: 'Nothing due soon', meta: 'Save an opportunity and its deadline shows here', cta: 'Browse opportunities', to: '/future' }
  );
  return lines;
}
