// Air Quality detail page: worst-first live PM2.5 monitors, 1-hour LiveChart, and 24-48 h PM2.5 forecast.
import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Label,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ACCRA_PLACES,
  PLACE_IDS,
  placeIdOf,
  type AccraPlaceId,
  type SelectedLocation,
} from '../accraPlaces';
import { fetchPredictions, type PredictionResponse, type Reading } from '../api';
import {
  DOMAINS,
  TREND_TONE,
  accraTime,
  levelOf,
  placeOf,
  sensorLabels,
  summarise,
  trendOf,
  type Trend,
} from '../domains';
import { LiveChart } from '../LiveChart';
import { ago, isStale } from '../readings';
import type { AllDomainsLive } from '../shell/nav';

export interface AirQualityPageProps {
  live: AllDomainsLive;
  now: number;
  selectedLocation: SelectedLocation;
  onFocusLocation: (loc: AccraPlaceId) => void;
}

interface SensorRow {
  id: string;
  readings: Reading[];
  newest: Reading;
  stale: boolean;
}

const TREND_ARROW: Record<Trend, string> = { rising: '↑', steady: '→', falling: '↓' };
const TICK = { fill: 'var(--ink-muted)', fontSize: 12 };
const DEFAULT_AQ_STATIONS = PLACE_IDS.map((slug) => `aq-${slug}-001`);

function buildRows(
  byDevice: Record<string, Reading[]>,
  lastSeen: Record<string, Reading>,
  now: number,
): SensorRow[] {
  const ids = [...new Set([...Object.keys(lastSeen), ...Object.keys(byDevice)])];
  const rows: SensorRow[] = [];
  for (const id of ids) {
    const readings = byDevice[id] ?? [];
    const newest = readings[readings.length - 1] ?? lastSeen[id];
    if (newest) rows.push({ id, readings, newest, stale: isStale(newest, now) });
  }
  const byValue = (a: SensorRow, b: SensorRow) => b.newest.value - a.newest.value;
  return [
    ...rows.filter((r) => !r.stale).sort(byValue),
    ...rows.filter((r) => r.stale).sort(byValue),
  ];
}

function formatAccraShort(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Africa/Accra',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatAxisHour(t: number): string {
  return new Date(t).toLocaleString('en-GB', {
    timeZone: 'Africa/Accra',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
  });
}

