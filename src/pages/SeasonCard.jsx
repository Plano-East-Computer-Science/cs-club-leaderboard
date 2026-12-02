/**
 * The member's own extras on /me: "Your season" (a recap added up from existing data, saved
 * as an image drawn on a canvas, first name only), the mentor match, and the print-ready
 * one-page resume of club activity that "Print or save as PDF" prints.
 */
import { useEffect, useRef, useState } from 'react';
import { DownloadSimple } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import { formatDate } from '../lib/format.js';
import { Button, Dialog, Pill } from '../ui/index.js';

const css = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

/** [value, label] pairs the card and the image both show. Zero rows still show: an honest zero beats a gap. */
export function recapRows(r) {
  const moved = r.moved > 0 ? `Up ${r.moved} ${r.moved === 1 ? 'place' : 'places'} this month` : r.moved < 0 ? `Down ${-r.moved} ${r.moved === -1 ? 'place' : 'places'} this month` : '';
  return {
    moved,
    stats: [
      [r.meetings, r.meetings === 1 ? 'meeting attended' : 'meetings attended'],
      [r.points, 'season points'],
      [r.place ? `#${r.place}` : '-', r.place ? `of ${r.total}${moved ? `, ${moved.toLowerCase()}` : ''}` : 'no place yet'],
      [r.problems, r.problems === 1 ? 'problem solved' : 'problems solved'],
      [r.lessons, r.lessons === 1 ? 'lesson passed' : 'lessons passed'],
      [r.projects, r.projects === 1 ? 'project shipped' : 'projects shipped'],
      [r.play_best, 'days, best Play streak'],
    ],
  };
}

/** The recap as a 1080x1080 canvas: first name, the season, seven numbers and the site name. */
export function drawRecap(r) {
  const W = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = W;
  const g = canvas.getContext('2d');
  const font = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  const gold = css('--gold', '#e8b84a');
  g.fillStyle = css('--s1', '#16181d');
  g.fillRect(0, 0, W, W);
  g.fillStyle = gold;
  g.fillRect(0, 0, W, 16);
  g.textAlign = 'left';
  g.fillStyle = css('--t3', '#9aa0aa');
  g.font = `600 40px ${font}`;
  g.fillText(`${r.label}`, 80, 130);
  g.fillStyle = css('--t1', '#f3f4f6');
  g.font = `800 96px ${font}`;
  g.fillText(`${r.first_name}'s season`, 80, 235);

  const { stats } = recapRows(r);
  stats.forEach(([value, label], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 80 + col * 480;
    const y = 360 + row * 150;
    g.fillStyle = gold;
    g.font = `800 84px ${font}`;
    g.fillText(String(value), x, y + 60);
    g.fillStyle = css('--t2', '#c4c8cf');
    g.font = `500 34px ${font}`;
    g.fillText(label, x, y + 104, 440);
  });

  g.fillStyle = css('--t1', '#f3f4f6');
  g.font = `700 42px ${font}`;
  g.fillText('Plano East CS Club', 80, 1000);
  g.fillStyle = css('--t3', '#9aa0aa');
  g.font = `500 34px ${font}`;
  g.textAlign = 'right';
  g.fillText(location.host, W - 80, 1000);
  return canvas;
}

function RecapImage({ open, onOpenChange, data }) {
  const [url, setUrl] = useState(null);
  const blob = useRef(null);
  useEffect(() => {
    if (!open) return;
    let off = false;
    drawRecap(data).toBlob((b) => {
      if (off || !b) return;
      blob.current = b;
      setUrl(URL.createObjectURL(b));
    }, 'image/png');
    return () => {
      off = true;
      setUrl((u) => (u && URL.revokeObjectURL(u), null));
    };
  }, [open, data]);
  const file = `${data.first_name.toLowerCase()}-${data.season}.png`;
  const save = async () => {
    const f = new File([blob.current], file, { type: 'image/png' });
    if (navigator.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f] });
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return;
      }
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = file;
    a.click();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Your season image">
      {url ? <img src={url} alt={`${data.first_name}'s season: ${recapRows(data).stats.map((s) => `${s[0]} ${s[1]}`).join(', ')}`} style={{ width: '100%', maxWidth: 440, borderRadius: 8 }} /> : <p>Drawing the card.</p>}
      <p className="pf2-note" style={{ margin: '10px 0' }}>It shows your first name and these numbers only.</p>
      <Button variant="primary" icon={DownloadSimple} onClick={save} disabled={!url}>Save image</Button>
    </Dialog>
  );
}

