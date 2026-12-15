// Overview Card 1 (wide left): Live PM2.5, 24 h hourly history, and 48 h forecast in an interactive SVG capsule chart.
import { useEffect, useMemo, useState } from 'react';
import {
  ACCRA_PLACES,
  PLACE_IDS,
  placeIdOf,
  type AccraPlaceId,
  type SelectedLocation,
} from '../accraPlaces';
import {
  fetchHourlyHistory,
  fetchPredictions,
  staleForecastStart,
  type OpenDataRow,
  type PredictionResponse,
  type Reading,
} from '../api';
import { DOMAINS, levelOf } from '../domains';
import { ago, isStale } from '../readings';
import type { AllDomainsLive } from '../shell/nav';
import { latestReadingsForLocation } from './overviewFilter';

export interface AirOverviewCardProps {
  selectedLocation: SelectedLocation;
  live: AllDomainsLive;
  now: number;
  onOpenAir: () => void;
  onSelectLocation: (loc: SelectedLocation) => void;
}

type AirTab = 'live' | '24h' | 'forecast';

interface CapsuleBar {
  key: string;
  label: string;
  value: number;
  detail: string;
  stale?: boolean;
  placeId?: AccraPlaceId;
}

const SHORT_PLACE: Record<AccraPlaceId, string> = {
  makola: 'Makola',
  jamestown: 'Jamestown',
  nima: 'Nima',
  'asylum-down': 'Asylum',
  'east-legon': 'E. Legon',
  madina: 'Madina',
};

const EPA_WATCH = DOMAINS.air_quality.watchFrom; // 35.5
const EPA_DANGER = DOMAINS.air_quality.dangerFrom; // 55.5
const FALLBACK_FORECAST_STATION = 'aq-madina-001';

