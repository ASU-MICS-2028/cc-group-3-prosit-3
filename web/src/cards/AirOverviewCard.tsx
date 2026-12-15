// Card 1, air quality (PM2.5): the picked place's monitor, or the worst one on All Accra, with a
// last hour | last 24 h | next 48 h switch. The forecast says which model made it.
import { useEffect, useState } from 'react';
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fetchHourlyHistory, fetchPredictions } from '../api';
import { DOMAINS, accraTime, levelOf } from '../domains';
import { SMOOTH_MS, smooth } from '../readings';
import { useNow } from '../pages/DomainPanel';
import { airStation, sensorsAt, type AllLive } from './cardData';
import { NoSensor, OverviewCard, Waiting, type CardProps } from './OverviewCard';
import { PLACE_NAMES, placeOfDevice, type SelectedLocation } from './places';

const INFO = DOMAINS.air_quality;
const FORECAST_STATION = 'aq-madina-001'; // the real station the model learnt from (ml/README.md)
type Span = '1h' | '24h' | '48h';
const SPAN_WORDS: Record<Span, string> = { '1h': '1h live', '24h': '24h hourly', '48h': '48h forecast' };
const LEVEL_COLOUR = { normal: 'var(--ok)', watch: 'var(--warn)', danger: 'var(--danger)' };

type Bars = { points: { t: number; value: number }[]; note: string } | { error: string } | null;

export function AirOverviewCard({ selectedLocation, liveData, onOpenDomain, onSelectLocation }: CardProps & { liveData: AllLive }) {
  const now = useNow();
  const state = sensorsAt('air_quality', selectedLocation, liveData.air_quality, now);
  const station = airStation(state);
  const [span, setSpan] = useState<Span>('1h');
  const bars = useBars(span, station, selectedLocation, liveData);
  const top = state.kind === 'sensors' ? state.sensors[0] : null;

  return (
    <OverviewCard domain="air_quality" title="Air quality (PM2.5)" location={selectedLocation} onOpenDomain={onOpenDomain}
      foot={top ? `${selectedLocation === 'all' ? `Worst now: ${placeName(top.id)}. ` : ''}${top.reading.source === 'openaq' ? 'Real OpenAQ station' : 'Simulated sensor'}` : undefined}>
      {state.kind === 'empty' && <NoSensor domain="air_quality" location={selectedLocation} nearest={state.nearest} onSelectLocation={onSelectLocation} />}
      {state.kind === 'waiting' && <Waiting />}
      {top && (
        <>
          <p className="ov-big">
            <span className={`ov-value level-${top.stale ? 'stale' : top.level}`}>{top.reading.value}</span>
            <small>{INFO.unit} · {top.stale ? 'no new reading' : INFO.levelWords[top.level]}</small>
          </p>
          <div className="ov-switch" role="group" aria-label="Time span">
            {(Object.keys(SPAN_WORDS) as Span[]).map((s) => (
              <button key={s} type="button" aria-pressed={span === s} onClick={() => setSpan(s)}>{SPAN_WORDS[s]}</button>
            ))}
          </div>
          <BarsChart bars={bars} span={span} />
        </>
      )}
    </OverviewCard>
  );
}

// The bars for the chosen span. The last hour comes from the live feed; 24 h and 48 h from the API.
function useBars(span: Span, station: string | null, location: SelectedLocation, live: AllLive): Bars {
  const [fetched, setFetched] = useState<Bars>(null);
  const forecastStation = location === 'all' ? FORECAST_STATION : station;

  useEffect(() => {
    if (span === '1h' || !station) return;
    let cancelled = false;
    setFetched(null);
    const now = new Date();
    const load = span === '24h'
      ? fetchHourlyHistory(station, new Date(now.getTime() - 24 * 3_600_000), now).then((rows) => ({
        points: rows.map((r) => ({ t: Date.parse(r.hour), value: Math.round(r.avg * 10) / 10 })),
        note: 'Hourly averages, last 24 h',
      }))
      : fetchPredictions(forecastStation!, 48).then((p) => ({
        points: p.points.map((x) => ({ t: Date.parse(x.ts), value: Math.round(x.pm25 * 10) / 10 })),
        note: `Forecast for ${placeName(p.station)} by ${p.model_version}` +
          (p.station === FORECAST_STATION ? '' : ' (trained on Madina only)') +
          // Madina's OpenAQ archive lags days behind: say the forecast starts in the past rather than let it pass for now.
          (p.points.length && Date.parse(p.points[0].ts) < Date.now() - 3_600_000 ? ', starting from its last reading, not from now' : ''),
      }));
    load.then((b) => !cancelled && setFetched(b), (e: Error) => !cancelled && setFetched({ error: e.message }));
    return () => {
      cancelled = true;
    };
  }, [span, station, forecastStation]);

  if (!station) return null;
  if (span === '1h') {
    // One bar per 5 minutes: the last smoothed value in each 5-minute slot.
    const slots = new Map<number, { t: number; value: number }>();
    for (const p of smooth(live.air_quality.byDevice[station] ?? [])) slots.set(Math.floor(p.t / SMOOTH_MS), p);
    return { points: [...slots.values()], note: '5-minute averages, last hour' };
  }
  return fetched;
}

function BarsChart({ bars, span }: { bars: Bars; span: Span }) {
  if (bars === null) return <p className="ov-note">Loading…</p>;
  if ('error' in bars) return <p className="ov-note">Couldn’t load this: {bars.error}</p>;
  if (bars.points.length === 0) return <p className="ov-note">No readings for this span yet.</p>;
  const label = (t: number) => (span === '48h'
    ? new Date(t).toLocaleString('en-GB', { timeZone: 'Africa/Accra', weekday: 'short', hour: '2-digit', minute: '2-digit' })
    : accraTime(t).slice(0, 5));
  return (
    <>
      <div className="ov-chart">
        <ResponsiveContainer>
          <BarChart data={bars.points} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
            <XAxis dataKey="t" tickFormatter={label} tick={{ fontSize: 10, fill: 'var(--ink-muted)' }} minTickGap={24} />
            <YAxis domain={[0, (max: number) => Math.ceil(Math.max(max, INFO.dangerFrom + 10))]} tick={{ fontSize: 10, fill: 'var(--ink-muted)' }} />
            <ReferenceLine y={INFO.watchFrom} stroke="var(--warn)" strokeDasharray="3 3" />
            <ReferenceLine y={INFO.dangerFrom} stroke="var(--danger)" strokeDasharray="3 3" />
            <Tooltip labelFormatter={(t) => label(Number(t))} formatter={(v) => [`${v} ${INFO.unit}`, 'PM2.5']} />
            <Bar dataKey="value" isAnimationActive={false}>
              {bars.points.map((p) => <Cell key={p.t} fill={LEVEL_COLOUR[levelOf(INFO, p.value)]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="ov-note">{bars.note}. Dashed lines: {INFO.watchFrom} at risk, {INFO.dangerFrom} unhealthy.</p>
    </>
  );
}

function placeName(deviceId: string): string {
  return PLACE_NAMES[placeOfDevice(deviceId) as SelectedLocation] ?? deviceId;
}
