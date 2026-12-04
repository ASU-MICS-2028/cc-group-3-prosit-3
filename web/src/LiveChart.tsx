// The line chart: one line per device, time along the bottom, optional warning line.
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Reading } from './api';
import { accraTime, deviceLabel, type DomainInfo } from './domains';

// Line colours from the design tokens, so they follow the light/dark theme.
const LINE_COLOURS = ['var(--focus)', 'var(--ok)', 'var(--warn)', 'var(--ink)', 'var(--ink-muted)'];

// Same colour for a sensor's line and its latest-value card. Red is kept for the warning line only.
export function lineColour(index: number): string {
  return LINE_COLOURS[index % LINE_COLOURS.length];
}

const TICK = { fill: 'var(--ink-muted)', fontSize: 12 };

interface Props {
  info: DomainInfo;
  byDevice: Record<string, Reading[]>;
}

export function LiveChart({ info, byDevice }: Props) {
  const devices = Object.keys(byDevice).sort();
  const hasPoints = devices.some((id) => byDevice[id].length > 0);

  if (!hasPoints) {
    return <div className="plot empty-plot">No readings in the last hour yet.</div>;
  }

  return (
    <div className="plot-live" role="img" aria-label={`${info.title}, one line per sensor`}>
      <ResponsiveContainer width="100%" height={340}>
        <LineChart margin={{ top: 16, right: 24, bottom: 8, left: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeOpacity={0.35} />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(t: number) => accraTime(t).slice(0, 5)}
            stroke="var(--border)"
            tick={TICK}
          />
          <YAxis unit={` ${info.unit}`} width={80} stroke="var(--border)" tick={TICK} />
          <Tooltip
            labelFormatter={(t) => `Accra ${accraTime(Number(t))}`}
            formatter={(value) => [`${value} ${info.unit}`]}
            contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--ink)' }}
          />
          <Legend />
          {info.warningLine && (
            <ReferenceLine
              y={info.warningLine.value}
              stroke="var(--danger)"
              strokeDasharray="6 4"
              strokeWidth={2}
              label={{ value: info.warningLine.label, position: 'insideTopRight', fill: 'var(--danger)', fontWeight: 500, fontSize: 12 }}
            />
          )}
          {devices.map((id, i) => (
            <Line
              key={id}
              name={deviceLabel(id)}
              data={byDevice[id].map((r) => ({ t: Date.parse(r.ts), value: r.value }))}
              dataKey="value"
              stroke={lineColour(i)}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
