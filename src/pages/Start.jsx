/**
 * /start: the public page for middle schoolers and new students. What to learn first, where to
 * open Practice and Learn, how a meeting works, how to join. No account is needed to read it or
 * to start learning; the club details come from /api/club so they never go stale here.
 */
import { Link } from 'react-router-dom';
import { useClub, meetingLine } from '../lib/club.js';
import { Button, Card } from '../ui/index.js';
import './start.css';

const STEPS = [
  { to: '/learn', name: 'Learn: Python from zero', body: 'Short lessons with code you run in the page. Nothing to install. This is the place to begin if you have never programmed.' },
  { to: '/practice', name: 'Practice: the first rung', body: 'Free problems in a ladder, easiest first. Open the Contest track and solve the first one or two. Stuck is normal, and hints are there.' },
  { to: '/play', name: 'Play: a daily puzzle', body: 'Five minutes a day. Guess the term, trace the code, sort the groups. It builds the habit before the hard stuff.' },
];

export default function Start() {
  const club = useClub();
  const meets = meetingLine(club?.meeting);
  return (
    <div className="ui-page st">
      <header className="st-head">
        <h1 className="ui-display-xl">Start here</h1>
        <p className="st-lead">New to coding, or in middle school and curious? You are who this page is for. You do not need experience, a fast laptop or a plan.</p>
      </header>

      <section aria-labelledby="st-learn">
        <h2 id="st-learn" className="ui-title">What to learn before you join</h2>
        <p className="ui-body">Nothing is required. If you want a head start, get comfortable with three ideas: a variable holds a value, an if statement picks a path, and a loop repeats something. That is most of programming. Typing speed does not matter.</p>
      </section>

      <section aria-labelledby="st-open">
        <h2 id="st-open" className="ui-title">What to open first</h2>
        <ol className="st-steps">
          {STEPS.map((s, i) => (
            <li key={s.to}>
              <Card>
                <span className="st-n" aria-hidden="true">{i + 1}</span>
                <h3 className="ui-heading"><Link to={s.to}>{s.name}</Link></h3>
                <p className="ui-small">{s.body}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="st-meet">
        <h2 id="st-meet" className="ui-title">How a meeting works</h2>
        <p className="ui-body">{meets ? `We meet ${meets}. ` : 'We meet every week. '}An officer opens a room and puts a code on the projector. You type the code on this site to check in, then do the plan for the day: a game, a lab in pairs, or a guest speaker. Everyone who checks in earns points. You can sit with a friend, and nobody expects you to know anything yet.</p>
      </section>

      <section aria-labelledby="st-join">
        <h2 id="st-join" className="ui-title">How to join</h2>
        <ol className="st-list">
          <li>Make an account with your email.</li>
          <li>Send in the parent consent form on the Join page.</li>
          <li>Come to a meeting and type the room code.</li>
        </ol>
        <p className="st-cta">
          <Button to="/signin" variant="primary" size="lg">Create your account</Button>
          <Button to="/join" variant="ghost" size="lg">Full joining steps</Button>
        </p>
      </section>
    </div>
  );
}
