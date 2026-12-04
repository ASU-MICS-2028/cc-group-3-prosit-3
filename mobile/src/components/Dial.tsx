/** Round dial from the design system (design/components.css `.dial`). */

const RADIUS = 78;
const CENTRE = 100;
const START_DEG = 135; // bottom left
const SWEEP_DEG = 270; // to bottom right, clockwise

interface DialProps {
  value: number;
  max: number;
  unit: string;
  /** Read out by screen readers, e.g. "Fine dust (PM2.5)". */
  label: string;
}

export function Dial({ value, max, unit, label }: DialProps) {
  const fraction = clamp(value / max, 0, 1);
  const start = pointAt(0);
  const end = pointAt(1);
  const current = pointAt(fraction);
  const largeArc = SWEEP_DEG * fraction > 180 ? 1 : 0;
  const shown = Math.round(value);

  return (
    <div className="dial" role="img" aria-label={`${label}: ${shown} ${unit}`}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <path className="track" d={arc(start, end, 1)} />
        {fraction > 0 && <path className="val" d={arc(start, current, largeArc)} />}
        <circle className="handle" cx={current.x} cy={current.y} r="9" />
      </svg>
      <div className="dial-center">
        <span className="dial-value">{shown}</span>
        <span className="dial-unit">{unit}</span>
      </div>
    </div>
  );
}

interface Point {
  x: number;
  y: number;
}

function pointAt(fraction: number): Point {
  const radians = ((START_DEG + SWEEP_DEG * fraction) * Math.PI) / 180;
  return {
    x: round1(CENTRE + RADIUS * Math.cos(radians)),
    y: round1(CENTRE + RADIUS * Math.sin(radians)),
  };
}

function arc(from: Point, to: Point, largeArc: 0 | 1): string {
  return `M${from.x} ${from.y} A${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${to.x} ${to.y}`;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
