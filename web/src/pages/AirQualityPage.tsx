// Air quality: the live panel, plus the 24 or 48 h PM2.5 forecast for one monitor.
import { useEffect, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fetchPredictions, type Prediction } from '../api';
import { DOMAINS, sensorLabels } from '../domains';
import type { LiveReadings } from '../useLiveReadings';
import { DomainView } from './DomainPanel';
import { accraWhen } from './helpers';
import './pages.css';

const AIR = DOMAINS.air_quality;
const TICK = { fill: 'var(--ink-muted)', fontSize: 12 };

export function AirQualityPage({ live }: { live: LiveReadings }) {
  return (
    <div className="page">
      <DomainView domain="air_quality" why="" live={live} />
      <ForecastPanel stations={Object.keys(live.lastSeen).filter((id) => id.startsWith('aq-')).sort()} />
    </div>
  );
}

function ForecastPanel({ stations }: { stations: string[] }) {
  const [station, setStation] = useState('aq-madina-001');
  const [horizon, setHorizon] = useState<24 | 48>(24);
  const [forecast, setForecast] = useState<Prediction | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setForecast(null);
    setError(null);
    fetchPredictions(station, horizon).then((p) => !cancelled && setForecast(p), (e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [station, horizon]);

  const labels = sensorLabels(AIR, stations.includes(station) ? stations : [...stations, station]);
  const points = (forecast?.points ?? []).map((p) => ({ t: Date.parse(p.ts), pm25: Math.round(p.pm25 * 10) / 10 }));

  return (
    <section className="glass page-card" aria-label="PM2.5 forecast">
      <div className="card-head">
        <h2 className="card-title">PM2.5 forecast</h2>
        <div className="page-controls">
          <label>Monitor{' '}
            <select value={station} onChange={(e) => setStation(e.target.value)}>
              {Object.entries(labels).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label>Hours ahead{' '}
            <select value={horizon} onChange={(e) => setHorizon(Number(e.target.value) as 24 | 48)}>
              <option value={24}>24</option>
              <option value={48}>48</option>
            </select>
          </label>
        </div>
      </div>
      {error ? <p className="season-error" role="alert">Couldn't load the forecast: {error}</p>
        : !forecast ? <p className="muted">Loading…</p>
        : (
          <>
            <div className="page-plot">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={points} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} scale="time" tick={TICK}
                    tickFormatter={(t) => accraWhen(new Date(t))} minTickGap={40} />
                  <YAxis tick={TICK} domain={[0, (max: number) => Math.ceil(Math.max(AIR.axisMax, max * 1.1))]} unit="" />
                  <Tooltip labelFormatter={(t) => accraWhen(new Date(Number(t)))} formatter={(v) => [`${v} ${AIR.unit}`, 'Forecast']} />
                  <ReferenceLine y={AIR.watchFrom} stroke="var(--warn)" strokeDasharray="4 4" label={{ value: AIR.levelWords.watch, fill: 'var(--warn)', fontSize: 11 }} />
                  <ReferenceLine y={AIR.dangerFrom} stroke="var(--danger)" strokeDasharray="4 4" label={{ value: AIR.levelWords.danger, fill: 'var(--danger)', fontSize: 11 }} />
                  <Line dataKey="pm25" stroke="var(--ink)" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            {points.length > 0 && points[0].t < Date.now() - 3_600_000 && (
              <p className="headline level-watch">
                This monitor's newest reading is old, so the forecast starts from it ({accraWhen(new Date(points[0].t))}), not from now.
              </p>
            )}
            <p className="season-hint">
              Model {forecast.model_version}. It was trained on the real Madina station only, so other monitors get the same model.
              Times are Accra time. The dashed lines are the same levels as the live chart.
            </p>
          </>
        )}
    </section>
  );
}
