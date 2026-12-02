/**
 * D2: the hint ladder. Up to three hints, opened one at a time; each is fetched only when
 * asked for, so the page never ships them. Reading a hint costs nothing.
 */
import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

export default function Hints({ slug, count = 0 }) {
  const [shown, setShown] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => { setShown([]); setError(''); }, [slug]);
  if (!count) return null;

  const next = async () => {
    setError('');
    try {
      const { hint } = await api.get(`/problems/${encodeURIComponent(slug)}/hints/${shown.length + 1}`);
      setShown((h) => [...h, hint]);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <section className="hints" aria-label="Hints">
      <h2>Stuck? Hints</h2>
      <p className="hints-note">Reading a hint never costs points. There {count === 1 ? 'is 1 hint' : `are ${count} hints`}, opened one at a time.</p>
      {shown.length > 0 && <ol>{shown.map((h, i) => <li key={i}>{h}</li>)}</ol>}
      {shown.length < count && (
        <button type="button" className="btn justify-self-start" onClick={next}>
          {shown.length === 0 ? 'Show a hint' : `Show hint ${shown.length + 1} of ${count}`}
        </button>
      )}
      {error && <p role="alert" style={{ color: 'var(--down)' }}>{error}</p>}
    </section>
  );
}