function formatAccraHM(isoOrMs: string | number): string {
  return new Date(isoOrMs).toLocaleTimeString('en-GB', {
    timeZone: 'Africa/Accra',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatAccraHour(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-GB', {
    timeZone: 'Africa/Accra',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/** Group a single monitor's recent readings into 5-minute buckets (up to 10 buckets, oldest first). */
function buildFiveMinBuckets(readings: Reading[], fallback: Reading | undefined): CapsuleBar[] {
  const list = readings.length > 0 ? readings : fallback ? [fallback] : [];
  if (list.length === 0) return [];

  const BUCKET_MS = 5 * 60 * 1000;
  const buckets = new Map<number, { sum: number; count: number }>();
  for (const r of list) {
    const t = Date.parse(r.ts);
    if (Number.isNaN(t)) continue;
    const key = Math.floor(t / BUCKET_MS) * BUCKET_MS;
    const entry = buckets.get(key) ?? { sum: 0, count: 0 };
    entry.sum += r.value;
    entry.count += 1;
    buckets.set(key, entry);
  }

  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .slice(-10)
    .map(([ts, { sum, count }]) => {
      const avg = round1(sum / count);
      const label = formatAccraHM(ts);
      return {
        key: String(ts),
        label,
        value: avg,
        detail: `${label} GMT · ${avg} µg/m³`,
      };
    });
}

/** Aggregate 48 h hourly forecast points into 6-hour slots (up to 8 bars). */
function buildForecastSlots(prediction: PredictionResponse): CapsuleBar[] {
  const pts = prediction.points.filter((p) => !Number.isNaN(Date.parse(p.ts)));
  if (pts.length === 0) return [];

  const slotSize = 6;
  const bars: CapsuleBar[] = [];
  for (let i = 0; i < pts.length; i += slotSize) {
    const chunk = pts.slice(i, i + slotSize);
    const avg = round1(chunk.reduce((s, p) => s + p.pm25, 0) / chunk.length);
    const peak = round1(Math.max(...chunk.map((p) => p.pm25)));
    const endHour = Math.min(pts.length, i + chunk.length);
    const clock = formatAccraHour(chunk[0].ts);
    bars.push({
      key: `${chunk[0].ts}-${endHour}`,
      label: `+${endHour}h`,
      value: avg,
      detail: `+${endHour}h (${clock} GMT) · avg ${avg} / peak ${peak} µg/m³`,
    });
  }
  return bars.slice(0, 8);
}

export function AirOverviewCard({
  selectedLocation,
  live,
  now,
  onOpenAir,
  onSelectLocation,
}: AirOverviewCardProps) {
  const [tab, setTab] = useState<AirTab>('live');
  const [activeIdx, setActiveIdx] = useState<number>(0);

  const [hourlyRows, setHourlyRows] = useState<OpenDataRow[]>([]);
  const [hourlyStation, setHourlyStation] = useState<string>('');
  const [hourlyLoading, setHourlyLoading] = useState(false);
  const [hourlyError, setHourlyError] = useState<string | null>(null);

  const [prediction, setPrediction] = useState<PredictionResponse | null>(null);
  const [forecastFallbackUsed, setForecastFallbackUsed] = useState(false);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);

  const scopedLatest = useMemo(
    () =>
      latestReadingsForLocation(
        live.byDomain.air_quality,
        live.lastSeenByDomain.air_quality,
        selectedLocation,
      ),
    [live.byDomain.air_quality, live.lastSeenByDomain.air_quality, selectedLocation],
  );

  // Determine the primary aq-* device for 24h & 48h queries.
  const focusedDeviceId = useMemo(() => {
    if (selectedLocation !== 'all') {
      return scopedLatest[0]?.device_id ?? `aq-${selectedLocation}-001`;
    }
    return scopedLatest[0]?.device_id ?? 'aq-makola-001';
  }, [selectedLocation, scopedLatest]);

  // Fetch 24h hourly history when the 24h pill is active.
  useEffect(() => {
    if (tab !== '24h') return;
    let cancelled = false;
    setHourlyLoading(true);
    setHourlyError(null);

    const to = new Date();
    const from = new Date(to.getTime() - 24 * 60 * 60 * 1000);

    fetchHourlyHistory(focusedDeviceId, from, to)
      .then(async (rows) => {
        if (cancelled) return;
        if (rows.length > 0 || focusedDeviceId === FALLBACK_FORECAST_STATION) {
          setHourlyRows(rows);
          setHourlyStation(focusedDeviceId);
          return;
        }
        // If no hourly buckets yet for selected station on 'all', try Madina OpenAQ station.
        if (selectedLocation === 'all') {
          const fallbackRows = await fetchHourlyHistory(FALLBACK_FORECAST_STATION, from, to).catch(() => []);
          if (cancelled) return;
          setHourlyRows(fallbackRows);
          setHourlyStation(fallbackRows.length > 0 ? FALLBACK_FORECAST_STATION : focusedDeviceId);
        } else {
          setHourlyRows([]);
          setHourlyStation(focusedDeviceId);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setHourlyRows([]);
        setHourlyStation(focusedDeviceId);
        setHourlyError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setHourlyLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tab, focusedDeviceId, selectedLocation]);

  // Fetch 48h PM2.5 forecast when Forecast pill is active, falling back to Madina OpenAQ if needed.
  useEffect(() => {
    if (tab !== 'forecast') return;
    let cancelled = false;
    setForecastLoading(true);
    setForecastError(null);
    setForecastFallbackUsed(false);

    const primaryStation =
      selectedLocation === 'all' ? FALLBACK_FORECAST_STATION : focusedDeviceId;

    fetchPredictions(primaryStation, 48)
      .then((res) => {
        if (!cancelled) setPrediction(res);
      })
      .catch(async (err) => {
        if (cancelled) return;
        if (primaryStation !== FALLBACK_FORECAST_STATION) {
          try {
            const fallback = await fetchPredictions(FALLBACK_FORECAST_STATION, 48);
            if (!cancelled) {
              setPrediction(fallback);
              setForecastFallbackUsed(true);
              setForecastError(null);
            }
            return;
          } catch (fallbackErr) {
            if (!cancelled) {
              setPrediction(null);
              setForecastError(fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr));
            }
            return;
          }
        }
        setPrediction(null);
        setForecastError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setForecastLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tab, focusedDeviceId, selectedLocation]);

  // Build bars for the active tab.
  const bars: CapsuleBar[] = useMemo(() => {
    if (tab === 'live') {
      if (selectedLocation === 'all') {
        // Order across canonical Accra neighbourhoods that have live readings.
        const byPlace = new Map<AccraPlaceId, Reading>();
        for (const r of scopedLatest) {
          const slug = placeIdOf(r.device_id);
          if (slug && !byPlace.has(slug)) byPlace.set(slug, r);
        }
        return PLACE_IDS.filter((slug) => byPlace.has(slug)).map((slug) => {
          const r = byPlace.get(slug)!;
          const stale = isStale(r, now);
          const level = levelOf(DOMAINS.air_quality, r.value);
          return {
            key: r.device_id,
            label: SHORT_PLACE[slug],
            value: round1(r.value),
            stale,
            placeId: slug,
            detail: stale
              ? `${ACCRA_PLACES[slug].name} · ${round1(r.value)} µg/m³ (stale ${ago(r.ts, now)})`
              : `${ACCRA_PLACES[slug].name} · ${round1(r.value)} µg/m³ · ${DOMAINS.air_quality.levelWords[level]}`,
          };
        });
      }

      const deviceId = scopedLatest[0]?.device_id ?? `aq-${selectedLocation}-001`;
      const history = live.byDomain.air_quality[deviceId] ?? [];
      return buildFiveMinBuckets(history, scopedLatest[0]);
    }

    if (tab === '24h') {
      return hourlyRows.slice(-11).map((row) => {
        const val = round1(row.avg);
        const hr = formatAccraHour(row.hour);
        const level = levelOf(DOMAINS.air_quality, val);
        return {
          key: row.hour,
          label: hr.slice(0, 2) + 'h',
          value: val,
          detail: `${hr} GMT · avg ${val} µg/m³ (${DOMAINS.air_quality.levelWords[level]})`,
        };
      });
    }

    return prediction ? buildForecastSlots(prediction) : [];
  }, [tab, selectedLocation, scopedLatest, live.byDomain.air_quality, now, hourlyRows, prediction]);

  // Keep activeIdx clamped to valid bar range; default to worst bar on tab/location switch.
  useEffect(() => {
    if (bars.length === 0) {
      setActiveIdx(0);
      return;
    }
    let worst = bars.length - 1;
    let bestVal = -Infinity;
    bars.forEach((b, i) => {
      if (b.value >= bestVal) {
        bestVal = b.value;
        worst = i;
      }
    });
    setActiveIdx(worst);
  }, [tab, selectedLocation, bars.length]);

  const safeIdx = bars.length > 0 ? Math.min(activeIdx, bars.length - 1) : -1;
  const activeBar = safeIdx >= 0 ? bars[safeIdx] : null;

  // Subtitle describing exact scope honestly.
  const subtitle = useMemo(() => {
    const stale = tab === 'forecast' && prediction ? staleForecastStart(prediction) : null;
    if (stale) return `Forecast from the last reading: starts ${stale}, not now`;
    if (selectedLocation === 'all') {
      const count = scopedLatest.length || PLACE_IDS.length;
      if (tab === '24h' && hourlyStation) return `24 h hourly · ${hourlyStation}`;
      if (tab === 'forecast' && prediction) return `48 h forecast · ${prediction.station}`;
      return `All ${count} Accra monitors`;
    }
    const placeName = ACCRA_PLACES[selectedLocation].name;
    if (tab === 'forecast' && forecastFallbackUsed && prediction) {
      return `${placeName} · via ${prediction.station}`;
    }
    return `${placeName} · ${focusedDeviceId}`;
  }, [selectedLocation, scopedLatest.length, tab, hourlyStation, prediction, forecastFallbackUsed, focusedDeviceId]);

  // SVG chart geometry matching the frosted card prototype.
  const W = 460;
  const H = 126;
  const padL = 30;
  const padR = 14;
  const padT = 16;
  const padB = 20;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const peakVal = bars.reduce((m, b) => Math.max(m, b.value), 0);
  const maxVal = peakVal <= 60 ? 60 : peakVal <= 80 ? 80 : Math.ceil(peakVal / 30) * 30;
  const yTicks =
    maxVal === 60
      ? [0, 20, 40, 60]
      : maxVal === 80
        ? [0, 20, 40, 60, 80]
        : [0, Math.round(maxVal / 3), Math.round((2 * maxVal) / 3), maxVal];

  const yScale = (v: number) => padT + plotH - (Math.min(Math.max(v, 0), maxVal) / maxVal) * plotH;
  const stepX = bars.length > 0 ? plotW / bars.length : plotW;
  const barW = bars.length <= 6 ? 12 : 9;

  const topPolyline = bars
    .map((b, i) => `${(padL + stepX * i + stepX / 2).toFixed(1)},${yScale(b.value).toFixed(1)}`)
    .join(' ');

  const isLoading = (tab === '24h' && hourlyLoading) || (tab === 'forecast' && forecastLoading);
  const tabError = tab === '24h' ? hourlyError : tab === 'forecast' ? forecastError : null;

  return (
    <article className="data-card ov-card ov-air-card" aria-label="Air Quality PM2.5 overview">
      <div className="ov-card-head">
        <div className="ov-head-text">
          <div className="ov-title-row">
            <button type="button" className="ov-card-title-btn" onClick={onOpenAir}>
              Air Quality (PM2.5)
            </button>
            <button type="button" className="ov-details-link" onClick={onOpenAir}>
              Details →
            </button>
          </div>
          <p className="ov-card-sub">{subtitle}</p>
        </div>

        <div className="ov-pills" role="tablist" aria-label="Air quality timeframe">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'live'}
            className={`ov-pill${tab === 'live' ? ' active' : ''}`}
            onClick={() => setTab('live')}
          >
            Live
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === '24h'}
            className={`ov-pill${tab === '24h' ? ' active' : ''}`}
            onClick={() => setTab('24h')}
          >
            24h
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'forecast'}
            className={`ov-pill${tab === 'forecast' ? ' active' : ''}`}
            onClick={() => setTab('forecast')}
          >
            48h Forecast
          </button>
        </div>
      </div>

      {/* US EPA PM2.5 legend */}
      <div className="ov-legend" aria-hidden="true">
        <span className="ov-legend-item">
          <span className="ov-swatch" style={{ background: '#66bb6a' }} />
          Acceptable (&lt;35.5)
        </span>
        <span className="ov-legend-item">
          <span className="ov-swatch" style={{ background: '#f6d55c' }} />
          At risk (35.5+)
        </span>
        <span className="ov-legend-item">
          <span className="ov-swatch" style={{ background: '#ee6c75' }} />
          Unhealthy (55.5+)
        </span>
      </div>

      {/* Interactive SVG Capsule Bar Chart */}
      <div className="ov-chart-wrap">
        {isLoading ? (
          <div className="ov-empty">
            <p className="ov-empty-note">
              {tab === '24h' ? 'Loading 24 h hourly history…' : 'Loading 48 h PM2.5 forecast…'}
            </p>
          </div>
        ) : tabError ? (
          <div className="ov-empty">
            <p className="ov-empty-note">Unable to load {tab === '24h' ? '24 h history' : '48 h forecast'}: {tabError}</p>
          </div>
        ) : bars.length === 0 ? (
          <div className="ov-empty">
            <p className="ov-empty-note">
              {tab === 'live'
                ? 'Waiting for live PM2.5 readings…'
                : tab === '24h'
                  ? `No completed hourly PM2.5 buckets yet for ${hourlyStation || focusedDeviceId}.`
                  : 'No 48 h forecast points available yet.'}
            </p>
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="ov-svg"
            role="img"
            aria-label={`PM2.5 ${tab} bar chart`}
          >
            {/* Horizontal gridlines & Y labels */}
            {yTicks.map((val) => {
              const y = yScale(val);
              return (
                <g key={val}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={W - padR}
                    y2={y}
                    stroke="var(--border)"
                    strokeOpacity={0.35}
                    strokeWidth={1}
                  />
                  <text
                    x={padL - 7}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize={9.5}
                    fill="var(--ink-muted)"
                    fontWeight={500}
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Subtle EPA 35.5 threshold guide */}
            {EPA_WATCH <= maxVal && (
              <line
                x1={padL}
                y1={yScale(EPA_WATCH)}
                x2={W - padR}
                y2={yScale(EPA_WATCH)}
                stroke="#f59e0b"
                strokeWidth={1}
                strokeDasharray="3 3"
                opacity={0.45}
              />
            )}

            {/* Dashed trend line across bar tops */}
            {bars.length > 1 && (
              <polyline
                points={topPolyline}
                fill="none"
                stroke="#66bb6a"
                strokeWidth={1.25}
                strokeDasharray="3 3"
                opacity={0.75}
              />
            )}

            {/* Stacked EPA capsule bars */}
            {bars.map((bar, i) => {
              const cx = padL + stepX * i + stepX / 2;
              const x = cx - barW / 2;
              const isActive = i === safeIdx;
              const y0 = yScale(0);

              const vGood = Math.min(bar.value, EPA_WATCH);
              const vWatch = bar.value > EPA_WATCH ? Math.min(bar.value, EPA_DANGER) : EPA_WATCH;
              const vDanger = bar.value > EPA_DANGER ? bar.value : EPA_DANGER;

              const yGood = yScale(vGood);
              const yWatch = yScale(vWatch);
              const yDanger = yScale(vDanger);
              const yTop = yScale(bar.value);

              const hGood = Math.max(2, y0 - yGood);
              const hWatch = bar.value > EPA_WATCH ? Math.max(2, yGood - yWatch) : 0;
              const hDanger = bar.value > EPA_DANGER ? Math.max(2, yWatch - yDanger) : 0;

              return (
                <g
                  key={bar.key}
                  className="ov-bar-group"
                  style={{ cursor: 'pointer', opacity: bar.stale ? 0.45 : 1 }}
                  role="button"
                  tabIndex={0}
                  aria-label={bar.detail}
                  onClick={() => setActiveIdx(i)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveIdx(i);
                    }
                  }}
                >
                  <title>{bar.detail}</title>
                  <rect
                    x={cx - stepX / 2}
                    y={padT}
                    width={stepX}
                    height={plotH + padB}
                    fill="transparent"
                  />

                  {/* Acceptable (<35.5) green capsule */}
                  <rect x={x} y={yGood} width={barW} height={hGood} rx={barW / 2} fill="#66bb6a" />

                  {/* At risk (35.5 - 55.5) amber capsule */}
                  {hWatch > 0 && (
                    <rect
                      x={x}
                      y={yWatch}
                      width={barW}
                      height={hWatch + 2}
                      rx={barW / 2}
                      fill="#f6d55c"
                    />
                  )}

                  {/* Unhealthy (55.5+) coral capsule */}
                  {hDanger > 0 && (
                    <rect
                      x={x}
                      y={yDanger}
                      width={barW}
                      height={hDanger + 2}
                      rx={barW / 2}
                      fill="#ee6c75"
                    />
                  )}

                  {/* Active vertical pin indicator */}
                  {isActive && (
                    <>
                      <line
                        x1={cx}
                        y1={padT - 5}
                        x2={cx}
                        y2={Math.max(padT, yTop - 3)}
                        stroke="var(--ink)"
                        strokeWidth={1.3}
                      />
                      <circle cx={cx} cy={padT - 5} r={2.6} fill="var(--ink)" />
                      <text
                        x={cx}
                        y={padT - 9}
                        textAnchor="middle"
                        fontSize={9}
                        fontWeight={700}
                        fill="var(--ink)"
                      >
                        {bar.value}
                      </text>
                    </>
                  )}

                  {/* X-axis label */}
                  <text
                    x={cx}
                    y={H - 4}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={isActive ? 700 : 500}
                    fill={isActive ? 'var(--ink)' : 'var(--ink-muted)'}
                  >
                    {bar.label}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* Bottom status / readout pill */}
      <div className="ov-pill-foot">
        <span className="ov-pill-foot-text">
          {activeBar
            ? activeBar.detail
            : tab === 'forecast' && prediction
              ? `Station ${prediction.station}`
              : 'US EPA indicative PM2.5 bands'}
          {tab === 'forecast' && prediction ? ` · ${prediction.model_version}` : ''}
        </span>
        {tab === 'live' && selectedLocation === 'all' && activeBar?.placeId && (
          <button
            type="button"
            className="ov-foot-chip"
            onClick={() => onSelectLocation(activeBar.placeId!)}
          >
            Focus {SHORT_PLACE[activeBar.placeId]}
          </button>
        )}
      </div>
    </article>
  );
}
