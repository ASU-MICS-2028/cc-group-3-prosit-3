import type { Tone } from '../logic/air';
import { clock } from '../logic/time';

export interface Bar {
  ts: string;
  value: number;
  tone: Tone;
}

/** Hourly bars, coloured by band. A list for screen readers, a chart for eyes. */
export function Bars({
  bars,
  unit,
  max,
  highlight,
}: {
  bars: Bar[];
  unit: string;
  max: number;
  highlight?: Set<string>;
}) {
  const top = Math.max(max, ...bars.map((b) => b.value));
  return (
    <div className="bars">
      <ol className="bars-row">
        {bars.map((b, i) => (
          <li key={b.ts} className={`bar tone-${b.tone}${highlight?.has(b.ts) ? ' is-best' : ''}`}>
            <span className="sr-only">
              {clock(b.ts)}: {Math.round(b.value)} {unit}
            </span>
            <span className="bar-fill" style={{ height: `${Math.max(6, (b.value / top) * 100)}%` }} />
            <span className="bar-time" aria-hidden="true">
              {i % 3 === 0 ? clock(b.ts).replace(/:00/, '') : ''}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
