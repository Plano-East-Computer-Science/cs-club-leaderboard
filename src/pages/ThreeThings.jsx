/**
 * Today's "your three things this week": the next Practice step, the daily
 * problem and the nearest deadline, one line and one button each. The lines
 * come ready-made from /me/dashboard (shared/three-things.js).
 */
import { ArrowRight, ArrowSquareOut, CheckCircle } from '@phosphor-icons/react';
import { Button, Section, cx } from '../ui/index.js';
import './three-things.css';

export default function ThreeThings({ lines }) {
  if (!lines?.length) return null;
  return (
    <Section title="Your three things this week">
      <ol className="tt">
        {lines.map((l, i) => (
          <li key={l.id} className={cx('tt__row', l.done && 'tt__row--done')}>
            <span className="tt__n" aria-hidden="true">
              {l.done ? <CheckCircle size={22} weight="fill" /> : i + 1}
            </span>
            <div className="tt__t">
              <p className="tt__title">{l.title}</p>
              <p className={cx('tt__meta', l.soon && 'tt__meta--soon')}>{l.meta}</p>
            </div>
            {l.external ? (
              <Button variant={i === 0 ? 'primary' : 'secondary'} href={l.to} iconRight={ArrowSquareOut}>
                {l.cta}
                <span className="sr-only"> (opens another site in a new tab)</span>
              </Button>
            ) : (
              <Button variant={i === 0 && !l.done ? 'primary' : 'secondary'} to={l.to} iconRight={ArrowRight}>
                {l.cta}
              </Button>
            )}
          </li>
        ))}
      </ol>
    </Section>
  );
}