export function SeasonCard() {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    api.get('/me/season').then(setData).catch(() => {});
  }, []);
  if (!data) return null;
  const { stats } = recapRows(data);
  return (
    <section className="pf2-season" aria-labelledby="pf2-season">
      <div className="pf2-season__h">
        <h2 id="pf2-season" className="ui-title">Your season</h2>
        <span className="pf2-note">{data.label}</span>
      </div>
      <dl className="pf2-season__grid">
        {stats.map(([v, l]) => (
          <div key={l}>
            <dt>{l}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="pf2-actions">
        <Button icon={DownloadSimple} onClick={() => setOpen(true)}>Save as image</Button>
      </div>
      <RecapImage open={open} onOpenChange={setOpen} data={data} />
    </section>
  );
}

/* --------------------------------- mentoring --------------------------------- */

export function Mentoring() {
  const [d, setD] = useState(null);
  const [topic, setTopic] = useState('');
  const [err, setErr] = useState('');
  const load = () => api.get('/me/mentoring').then(setD).catch(() => {});
  useEffect(() => {
    load();
  }, []);
  if (!d) return null;
  const ask = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await api.post('/mentors/request', { topic });
      setTopic('');
      load();
    } catch (x) {
      setErr(x.message);
    }
  };
  const cancel = () => api.del('/mentors/request').then(load).catch((x) => setErr(x.message));
  return (
    <section aria-labelledby="pf2-mentor" className="pf2-mentor">
      <h2 id="pf2-mentor" className="ui-title">Mentor</h2>
      {d.matches.length > 0 && (
        <ul className="pf2-list">
          {d.matches.map((m) => (
            <li key={m.id} className="pf2-row">
              <span><b>{m.name}</b>{m.grad_year ? `, class of ${m.grad_year}` : ''} <small>{m.doing}</small></span>
              <small>{m.topic}, {m.semester_label}</small>
            </li>
          ))}
        </ul>
      )}
      {d.matches.length > 0 && <p className="pf2-note">An officer passes your introduction along. Mentors are never given your email, and you are never given theirs.</p>}
      {d.mentoring?.length > 0 && (
        <>
          <h3 className="ui-title">You are mentoring</h3>
          <ul className="pf2-list">
            {d.mentoring.map((m) => (
              <li key={m.id} className="pf2-row">
                <span><b>{m.first_name}</b></span>
                <small>{m.topic}, {m.semester_label}</small>
              </li>
            ))}
          </ul>
          <p className="pf2-note">An officer passes the introduction along. You only see first names here, never emails.</p>
        </>
      )}
      {d.request ? (
        <p className="pf2-note">
          <Pill>Waiting for a match</Pill> You asked for help with {d.request.topic}. An officer pairs you with a graduate, usually within a couple of weeks.{' '}
          <button type="button" className="pf2-link" onClick={cancel}>Cancel the request</button>
        </p>
      ) : (
        <form className="pf2-ask" onSubmit={ask}>
          <label htmlFor="pf2-topic" className="pf2-note">{d.matches.length ? 'Want help with something else?' : 'Want a graduate to guide you? Say what with.'}</label>
          <div className="pf2-ask__row">
            <input id="pf2-topic" className="ui-input" value={topic} maxLength={80} placeholder="USACO Silver, a first app, college CS" onChange={(e) => setTopic(e.target.value)} />
            <Button type="submit" disabled={topic.trim().length < 3}>Ask for a mentor</Button>
          </div>
        </form>
      )}
      {err && <p role="alert" style={{ color: 'var(--need)' }}>{err}</p>}
    </section>
  );
}

/* ---------------------------------- resume ---------------------------------- */

const KIND = { compete: 'Competed in', place: 'Placed in', ship: 'Shipped' };

/**
 * A one-page resume of club activity. Hidden on screen, the only thing shown in print.
 * Everything here is already on the member's public portfolio, or on their own page when they
 * print their own: the server sends nothing else (no email, no grade).
 */
export function Resume({ name, stu, pf, rankName, tracks }) {
  const results = (pf?.results ?? []).slice(0, 6);
  const projects = (pf?.projects ?? []).slice(0, 5);
  const courses = (pf?.courses ?? []).filter((c) => c.complete);
  const signed = (pf?.signoffs ?? []).slice(0, 2);
  return (
    <article className="pf2-resume" aria-label="Printable resume">
      <header>
        <h1>{name}</h1>
        <p>
          Plano East Computer Science Club
          {rankName ? `, ${rankName} rank` : ''}
          {stu ? `, ${stu.lifetime} points earned` : ''}
          {pf?.meetings ? `, ${pf.meetings} ${pf.meetings === 1 ? 'meeting' : 'meetings'} attended` : ''}
        </p>
        {(stu?.joined_at || pf?.since) && <p>Member since {formatDate(stu?.joined_at ?? pf.since)}</p>}
      </header>
      {results.length > 0 && (
        <section>
          <h2>Verified results</h2>
          <ul>
            {results.map((r, i) => (
              <li key={i}>
                <b>{KIND[r.kind] ?? r.kind}</b> {r.title}{r.place ? `, place ${r.place}` : ''}
                {r.date ? <span>{formatDate(r.date)}</span> : null}
              </li>
            ))}
          </ul>
          <p className="pf2-resume__n">Each line was approved by a club officer.</p>
        </section>
      )}
      {projects.length > 0 && (
        <section>
          <h2>Projects</h2>
          <ul>
            {projects.map((p) => (
              <li key={p.id}>
                <b>{p.title}</b> <i>{tracks[p.track] ?? p.track}</i>
                {p.description && <p>{p.description}</p>}
                {(p.repo_url || p.demo_url) && <p className="pf2-resume__u">{[p.repo_url, p.demo_url].filter(Boolean).join('   ')}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {courses.length > 0 && (
        <section>
          <h2>Courses completed</h2>
          <ul>
            {courses.map((c) => (
              <li key={c.slug}><b>{c.title}</b> <i>{tracks[c.track] ?? c.track}</i></li>
            ))}
          </ul>
        </section>
      )}
      {signed.length > 0 && (
        <section>
          <h2>From the officers</h2>
          <ul>
            {signed.map((g) => (
              <li key={g.id}>{g.line} <span>{g.by}, {formatDate(g.date)}</span></li>
            ))}
          </ul>
        </section>
      )}
      {!results.length && !projects.length && !courses.length && <p>Nothing verified to show yet.</p>}
    </article>
  );
}
