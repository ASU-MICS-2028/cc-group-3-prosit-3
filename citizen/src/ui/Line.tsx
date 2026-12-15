/** A small area chart of hourly values, with an optional dashed reference line (a warning line, a guideline). */
export function Line({
  values,
  max,
  refLine,
  refLabel,
  tone = 'accent',
  label,
}: {
  values: number[];
  max: number;
  refLine?: number;
  refLabel?: string;
  tone?: string;
  label: string;
}) {
  if (values.length < 2) return null;
  const top = Math.max(max, ...values, refLine ?? 0) * 1.05;
  const w = 300;
  const h = 90;
  const x = (i: number) => (i / (values.length - 1)) * w;
  const y = (v: number) => h - (v / top) * h;
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <figure className={`line tone-${tone}`}>
      <svg viewBox={`0 0 ${w} ${h + 2}`} preserveAspectRatio="none" role="img" aria-label={label}>
        <path d={`${line} L${w},${h} L0,${h} Z`} className="line-area" />
        <path d={line} className="line-stroke" vectorEffect="non-scaling-stroke" />
        {refLine !== undefined && (
          <line
            x1="0"
            x2={w}
            y1={y(refLine)}
            y2={y(refLine)}
            className="line-ref"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      {refLabel && <figcaption className="line-ref-label">{refLabel}</figcaption>}
    </figure>
  );
}
