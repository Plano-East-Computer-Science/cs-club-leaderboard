import { slug, paras, bullets } from '../lib/md.js';

/** A titled pane: label and meta over a body. `term` keeps the terminal look (CTF and Cyber only). */
export function Pane({ file, meta, cls = '', delay, children, spot = true, term = false }) {
  return (
    <section className={`pn ${spot ? 'sp' : ''} rv ${term ? 'term' : ''} ${cls}`} style={delay ? { '--d': delay } : undefined}>
      <div className="pane-h">
        <span><b>{file}</b></span>
        <span className="hide-xs">{meta}</span>
      </div>
      {children}
    </section>
  );
}

export function Paras({ section }) {
  return (
    <div className="pn-b">
      {paras(section).map((p, i) => <p key={i}>{p}</p>)}
      {bullets(section).length > 0 && (
        <ul className="ul" style={{ marginTop: 6 }}>
          {bullets(section).map((t, i) => <li key={i}>{t}</li>)}
        </ul>
      )}
    </div>
  );
}

/** Page header band: title, optional lead and stat boxes. An eyebrow and the `$` prompt only show with `term`. */
export function PageHead({ eyebrow, title, lead, kv, one, term = false }) {
  return (
    <section className="phd">
      <div className="wrap">
        <div className="phd-in" style={one ? { gridTemplateColumns: '1fr' } : undefined}>
          <div>
            {eyebrow && term && <p className="eb"><span className="g">$</span>{eyebrow}</p>}
            <h1>{title}{term && <span className="cursor" aria-hidden="true" />}</h1>
            {lead && <p className="lead">{lead}</p>}
          </div>
          {kv}
        </div>
      </div>
    </section>
  );
}

export { slug };
