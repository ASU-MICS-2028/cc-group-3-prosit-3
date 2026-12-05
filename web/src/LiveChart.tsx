// Focus + context: the sensor picked in the list is one bold, smoothed line; the others are faint grey behind it.
// Green / amber / red zones sit behind everything, so where the bold line is tells you what it means.
import { CartesianGrid, Label, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Reading } from './api';
import { accraTime, sensorLabels, type DomainInfo } from './domains';
import { smooth } from './readings';

const TICK = { fill: 'var(--ink-muted)', fontSize: 12 };

interface Props {
  info: DomainInfo;
  byDevice: Record<string, Reading[]>;
  selected: string | null;
}

export function LiveChart({ info, byDevice, selected }: Props) {
  const devices = Object.keys(byDevice).filter((id) => byDevice[id].length > 0);
  if (devices.length === 0) {
    return <div className="plot empty-plot">No readings in the last hour yet.</div>;
  }

  const series = Object.fromEntries(devices.map((id) => [id, smooth(byDevice[id])]));
  const all = devices.flatMap((id) => series[id]);
  const start = Math.min(...all.map((p) => p.t));
  const end = Math.max(...all.map((p) => p.t));
  const top = Math.ceil(Math.max(info.axisMax, ...all.map((p) => p.value * 1.1)));
  const ticks = timeTicks(start, end);

  const labels = sensorLabels(info, devices);
  const focus = selected && series[selected] ? selected : devices[0];
  const others = devices.filter((id) => id !== focus);

  return (
    <div className="chart-box">
      <div className="chart-head">
        <p className="chart-focus">{labels[focus]}</p>
        <ul className="zone-key" aria-label="Zones">
          <li><span className="zone-chip normal" aria-hidden="true" />{info.levelWords.normal}</li>
          <li><span className="zone-chip watch" aria-hidden="true" />{info.levelWords.watch}</li>
          <li><span className="zone-chip danger" aria-hidden="true" />{info.levelWords.danger}</li>
        </ul>
      </div>
      <p className="axis-unit" aria-hidden="true">{info.unit}</p>
      <div className="plot-live" role="img" aria-label={`${labels[focus]}: ${info.title.toLowerCase()} over the last hour, 5-minute average, on normal, watch and danger zones`}>
        <ResponsiveContainer width="100%" height={420}>
          <LineChart margin={{ top: 8, right: 12, bottom: 20, left: 4 }}>
            <ReferenceArea y1={0} y2={info.watchFrom} fill="var(--ok-bg)" fillOpacity={0.5} />
            <ReferenceArea y1={info.watchFrom} y2={info.dangerFrom} fill="var(--warn-bg)" fillOpacity={0.55} />
            <ReferenceArea y1={info.dangerFrom} y2={top} fill="var(--danger-bg)" fillOpacity={0.55} />
            <CartesianGrid stroke="var(--border)" strokeOpacity={0.15} vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={[start, end]}
              ticks={ticks}
              tickFormatter={(t: number) => accraTime(t).slice(0, 5)}
              stroke="var(--border)"
              tick={TICK}
            >
              <Label value="Time in Accra" position="bottom" offset={4} fill="var(--ink-muted)" fontSize={12} />
            </XAxis>
            <YAxis domain={[0, top]} allowDataOverflow width={44} stroke="var(--border)" tick={TICK} />
            <Tooltip
              labelFormatter={(t) => `Accra ${accraTime(Number(t)).slice(0, 5)}`}
              formatter={(value, name) => [`${value} ${info.unit}`, name]}
              contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--ink)', fontSize: 13 }}
            />
            {others.map((id) => (
              <Line key={id} name={labels[id]} data={series[id]} dataKey="value" stroke="var(--ink-muted)" strokeOpacity={0.35}
                strokeWidth={1.25} dot={false} activeDot={false} isAnimationActive={false} />
            ))}
            <Line key={focus} name={labels[focus]} data={series[focus]} dataKey="value" stroke="var(--ink)" strokeWidth={2.75}
              dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// Time labels on round minutes, spaced so there are about 3–7 of them whatever the span (a fresh start shows minutes).
export function timeTicks(start: number, end: number): number[] {
  const minute = 60 * 1000;
  const step = [1, 2, 5, 10, 15, 30].map((m) => m * minute).find((s) => (end - start) / s <= 7) ?? 60 * minute;
  const ticks: number[] = [];
  for (let t = Math.ceil(start / step) * step; t <= end; t += step) ticks.push(t);
  return ticks;
}
