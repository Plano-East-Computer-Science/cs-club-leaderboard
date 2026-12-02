import { Link } from 'react-router-dom';
import { TIERS } from '../lib/tiers.js';
import { useData } from '../lib/data.jsx';
import { useApi, useReveal } from '../lib/ui.js';
import { parseSections, slug, paras } from '../lib/md.js';
import { Pane, Paras, PageHead } from '../components/Pane.jsx';
import { useClub, meetingLine } from '../lib/club.js';
import { tiersFrom, TIER_NAMES } from '../../shared/standings.js';

const COMMITTEE = { main: 'Main CS Club', cyber: 'Cybersecurity Committee' };

export default function About() {
  const { settings } = useData();
  const { data } = useApi('/officers');
  const club = useClub();
  useReveal();
  const meets = meetingLine(club?.meeting);

  const seasonTiers = tiersFrom(settings.season_tiers);
  const officers = data?.officers ?? [];
  const secs = parseSections(settings.about_body || '');
  const intro = secs.find((s) => !s.h);
  const named = secs.filter((s) => s.h);
  const pointsSec = named.find((s) => /point/i.test(s.h));
  // The page text's own "Meetings" section joins the day and time from /api/club in one pane.
  const meetSec = named.find((s) => s !== pointsSec && /meeting/i.test(s.h));
  const rest = named.filter((s) => s !== pointsSec && s !== meetSec);

  const heading = (settings.about_heading || 'About the club').replace(/\.$/, '');
  const words = heading.split(' ');
  const last = words.pop();

  return (
    <>
      <PageHead
        one
        title={<>{words.join(' ')}{words.length ? ' ' : ''}<em>{last}</em>.</>}
      />
      <section className="sec" style={{ border: 0, paddingBottom: 12 }}>
        <div className="wrap">
          <div className="ab">
            <Pane file="About" meta="plano east shs" cls="a">
              {intro ? <Paras section={intro} /> : <div className="pn-b"><p className="d">No about text yet. An officer can add it in HQ, Settings, Page text.</p></div>}
            </Pane>

            {/* The full points table lives on Standings (from /api/club, shared/points.js), never from page text. */}
            <Pane file="Points" meta="and the prize" cls="p">
              <div className="pn-b">
                {pointsSec && paras(pointsSec)[0] && <p className="d">{paras(pointsSec)[0]}</p>}
                <p>
                  You earn points for coming to meetings, solving problems, building and competing. <Link className="uline" to="/compete#points">See what each one is worth</Link>.
                </p>
                {/* The prize rule comes from settings and shared/standings.js, never from page text,
                    so it always matches Standings (older page text said "end of the year"). */}
                <p>
                  First place this season wins {settings.prize_title || 'Meta Ray-Ban Display Glasses'}. Season points reset each
                  semester. Reach {TIER_NAMES[0]} ({seasonTiers[0]} points) and every season point is also a raffle ticket.
                </p>
              </div>
            </Pane>

            <div className="m" style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
              {(meets || club?.meeting.note || meetSec) && (
                <Pane file={meetSec ? meetSec.h : "Meetings"} meta="when and where">
                  {(meets || club?.meeting.note) && (
                    <div className="pn-b" style={meetSec ? { paddingBottom: 0 } : undefined}>
                      {meets && <p className="g">{meets}</p>}
                      {club.meeting.note && <p className="d">{club.meeting.note}</p>}
                    </div>
                  )}
                  {meetSec && <Paras section={meetSec} />}
                </Pane>
              )}
              {rest.map((s) => (
                <Pane key={s.h} file={s.h} meta="read me">
                  <Paras section={s} />
                </Pane>
              ))}
            </div>

            <Pane file="Tiers" meta={`${TIERS.length} tiers`} cls="t">
              <ol className="tl">
                {TIERS.map((t) => (
                  <li key={t.name} style={{ '--c': t.color }}><i /><b>{t.name}</b><span>{t.min}+</span></li>
                ))}
              </ol>
            </Pane>

            <Pane file="Get involved" meta="contact" cls="gi">
              <div className="pn-b">
                <Link className="btn pri" to="/join">How to join</Link>
                <Link className="btn" to="/start">New to coding? Start here</Link>
                <Link className="btn" to="/cyber">Cybersecurity Committee</Link>
                <Link className="btn" to="/archive">Past seasons</Link>
                <Link className="btn" to="/standings">See the standings</Link>
                {settings.discord_url && <a className="btn" href={settings.discord_url} target="_blank" rel="noreferrer noopener">Join the Discord</a>}
                {settings.email && <a className="btn" href={`mailto:${settings.email}`}>Email an officer</a>}
              </div>
            </Pane>
          </div>
        </div>
      </section>

      {officers.length > 0 && (
        <section className="sec" style={{ border: 0, paddingTop: 12 }}>
          <div className="wrap">
            <h2>The officers</h2>
            <div className="og">
              {officers.map((o, i) => (
                <article key={o.id} className="of sp rv" style={{ '--d': i % 3 }}>
                  <h3>{o.name}</h3>
                  <div className="rl">{o.role}</div>
                  {o.note && <p>{o.note}</p>}
                  {o.note !== COMMITTEE[o.committee] && <span className="cm">{COMMITTEE[o.committee] ?? o.committee}</span>}
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
