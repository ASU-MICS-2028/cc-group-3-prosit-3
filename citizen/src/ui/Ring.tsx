import type { Tone } from '../logic/air';

/** A round gauge: the arc fills with `value / max`, coloured by tone, with the number in the middle and the band's name under it. */
export function Ring({
  value,
  max,
  tone,
  label,
  unit,
  size = 148,
}: {
  value: number;
  max: number;
  tone: Tone;
  label: string;
  unit: string;
  size?: number;
}) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const sweep = 0.75; // a 270° arc, open at the bottom
  const frac = Math.min(1, Math.max(0, value / max));
  return (
    <div className={`ring-box tone-${tone}`}>
      <div className="ring" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r={r} className="ring-track" strokeDasharray={`${c * sweep} ${c}`} />
          <circle cx="50" cy="50" r={r} className="ring-fill" strokeDasharray={`${c * sweep * frac} ${c}`} />
        </svg>
        <div className="ring-text">
          <strong>{Math.round(value)}</strong>
          <span className="ring-unit">{unit}</span>
        </div>
      </div>
      <span className="ring-label">{label}</span>
    </div>
  );
}