export function AirQualityPage({
  live,
  now,
  selectedLocation,
  onFocusLocation,
}: AirQualityPageProps) {
  const info = DOMAINS.air_quality;
  const byDevice = live.byDomain.air_quality;
  const lastSeen = live.lastSeenByDomain.air_quality;
  const rows = useMemo(() => buildRows(byDevice, lastSeen, now), [byDevice, lastSeen, now]);
  const labels = useMemo(
    () => sensorLabels(info, rows.map((r) => r.id)),
    [info, rows],
  );

  const [picked, setPicked] = useState<string | null>(null);

  // Respect selectedLocation if the user hasn't picked a specific sensor yet
  const locationSensor =
    selectedLocation !== 'all'
      ? rows.find((r) => placeIdOf(r.id) === selectedLocation)?.id ?? null
      : null;
  const selected =
    (picked && (byDevice[picked]?.length || lastSeen[picked]) ? picked : null) ??
    locationSensor ??
    rows.find((r) => r.readings.length > 0)?.id ??
    rows[0]?.id ??
    null;

  const focusPlace: AccraPlaceId =
    (selected ? placeIdOf(selected) : null) ??
    (selectedLocation !== 'all' ? selectedLocation : 'madina');

  // Available aq-* stations for the forecast selector
  const stations = useMemo(() => {
    const liveIds = rows.map((r) => r.id).filter((id) => id.startsWith('aq-'));
    return [...new Set(['aq-madina-001', ...liveIds, ...DEFAULT_AQ_STATIONS])];
  }, [rows]);

  const defaultStation =
    selected && selected.startsWith('aq-')
      ? selected
      : selectedLocation !== 'all'
        ? `aq-${selectedLocation}-001`
        : 'aq-madina-001';

  const [forecastStation, setForecastStation] = useState<string>(defaultStation);
  const [horizon, setHorizon] = useState<24 | 48>(24);
  const [prediction, setPrediction] = useState<PredictionResponse | null>(null);
  const [forecastLoading, setForecastLoading] = useState<boolean>(false);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  // Keep forecast station synced if user selects a different location before manually overriding
  useEffect(() => {
    if (selectedLocation !== 'all') {
      const candidate = `aq-${selectedLocation}-001`;
      if (stations.includes(candidate)) setForecastStation(candidate);
    }
  }, [selectedLocation, stations]);

  useEffect(() => {
    let cancelled = false;
    setForecastLoading(true);
    setForecastError(null);
    fetchPredictions(forecastStation, horizon)
      .then((res) => {
        if (!cancelled) {
          setPrediction(res);
          setForecastError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPrediction(null);
          setForecastError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (!cancelled) setForecastLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [forecastStation, horizon, retryTick]);

  const freshRows = rows.filter((r) => !r.stale);
  const silentCount = rows.length - freshRows.length;
  const verdict = summarise(
    info,
    Object.fromEntries(freshRows.map((r) => [r.id, [r.newest]])),
  );
  const nothingRecent = rows.length > 0 && rows.every((r) => r.readings.length === 0);

  // Forecast derived stats
  const forecastSeries = useMemo(() => {
    if (!prediction) return [];
    return prediction.points
      .map((p) => ({ t: Date.parse(p.ts), ts: p.ts, pm25: Math.round(p.pm25 * 10) / 10 }))
      .filter((p) => !Number.isNaN(p.t));
  }, [prediction]);

  const peakPoint = useMemo(() => {
    if (forecastSeries.length === 0) return null;
    return forecastSeries.reduce((best, cur) => (cur.pm25 > best.pm25 ? cur : best));
  }, [forecastSeries]);

  const forecastTop = useMemo(() => {
    const maxVal = peakPoint ? peakPoint.pm25 * 1.15 : info.axisMax;
    return Math.ceil(Math.max(info.axisMax, maxVal));
  }, [peakPoint, info.axisMax]);

  const peakLevel = peakPoint ? levelOf(info, peakPoint.pm25) : null;

  return (
    <div className="page-shell" aria-label="Air quality monitoring and forecast">
      <header className="page-head">
        <div>
          <h1 className="page-title">Air quality (PM2.5)</h1>
          <p className="page-sub">
            Live 1-minute monitors across Accra neighbourhoods · US EPA indicative thresholds &amp; 24–48 h forecast
          </p>
        </div>
        <div className="row">
          {live.updatedAt && (
            <span className="chip">Updated {accraTime(live.updatedAt).slice(0, 5)} GMT</span>
          )}
          <button
            type="button"
            className="btn ghost small"
            onClick={() => onFocusLocation(focusPlace)}
          >
            View {ACCRA_PLACES[focusPlace].name} on 3D map
          </button>
        </div>
      </header>

      {/* Top card: Worst-first monitor list + LiveChart */}
      <section className="page-card glass chart" aria-live="polite">
        <div className="card-head">
          <h2 className="card-title">{info.title} — last hour</h2>
          <span className={`badge ${live.mode === 'push' ? 'live' : live.mode === 'polling' ? 'warn' : 'stale'}`}>
            {live.mode === 'push' ? 'Live, instant' : live.mode === 'polling' ? 'Live, every 5 s' : 'Connecting…'}
          </span>
        </div>

        {rows.length > 0 && (
          freshRows.length === 0 ? (
            <p className="headline level-watch">
              <i className="ico i-clock" aria-hidden="true" />
              <span>
                All {rows.length} air monitors are stale (no reading in the last 3 min). Showing last known values.
              </span>
            </p>
          ) : verdict ? (
            <p className={`headline level-${verdict.level}`}>
              <i className={`ico ${verdict.level === 'normal' ? 'i-check' : 'i-alert'}`} aria-hidden="true" />
              <span>
                {verdict.text}
                {silentCount > 0 ? ` ${silentCount} ${silentCount === 1 ? 'air sensor is' : 'air sensors are'} stale (>3 min).` : ''}
              </span>
            </p>
          ) : null
        )}

        <div className="panel-body">
          {rows.length === 0 ? (
            <p className="muted">Waiting for air quality sensor readings…</p>
          ) : (
            <div className="sensor-box">
              <p className="list-head" aria-hidden="true">
                <span>Latest</span>
                <span>{info.unit}</span>
              </p>
              <p className="legend" aria-hidden="true">
                <span className="level-normal">{info.levelWords.normal}</span> ·{' '}
                <span className="level-watch">{info.levelWords.watch}</span> ·{' '}
                <span className="level-danger">{info.levelWords.danger}</span>
                <span className="legend-trend">↑ worse · → steady · ↓ better</span>
              </p>
              <ul
                className="sensor-list"
                aria-label="Air monitors, worst first, in µg/m³. Pick one to highlight on the chart."
              >
                {rows.map(({ id, readings, newest, stale }) => {
                  const level = levelOf(info, newest.value);
                  const trend = stale ? null : trendOf(info, readings);
                  const placeSlug = placeIdOf(id);
                  const words = stale
                    ? `Last reading ${ago(newest.ts, now)} ago: ${newest.value} ${info.unit}. Sensor may be offline.`
                    : `${newest.value} ${info.unit}, ${info.levelWords[level]}${trend ? `, ${info.trendWords[trend].toLowerCase()}` : ''}`;
                  return (
                    <li key={id} className="row between" style={{ gap: '4px', flexWrap: 'nowrap' }}>
                      <button
                        type="button"
                        className={`sensor-row${id === selected ? ' selected' : ''}${stale ? ' stale' : ''}`}
                        aria-pressed={id === selected}
                        onClick={() => {
                          setPicked(id);
                          if (id.startsWith('aq-')) setForecastStation(id);
                        }}
                        title={words}
                      >
                        <span className="sensor-name">
                          {labels[id]}
                          {stale && <span className="stale-note">{ago(newest.ts, now)} ago</span>}
                        </span>
                        <span className={`sensor-value level-${stale ? 'stale' : level}`}>
                          {newest.value}
                        </span>
                        <i
                          className={`ico ${stale ? 'i-clock level-stale' : `level-${level} ${level === 'normal' ? 'i-check' : 'i-alert'}`}`}
                          aria-hidden="true"
                        />
                        <span className={`trend tone-${trend ? TREND_TONE[trend] : 'neutral'}`} aria-hidden="true">
                          {trend ? TREND_ARROW[trend] : ''}
                        </span>
                        <span className="sr-only">{words}</span>
                      </button>
                      {placeSlug && (
                        <button
                          type="button"
                          className="btn ghost small"
                          title={`Focus ${ACCRA_PLACES[placeSlug].name} on 3D map`}
                          onClick={() => onFocusLocation(placeSlug)}
                        >
                          Map
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {nothingRecent ? (
            <div className="plot empty-plot stale-plot">
              <i className="ico lg i-clock" aria-hidden="true" />
              <p><strong>No air readings in the last hour.</strong></p>
              <p>Last reading {ago(rows[0].newest.ts, now)} ago.</p>
            </div>
          ) : (
            <LiveChart info={info} byDevice={byDevice} selected={selected} />
          )}
        </div>

        <footer className="panel-foot">
          <span>{info.howToRead}</span>
        </footer>
      </section>

      {/* Bottom card: 24-48 h PM2.5 Forecast */}
      <section className="page-card glass chart" aria-label="PM2.5 24 to 48 hour forecast">
        <div className="card-head">
          <div>
            <h2 className="card-title">24–48 h PM2.5 forecast</h2>
            <p className="page-sub">
              Hourly outlook from <code>/predictions/pm25</code> with US EPA reference bands (35.5 / 55.5 µg/m³)
            </p>
          </div>
          <div className="row">
            <label className="row" style={{ gap: '8px', fontSize: '0.8125rem' }}>
              <span className="muted">Station</span>
              <select
                value={forecastStation}
                onChange={(e) => setForecastStation(e.target.value)}
                aria-label="Forecast station"
                style={{
                  font: 'inherit',
                  padding: '6px 10px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--ink)',
                }}
              >
                {stations.map((st) => (
                  <option key={st} value={st}>
                    {placeOf(st)} ({st})
                  </option>
                ))}
              </select>
            </label>

            <div className="pill-tabs" role="tablist" aria-label="Forecast horizon">
              <button
                type="button"
                role="tab"
                className={`chip${horizon === 24 ? ' active' : ''}`}
                aria-selected={horizon === 24}
                onClick={() => setHorizon(24)}
              >
                24 h
              </button>
              <button
                type="button"
                role="tab"
                className={`chip${horizon === 48 ? ' active' : ''}`}
                aria-selected={horizon === 48}
                onClick={() => setHorizon(48)}
              >
                48 h
              </button>
            </div>
          </div>
        </div>

        {forecastLoading && <p className="muted">Loading {horizon} h forecast for {placeOf(forecastStation)}…</p>}

        {forecastError && (
          <div className="alert warn" role="alert">
            <span aria-hidden="true">!</span>
            <div className="row between" style={{ width: '100%' }}>
              <div>
                <p className="title">Forecast unavailable for {placeOf(forecastStation)}</p>
                <p className="when">{forecastError}</p>
              </div>
              <button
                type="button"
                className="btn ghost small"
                onClick={() => setRetryTick((n) => n + 1)}
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {!forecastLoading && !forecastError && prediction && forecastSeries.length > 0 && (
          <>
            <div className="row between" style={{ flexWrap: 'wrap', gap: '12px' }}>
              <div className="row" style={{ gap: '12px', flexWrap: 'wrap' }}>
                {peakPoint && peakLevel && (
                  <div className="row" style={{ gap: '8px' }}>
                    <span className="muted" style={{ fontSize: '0.8125rem' }}>Peak forecast:</span>
                    <strong style={{ fontSize: '1.125rem', fontVariantNumeric: 'tabular-nums' }}>
                      {peakPoint.pm25} µg/m³
                    </strong>
                    <span
                      className={`badge ${peakLevel === 'danger' ? 'danger' : peakLevel === 'watch' ? 'warn' : 'ok'}`}
                    >
                      {info.levelWords[peakLevel]}
                    </span>
                    <span className="muted" style={{ fontSize: '0.8125rem' }}>
                      at {formatAccraShort(peakPoint.ts)} GMT
                    </span>
                  </div>
                )}
              </div>
              <div className="row" style={{ gap: '8px' }}>
                <span className="chip" title="Model version returned by the API">
                  Model: <strong>{prediction.model_version}</strong>
                </span>
                {placeIdOf(prediction.station) && (
                  <button
                    type="button"
                    className="btn ghost small"
                    onClick={() => onFocusLocation(placeIdOf(prediction.station)!)}
                  >
                    Focus {placeOf(prediction.station)}
                  </button>
                )}
              </div>
            </div>

            <div
              className="plot-live"
              style={{ minHeight: 300 }}
              role="img"
              aria-label={`PM2.5 ${horizon}-hour forecast for ${placeOf(prediction.station)}`}
            >
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={forecastSeries} margin={{ top: 10, right: 16, bottom: 24, left: 4 }}>
                  <ReferenceArea y1={0} y2={info.watchFrom} fill="var(--ok-bg)" fillOpacity={0.45} />
                  <ReferenceArea y1={info.watchFrom} y2={info.dangerFrom} fill="var(--warn-bg)" fillOpacity={0.5} />
                  <ReferenceArea y1={info.dangerFrom} y2={forecastTop} fill="var(--danger-bg)" fillOpacity={0.5} />
                  <ReferenceLine
                    y={info.watchFrom}
                    stroke="var(--warn)"
                    strokeDasharray="4 4"
                    label={{ value: '35.5 At risk', position: 'insideTopRight', fill: 'var(--warn)', fontSize: 11 }}
                  />
                  <ReferenceLine
                    y={info.dangerFrom}
                    stroke="var(--danger)"
                    strokeDasharray="4 4"
                    label={{ value: '55.5 Unhealthy', position: 'insideTopRight', fill: 'var(--danger)', fontSize: 11 }}
                  />
                  <CartesianGrid stroke="var(--border)" strokeOpacity={0.18} vertical={false} />
                  <XAxis
                    dataKey="t"
                    type="number"
                    scale="time"
                    domain={['dataMin', 'dataMax']}
                    tickFormatter={(t: number) => formatAxisHour(t)}
                    stroke="var(--border)"
                    tick={TICK}
                    minTickGap={32}
                  >
                    <Label
                      value="Forecast time in Accra (GMT)"
                      position="bottom"
                      offset={6}
                      fill="var(--ink-muted)"
                      fontSize={12}
                    />
                  </XAxis>
                  <YAxis
                    domain={[0, forecastTop]}
                    width={46}
                    stroke="var(--border)"
                    tick={TICK}
                  />
                  <Tooltip
                    labelFormatter={(t) => `Accra ${formatAccraShort(new Date(Number(t)).toISOString())} GMT`}
                    formatter={(value) => [`${value} µg/m³`, 'Forecast PM2.5']}
                    contentStyle={{
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      color: 'var(--ink)',
                      fontSize: 13,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="pm25"
                    stroke="var(--ink)"
                    strokeWidth={2.5}
                    fill="var(--ink)"
                    fillOpacity={0.12}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <footer className="panel-foot">
              <span>
                Honest model disclosure: served by <code>{prediction.model_version}</code>
                {prediction.model_version.includes('naive')
                  ? ' (seasonal 24 h persistence fallback — trained model artifact not loaded on server).'
                  : ' (trained on Madina OpenAQ station 3025587 history; applied across pilot stations).'}
              </span>
            </footer>
          </>
        )}

        {!forecastLoading && !forecastError && prediction && forecastSeries.length === 0 && (
          <p className="muted">No forecast points returned for {placeOf(forecastStation)}.</p>
        )}
      </section>
    </div>
  );
}
