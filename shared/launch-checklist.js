/**
 * HQ Home's launch checklist: which boards of the site are still empty or
 * unset. Pure, so the worker (which counts the rows) and the tests share one
 * set of rules. Papers and curriculum are not here: both pages were retired
 * and there is no HQ screen left to fix them from.
 *
 * facts: { cycleRunning, ideas, projects, competitions, competitionsUndated,
 *          opportunities, opportunitiesUndated, calendarLinked, classroomCode,
 *          squads, officers, meetingTime }
 * Each item is { id, ok, label, okLabel, to, cta }; `label` says what is wrong when not ok.
 */
const OK = {
  cycle: 'A build cycle is running',
  ideas: 'The ideas board has ideas',
  projects: 'Projects are posted',
  competitions: 'Competitions are listed and dated',
  opportunities: 'Opportunities are listed with deadlines',
  calendar: 'The meetings calendar is linked',
  classroom: 'The Google Classroom code is set',
  squads: 'Squads are made for this season',
  officers: 'Officers are listed on About',
  meeting: 'The meeting time is set',
};

export function launchChecklist(f) {
  const n = (v) => Number(v) || 0;
  const plural = (c, w) => `${c} ${c === 1 ? w : w.replace(/y$/, 'ie') + 's'}`;
  const items = [
    { id: 'cycle', ok: Boolean(f.cycleRunning), label: 'No build cycle is running', to: '/hq/season/cycles', cta: 'Start a cycle' },
    { id: 'ideas', ok: n(f.ideas) > 0, label: 'The ideas board is empty', to: '/hq/meetings/ideas', cta: 'Open ideas' },
    { id: 'projects', ok: n(f.projects) > 0, label: 'No projects posted yet', to: '/build', cta: 'Post a project' },
    n(f.competitions) === 0
      ? { id: 'competitions', ok: false, label: 'No competitions listed', to: '/hq/season/competitions', cta: 'Add one' }
      : { id: 'competitions', ok: n(f.competitionsUndated) === 0, label: `${plural(n(f.competitionsUndated), 'competition')} without a date`, to: '/hq/season/competitions', cta: 'Add dates' },
    n(f.opportunities) === 0
      ? { id: 'opportunities', ok: false, label: 'No opportunities listed', to: '/hq/library/opportunities', cta: 'Add one' }
      : { id: 'opportunities', ok: n(f.opportunitiesUndated) === 0, label: `${plural(n(f.opportunitiesUndated), 'opportunity')} without a deadline`, to: '/hq/library/opportunities', cta: 'Add deadlines' },
    { id: 'calendar', ok: Boolean(f.calendarLinked), label: 'The meetings calendar is not linked', to: '/hq/settings/text', cta: 'Paste the links' },
    { id: 'classroom', ok: Boolean(f.classroomCode), label: 'The Google Classroom code is missing on Join', to: '/hq/settings/text', cta: 'Add the code' },
    { id: 'squads', ok: n(f.squads) > 0, label: 'No squads this season', to: '/hq/season/squads', cta: 'Make squads' },
    { id: 'officers', ok: n(f.officers) > 0, label: 'No officers are listed on About', to: '/hq/settings/officers', cta: 'Add officers' },
    { id: 'meeting', ok: Boolean(f.meetingTime), label: 'The meeting time is not set', to: '/hq/settings/meeting', cta: 'Set the time' },
  ];
  for (const i of items) i.okLabel = OK[i.id];
  const open = items.filter((i) => !i.ok);
  return { items, open, done: items.length - open.length, total: items.length, ready: open.length === 0 };
}
