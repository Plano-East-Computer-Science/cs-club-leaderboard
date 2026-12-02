/**
 * Build: the club's own project. Open "good first issue" issues from the repo an
 * officer set in HQ Settings, read from the Worker's cache. Nothing when unset or empty.
 */
import { useEffect, useState } from 'react';
import { ArrowSquareOut } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import { Section } from '../ui';
import './g1-home.css';

export default function ClubProject() {
  const [d, setD] = useState(null);
  useEffect(() => {
    api.get('/club-project').then(setD).catch(() => {});
  }, []);
  if (!d?.issues?.length) return null;
  return (
    <Section title="Club project">
      <p className="ui-small">
        We build <a href={`https://github.com/${d.repo}`} target="_blank" rel="noreferrer">{d.repo}</a> together. These issues are labelled for newcomers.
      </p>
      <ul className="g1-issues">
        {d.issues.map((i) => (
          <li key={i.number}>
            <a className="g1-issue" href={i.url} target="_blank" rel="noreferrer">
              <span className="g1-issue__t">{i.title}</span>
              <span className="g1-issue__l">
                {i.labels.map((l) => <span key={l} className="g1-issue__lab">{l}</span>)}
              </span>
              <ArrowSquareOut size={18} aria-label="Opens on GitHub" />
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}
