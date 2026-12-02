/**
 * HQ Meetings > Kits and Playbook. Ten meeting kits (shared/club/formats.js):
 * run of show, host script, roles, prep dates and the announcement. "Plan from
 * this kit" opens the normal plan editor pre-filled with the kit's blocks, so
 * nothing is saved until the officer saves the plan. Prep ticks stay on this
 * device. The playbook is the officer handbook (shared/club/playbook.js).
 */
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarPlus } from '@phosphor-icons/react';
import { Button, EmptyState, Field } from '../../ui/index.js';
import { FORMATS, formatById, prepSchedule, announcement, blockClock, formatMinutes } from '../../../shared/club/formats.js';
import { CHAPTERS } from '../../../shared/club/playbook.js';
import { cleanBlocks } from '../../../shared/session-templates.js';
import { nextWeekday, daysBetween } from '../../../shared/hq.js';
import { useLoad, dayLabel, inDays } from './bits.jsx';
import Prose, { CopyBlock } from './Prose.jsx';

/** The plan a kit fills in: same shape as blankPlan() in officer/Planner.jsx. */
// template is the kit's own id (shared/planner.js baseTemplate), so the plan, the room and the recap keep the kit's name.
export const kitPlan = (kit, date) => ({ date, title: kit.name, template: kit.id, minutes: formatMinutes(kit), blocks: cleanBlocks(kit.blocks), ideaId: '' });

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const daysFromToday = (ymd) => daysBetween(today(), ymd);

function useTicks(key) {
  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(key) || '{}');
    } catch {
      return {};
    }
  };
  const [ticks, setTicks] = useState(read);
  const [k, setK] = useState(key);
  if (k !== key) {
    setK(key);
    setTicks(read());
  }
  const toggle = (i) => {
    const next = { ...ticks, [i]: !ticks[i] };
    setTicks(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* private mode: ticks last for this visit */
    }
  };
  return [ticks, toggle];
}

/* --------------------------------- the list -------------------------------- */

