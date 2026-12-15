import type { ReactNode } from 'react';
import type { Tone } from '../logic/air';
import { Icon, type IconName } from './Icon';

/** A small pill. `muted` is for things that carry no level, like an old reading or a label. */
export function Chip({ tone, children }: { tone: Tone | 'muted'; children: ReactNode }) {
  return (
    <span className={`chip tone-${tone}`}>
      <span className="chip-dot" aria-hidden="true" />
      {children}
    </span>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="section-title">
      <h2>{children}</h2>
      {action}
    </div>
  );
}

/** A short list of things to do, each with a tick. */
export function Todo({ items }: { items: string[] }) {
  return (
    <ul className="todo">
      {items.map((t) => (
        <li key={t}>
          <span className="todo-mark" aria-hidden="true">
            <Icon name="check" size={16} />
          </span>
          {t}
        </li>
      ))}
    </ul>
  );
}

export function Empty({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} size={28} />
      <p>{children}</p>
    </div>
  );
}

/** A thin bar showing how full something is, with an optional mark (the warning line). */
export function Meter({
  value,
  max,
  tone,
  mark,
  label,
}: {
  value: number;
  max: number;
  tone: Tone;
  mark?: number;
  label: string;
}) {
  return (
    <div className={`meter tone-${tone}`} role="img" aria-label={label}>
      <span className="meter-fill" style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
      {mark !== undefined && <span className="meter-mark" style={{ left: `${(mark / max) * 100}%` }} />}
    </div>
  );
}
