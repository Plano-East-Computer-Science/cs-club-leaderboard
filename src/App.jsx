import { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';

import { pageMeta } from '../shared/seo.js';
import Home from './pages/Home.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import Profile from './pages/Profile.jsx';
import Opportunities from './pages/Opportunities.jsx';
import Competitions from './pages/Competitions.jsx';
import Competition from './pages/Competition.jsx';
import Cyber from './pages/Cyber.jsx';
import Join from './pages/Join.jsx';
import Start from './pages/Start.jsx';
import About from './pages/About.jsx';
import Learn from './pages/Learn.jsx';
import Course from './pages/Course.jsx';
import Arena from './pages/Arena.jsx';
import MockUsaco from './pages/MockUsaco.jsx';
import Workspace from './pages/Workspace.jsx';
import Reviews from './pages/Reviews.jsx';
import Ctf from './pages/Ctf.jsx';
import DataArena from './pages/DataArena.jsx';
import Quant from './pages/Quant.jsx';
import DataChallenge from './pages/DataChallenge.jsx';
import Problem from './pages/Problem.jsx';
import SignIn from './pages/SignIn.jsx';
import Room from './pages/Room.jsx';
import Host from './pages/Host.jsx';
import SpeakerLink from './pages/live/SpeakerLink.jsx';
import Recap from './pages/live/Recap.jsx';
import Gateway from './pages/Gateway.jsx';
import Reader from './pages/Reader.jsx';
import Build from './pages/Build.jsx';
import Showcase from './pages/Showcase.jsx';
import Starter from './pages/Starter.jsx';
import Quests from './pages/Quests.jsx';
import Ideas from './pages/Ideas.jsx';
import Daily from './pages/Daily.jsx';
import Compass from './pages/Compass.jsx';
import Pathways, { Pathway } from './pages/Pathways.jsx';
import Privacy from './pages/Privacy.jsx';
import Parents from './pages/Parents.jsx';
import Archive from './pages/Archive.jsx';
import OfficerApply from './pages/OfficerApply.jsx';
import Verify from './pages/Verify.jsx';
import Alumni from './pages/Alumni.jsx';
import Me from './pages/Me.jsx';
import { Boot, Snow } from './components/Chrome.jsx';
import { DataProvider } from './lib/data.jsx';
import { AppShell, NavTabs, EmptyState, Button, SkeletonList } from './ui/index.js';
import { oldOfficerTarget } from '../shared/hq.js';

// V3-C: try-it page for the editor; lazy so the editor bundle stays off other pages.
// AP CSA Learn: lessons are big data, so the map and player load on demand.
const LearnCourse = lazy(() => import('./next/learn/CourseMap.jsx'));
const LearnPlayer = lazy(() => import('./next/learn/Player.jsx'));
// Wave 5: Officer HQ. Lazy, so members never download the officer screens.
const Hq = lazy(() => import('./pages/hq/Hq.jsx'));
// Play: daily coding games. Lazy, so the word lists load only on the games.
const Play = lazy(() => import('./next/play/Play.jsx'));
const PlayStats = lazy(() => import('./next/play/Stats.jsx'));
const PlayGame = lazy(() => import('./next/play/GamePage.jsx'));
// Future door: college plan and tracker. Lazy; the board itself is src/pages/Opportunities.jsx.
const FutureCollege = lazy(() => import('./next/future/College.jsx'));
const FutureTracker = lazy(() => import('./next/future/Tracker.jsx'));

document.documentElement.classList.add('js');

// Spotlight border: any `.sp` element follows the pointer.
window.addEventListener(
  'pointermove',
  (e) => {
    const t = e.target.closest?.('.sp');
    if (!t) return;
    const r = t.getBoundingClientRect();
    t.style.setProperty('--mx', `${e.clientX - r.left}px`);
    t.style.setProperty('--my', `${e.clientY - r.top}px`);
  },
  { passive: true }
);

/** The mockup's CSS keys a few layouts off body[data-page]. */
function pageKey(pathname) {
  if (pathname.startsWith('/student') || pathname === '/compete') return 'standings';
  if (pathname === '/practice') return 'arena';
  return pathname.split('/')[1] || 'home';
}

/** Frame for the club-hub pages: site width, padding, terminal-style headings. */
function HubLayout() {
  return (
    <div className="hub">
      <Outlet />
    </div>
  );
}

/** Compete door: standings and club competitions, as tabs. */
function CompeteLayout() {
  return (
    <>
      <NavTabs
        label="Compete"
        items={[
          { to: '/compete', label: 'Standings', end: true },
          { to: '/competitions', label: 'Competitions', end: true },
        ]}
      />
      <Outlet />
    </>
  );
}

/** Future door: the opportunities board (list, calendar, library), the college plan, the tracker. */
function FutureLayout() {
  return (
    <>
      <NavTabs
        label="Future"
        items={[
          { to: '/future', label: 'Opportunities', end: true },
          { to: '/future/college', label: 'College plan' },
          { to: '/future/tracker', label: 'My tracker' },
        ]}
      />
      <Outlet />
    </>
  );
}

/** An old address that now lives somewhere else; keeps the query and hash. */
function Moved({ to }) {
  const { search, hash } = useLocation();
  const [path, own] = to.split('?');
  const q = new URLSearchParams(own);
  new URLSearchParams(search).forEach((v, k) => q.set(k, v));
  const qs = q.toString();
  return <Navigate to={`${path}${qs ? `?${qs}` : ''}${hash}`} replace />;
}

/** /officer?s=<old screen id> to its place in Officer HQ. */
function OldOfficer() {
  const { search } = useLocation();
  return <Navigate to={oldOfficerTarget(search)} replace />;
}

function NotFound() {
  return (
    <div className="ui-page">
      <EmptyState action={<Button to="/" variant="secondary">Back to Today</Button>}>There is no page at this address.</EmptyState>
    </div>
  );
}

function Shell() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.body.dataset.page = pageKey(pathname);
    if (!pathname.startsWith('/verify/')) document.title = pageMeta(pathname).title; // Verify sets its own
    if (!location.hash) window.scrollTo(0, 0);
  }, [pathname]);

  // The projector page is full-screen, no site chrome. So are the moderator phone and the speaker's link (Wave 6).
  if (pathname.startsWith('/host/') || pathname.startsWith('/speaker/')) {
    return (
      <Routes>
        <Route path="/host/:code" element={<div className="hub"><Host /></div>} />
        <Route path="/host/:code/screen" element={<div className="hub"><Host screen /></div>} />
        <Route path="/host/:code/mod" element={<div className="hub"><Host mod /></div>} />
        <Route path="/speaker/:code/:token" element={<SpeakerLink />} />
      </Routes>
    );
  }

  return (
    <>
      <AppShell footer={!/^\/(admin|officer|hq|signin)/.test(pathname)}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/play" element={<Suspense fallback={null}><Play /></Suspense>} />
          <Route path="/play/stats" element={<Suspense fallback={null}><PlayStats /></Suspense>} />
          <Route path="/play/:game" element={<Suspense fallback={null}><PlayGame /></Suspense>} />
          {/* Wave 4 doors. Practice and Compete wrap the existing pages until Wave 7 rebuilds them. */}
          <Route path="/practice" element={<Arena />} />
          <Route path="/practice/mock" element={<MockUsaco />} />
          <Route element={<CompeteLayout />}>
            <Route path="/compete" element={<Leaderboard />} />
            <Route path="/competitions" element={<Competitions />} />
          </Route>
          <Route element={<FutureLayout />}>
            <Route path="/future" element={<Opportunities />} />
            <Route path="/future/college" element={<Suspense fallback={null}><FutureCollege /></Suspense>} />
            <Route path="/future/tracker" element={<Suspense fallback={null}><FutureTracker /></Suspense>} />
          </Route>
          {/* The old addresses keep working: the calendar is a view of the board now. */}
          <Route path="/opportunities" element={<Moved to="/future" />} />
          <Route path="/calendar" element={<Moved to="/future?view=calendar" />} />
          <Route path="/standings" element={<Moved to="/compete" />} />
          <Route path="/me" element={<Me />} />
          <Route path="/recap/:code" element={<Recap />} />
          <Route path="/student/:id" element={<Profile mode="student" />} />
          <Route path="/u/:id" element={<Profile mode="user" />} />
          <Route path="/curriculum" element={<Moved to="/practice" />} />
          <Route path="/competitions/:id" element={<Competition />} />
          <Route path="/puzzles" element={<Moved to="/play" />} />
          <Route path="/join" element={<Join />} />
          <Route path="/start" element={<Start />} />
          <Route path="/about" element={<About />} />
          <Route path="/cyber" element={<Cyber />} />
          <Route path="/quests" element={<Quests />} />
          <Route path="/ideas" element={<Ideas />} />
          <Route path="/research" element={<Moved to="/future" />} />
          <Route path="/alumni" element={<Alumni />} />
          <Route path="/daily" element={<Daily />} />
          <Route path="/arena" element={<Moved to="/practice" />} />
          <Route path="/arena/ctf" element={<Ctf />} />
          <Route path="/arena/data" element={<DataArena />} />
          <Route path="/arena/data/:id" element={<DataChallenge />} />
          <Route path="/arena/quant" element={<Quant />} />
          <Route path="/compass" element={<Compass />} />
          <Route path="/pathways" element={<Pathways />} />
          <Route path="/pathways/:id" element={<Pathway />} />
          <Route path="/build" element={<Build />} />
          <Route path="/showcase" element={<Showcase />} />
          <Route path="/workspace" element={<Workspace />} />
          <Route path="/workspace/:id" element={<Workspace />} />
          <Route path="/build/start/:slug" element={<Starter />} />
          <Route path="/build/reviews" element={<Reviews />} />
          <Route path="/build/reviews/:id" element={<Reviews />} />
          <Route element={<HubLayout />}>
            <Route path="/p/:slug" element={<Problem />} />
            <Route path="/learn/:slug" element={<Course />} />
            <Route path="/signin" element={<SignIn />} />
            <Route path="/room" element={<Room />} />
            <Route path="/room/:code" element={<Room />} />
            <Route path="/gateway" element={<Gateway />} />
            <Route path="/read" element={<Reader />} />
            <Route path="/projects" element={<Navigate to="/build" replace />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/parents" element={<Parents />} />
            <Route path="/archive" element={<Archive />} />
            <Route path="/archive/:year" element={<Archive />} />
            <Route path="/officers/apply" element={<OfficerApply />} />
            <Route path="/verify/:code" element={<Verify />} />
          </Route>
          {/* Learn: the catalog and AP CSA live outside HubLayout (they use the ui kit). /learn/ap-csa beats /learn/:slug. */}
          <Route path="/learn" element={<Learn />} />
          <Route path="/learn/ap-csa" element={<Suspense fallback={null}><LearnCourse course="apcsa" /></Suspense>} />
          <Route path="/learn/ap-csa/:lesson" element={<Suspense fallback={null}><LearnPlayer course="apcsa" /></Suspense>} />
          <Route path="/hq/*" element={<Suspense fallback={<div className="ui-page"><SkeletonList rows={5} label="Loading HQ" /></div>}><Hq /></Suspense>} />
          {/* The old officer console: every screen id lands on its place in HQ (shared/hq.js). */}
          <Route path="/officer" element={<OldOfficer />} />
          <Route path="/admin" element={<Navigate to="/hq" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AppShell>
      <Boot />
      <Snow />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <DataProvider>
        <Shell />
      </DataProvider>
    </BrowserRouter>
  );
}