export function KitList() {
  return (
    <>
      <p className="hq-note">Pick a kit to see how it runs, then plan it for a date. Each one fits 60 minutes.</p>
      <ul className="hq-kits" aria-label="Meeting kits">
        {FORMATS.map((f) => (
          <li key={f.id}>
            <Link to={`/hq/meetings/kits/${f.id}`} className="hq-kit">
              <span className="hq-kit__n">{f.name}</span>
              <span className="hq-kit__l">{f.line}</span>
              <span className="hq-kit__b">{f.bestFor}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

/* -------------------------------- one kit -------------------------------- */

export function KitPage() {
  const { id } = useParams();
  const f = formatById(id);
  const meeting = useLoad('/club').data?.meeting;
  const [date, setDate] = useState(() => nextWeekday(today(), 3));
  const [ticks, toggle] = useTicks(`hq:kit:${id}:${date}`);
  const steps = useMemo(() => (f && date ? prepSchedule(f, date) : []), [f, date]);
  const clock = useMemo(() => (f ? blockClock(f, meeting?.time || '4:30 PM') : []), [f, meeting?.time]);

  if (!f) return <EmptyState action={<Button to="/hq/meetings/kits">See all kits</Button>}>There is no meeting kit with that name.</EmptyState>;
  const done = steps.filter((_, i) => ticks[i]).length;

  return (
    <div className="hq-kitpage">
      <Button variant="ghost" icon={ArrowLeft} to="/hq/meetings/kits" className="hq-back">All kits</Button>
      <header className="hq-kitpage__h">
        <h2>{f.name}</h2>
        <p>{f.line}</p>
        <p className="hq-sub"><strong>Best for:</strong> {f.bestFor}</p>
      </header>

      <div className="hq-kitpage__grid">
        <div className="hq-kitpage__main">
          <section aria-labelledby="k-run">
            <h3 className="hq-sec-t" id="k-run">Run of show, {formatMinutes(f)} minutes</h3>
            <ol className="hq-panel hq-clock">
              {clock.map((b, i) => (
                <li key={i}>
                  <span className="hq-clock__at hq-num">{b.at}</span>
                  <span>
                    <span className="hq-clock__t">{b.title}</span>
                    {b.screen && <span className="hq-clock__s">{b.screen}</span>}
                    {b.notes && <span className="hq-clock__n">Officer note: {b.notes}</span>}
                  </span>
                  <span className="hq-sub">{b.minutes} min</span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="k-script">
            <h3 className="hq-sec-t" id="k-script">What the host says</h3>
            <ul className="hq-script">
              {f.script.map((s, i) => (
                <li key={i}>
                  <span className="hq-sub">Minute {s.at}</span>
                  <q>{s.say}</q>
                </li>
              ))}
            </ul>
          </section>

          <div className="hq-kitpage__two">
            <section aria-labelledby="k-roles">
              <h3 className="hq-sec-t" id="k-roles">Roles</h3>
              <dl className="hq-dl">
                {f.roles.map((r) => (
                  <div key={r.role}><dt>{r.role}</dt><dd>{r.job}</dd></div>
                ))}
              </dl>
            </section>
            <section aria-labelledby="k-wrong">
              <h3 className="hq-sec-t" id="k-wrong">What goes wrong</h3>
              <dl className="hq-dl">
                {f.pitfalls.map((p) => (
                  <div key={p.problem}><dt>{p.problem}</dt><dd>{p.fix}</dd></div>
                ))}
              </dl>
            </section>
          </div>
          <p className="hq-sub"><strong>It worked if:</strong> {f.success}</p>
        </div>

        <aside className="hq-panel hq-builder" aria-label="Plan this meeting">
          <h3 className="hq-builder__t">Plan this meeting</h3>
          <Field label="Meeting date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <Button variant="primary" icon={CalendarPlus} to={`/hq/meetings/plan/new?kit=${f.id}&date=${date}`} disabled={!date}>
            Plan from this kit
          </Button>
          <p className="hq-sub">Opens the plan editor with these blocks filled in. Nothing is saved until you save the plan.</p>

          <h4 className="hq-builder__s">Prep checklist <span className="hq-sub">{done} of {steps.length} done</span></h4>
          <ul className="hq-prep">
            {steps.map((s, i) => (
              <li key={i} className={ticks[i] ? 'is-done' : daysFromToday(s.due) < 0 ? 'is-late' : ''}>
                <label>
                  <input type="checkbox" checked={Boolean(ticks[i])} onChange={() => toggle(i)} />
                  <span className="hq-prep__t">{s.task}</span>
                  <span className="hq-prep__d">{dayLabel(s.due)}, {inDays(daysFromToday(s.due))}</span>
                </label>
              </li>
            ))}
          </ul>

          <h4 className="hq-builder__s">Announcement</h4>
          <CopyBlock text={announcement(f, { date, time: meeting?.time, place: meeting?.place })} />
          <p className="hq-sub">Members bring: {f.bring}</p>
        </aside>
      </div>
    </div>
  );
}

/* -------------------------------- playbook -------------------------------- */

export function Playbook() {
  return (
    <div className="hq-pb">
      <p className="hq-note">How to run a CS club people want to come back to.</p>
      <nav className="hq-toc" aria-label="Chapters">
        <ol>
          {CHAPTERS.map((c) => (
            <li key={c.id}><a href={`#${c.id}`}>{c.title}</a></li>
          ))}
        </ol>
      </nav>
      <div className="hq-pb__body">
        {CHAPTERS.map((c) => (
          <section key={c.id} id={c.id} className="hq-chap" aria-labelledby={`h-${c.id}`}>
            <h2 id={`h-${c.id}`}>{c.title}</h2>
            <p className="hq-chap__l">{c.line}</p>
            <Prose text={c.body} />
          </section>
        ))}
        <p className="hq-note">Ten ready-made formats live under <Link to="/hq/meetings/kits">Kits</Link>.</p>
      </div>
    </div>
  );
}
