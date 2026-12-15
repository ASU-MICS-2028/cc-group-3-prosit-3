// Air Quality · PM2.5 editorial detail page: live & historical multi-district PM2.5 chart,
// focused district inspector, worst-first sensor table, and real /predictions/pm25 24-48 h outlook.
import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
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
import {
  fetchHourlyHistory,
  fetchPredictions,
  staleForecastStart,
  type OpenDataRow,
  type PredictionPoint,
  type PredictionResponse,
  type Reading,
} from '../api';
import {
  DOMAINS,
  levelOf,
  placeOf,
  sensorLabels,
  trendOf,
  type Trend,
} from '../domains';
import { ago, isStale, smooth } from '../readings';
import type { AllDomainsLive } from '../shell/nav';
import { rainLikely, whenLabel, type Weather } from '../weather';
import {
  TIMEFRAMES,
  accraClockShort,
  accraDateShort,
  downloadJson,
  timeframeWindow,
  type Timeframe,
} from './pageHelpers';

export interface AirQualityPageProps {
  live: AllDomainsLive;
  now: number;
  selectedLocation: SelectedLocation;
  onSelectLocation: (loc: SelectedLocation) => void;
  weather: Weather | null;
  onFocusLocation: (loc: AccraPlaceId) => void;
  acknowledgedIds: Set<string>;
  onToggleAcknowledge: (id: string) => void;
  onAcknowledgeMany: (ids: string[]) => void;
}

interface SensorRow {
  id: string;
  readings: Reading[];
  newest: Reading;
  stale: boolean;
}

interface SeriesPoint {
  t: number;
  value: number;
  min?: number;
  max?: number;
}

const WHO_GUIDELINE = 15;
const COMPARE_COLOR = '#2563eb';
const FALLBACK_FORECAST_STATION = 'aq-madina-001';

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

type EpaBand = 'good' | 'moderate' | 'sensitive' | 'unhealthy';

function epaBandOf(pm25: number): EpaBand {
  if (pm25 >= 55.5) return 'unhealthy';
  if (pm25 >= 35.5) return 'sensitive';
  if (pm25 >= WHO_GUIDELINE) return 'moderate';
  return 'good';
}

function epaColor(pm25: number, stale = false): string {
  if (stale) return '#9ca3af';
  const band = epaBandOf(pm25);
  if (band === 'unhealthy') return '#dc2626';
  if (band === 'sensitive') return '#ea580c';
  if (band === 'moderate') return '#d97706';
  return '#16a34a';
}

function pillTone(pm25: number, stale: boolean): { label: string; toneClass: string; dotColor: string } {
  if (stale) {
    return { label: 'Offline', toneClass: 'ed-pill-muted', dotColor: '#9ca3af' };
  }
  const level = levelOf(DOMAINS.air_quality, pm25);
  if (level === 'danger') {
    return { label: 'Unhealthy', toneClass: 'ed-pill-danger', dotColor: '#dc2626' };
  }
  if (level === 'watch') {
    return { label: 'At risk', toneClass: 'ed-pill-warn', dotColor: '#ea580c' };
  }
  return { label: 'Acceptable', toneClass: 'ed-pill-ok', dotColor: '#16a34a' };
}

function tableCategory(pm25: number, stale: boolean): { label: string; toneClass: string; dotColor: string } {
  if (stale) {
    return { label: 'Offline', toneClass: 'ed-pill-muted', dotColor: '#9ca3af' };
  }
  const level = levelOf(DOMAINS.air_quality, pm25);
  if (level === 'danger') {
    return { label: 'Unhealthy', toneClass: 'ed-pill-danger', dotColor: '#dc2626' };
  }
  if (level === 'watch') {
    return { label: 'Unhealthy for sensitive', toneClass: 'ed-pill-warn', dotColor: '#ea580c' };
  }
  return { label: 'Acceptable', toneClass: 'ed-pill-ok', dotColor: '#16a34a' };
}

function healthAdvice(pm25: number, stale: boolean): { toneClass: string; title: string; body: string } {
  if (stale) {
    return {
      toneClass: 'ed-advice-muted',
      title: 'Sensor offline.',
      body: 'No live reading received in the last 3 minutes. Check nearby Accra stations or inspect sensor telemetry.',
    };
  }
  const band = epaBandOf(pm25);
  if (band === 'unhealthy') {
    return {
      toneClass: 'ed-advice-danger',
      title: 'Health advice.',
      body: 'Everyone should reduce long or heavy outdoor exertion. Children, older adults and people with asthma should stay indoors.',
    };
  }
  if (band === 'sensitive') {
    return {
      toneClass: 'ed-advice-warn',
      title: 'Health advice.',
      body: 'Sensitive groups — children, older adults, and people with asthma or heart conditions — should limit prolonged outdoor activity.',
    };
  }
  if (band === 'moderate') {
    return {
      toneClass: 'ed-advice-warn',
      title: 'Health advice.',
      body: 'Air quality is acceptable for most residents, though above the WHO 24 h guideline (15 µg/m³). Unusually sensitive individuals should monitor symptoms.',
    };
  }
  return {
    toneClass: 'ed-advice-ok',
    title: 'Health advice.',
    body: 'Air quality meets the WHO 24 h guideline (≤ 15 µg/m³). Normal outdoor activities are safe for all groups.',
  };
}

function tileStyle(pm25: number): { bg: string; border: string; ink: string; iconInk: string } {
  const band = epaBandOf(pm25);
  if (band === 'unhealthy') {
    return { bg: 'rgba(239, 68, 68, 0.11)', border: 'rgba(239, 68, 68, 0.22)', ink: '#b91c1c', iconInk: '#dc2626' };
  }
  if (band === 'sensitive') {
    return { bg: 'rgba(249, 115, 22, 0.11)', border: 'rgba(249, 115, 22, 0.22)', ink: '#c2410c', iconInk: '#ea580c' };
  }
  if (band === 'moderate') {
    return { bg: 'rgba(234, 179, 8, 0.12)', border: 'rgba(234, 179, 8, 0.26)', ink: '#a16207', iconInk: '#ca8a04' };
  }
  return { bg: 'rgba(34, 197, 94, 0.11)', border: 'rgba(34, 197, 94, 0.22)', ink: '#15803d', iconInk: '#16a34a' };
}

function formatTrendText(trend: Trend | null, stale: boolean): { arrow: string; label: string; color: string } {
  if (stale || !trend) {
    return { arrow: '', label: stale ? 'no data' : '→ steady', color: 'var(--ink-muted)' };
  }
  if (trend === 'rising') return { arrow: '↑', label: 'worsening', color: '#dc2626' };
  if (trend === 'falling') return { arrow: '↓', label: 'improving', color: '#16a34a' };
  return { arrow: '→', label: 'steady', color: 'var(--ink-muted)' };
}

function formatAxisTick(t: number, tf: Timeframe): string {
  const iso = new Date(t).toISOString();
  if (tf === 'live' || tf === '24h') {
    return accraClockShort(iso);
  }
  return new Date(t).toLocaleDateString('en-GB', {
    timeZone: 'Africa/Accra',
    day: 'numeric',
    month: 'short',
  });
}

function pickEightOutlookSlots(points: PredictionPoint[], horizon: 24 | 48): PredictionPoint[] {
  if (points.length <= 8) return points;
  const step = horizon === 48 ? 6 : 3;
  const out: PredictionPoint[] = [];
  for (let i = 0; i < points.length && out.length < 8; i += step) {
    out.push(points[i]);
  }
  return out;
}

function OutlookIcon({ kind, color }: { kind: 'wind' | 'sun' | 'rain'; color: string }) {
  if (kind === 'rain') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2" />
        <path d="M8 19v2" />
        <path d="M12 17v4" />
        <path d="M16 19v2" />
      </svg>
    );
  }
  if (kind === 'sun') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17.7 7.7A2.5 2.5 0 1 1 19 12H2" />
      <path d="M9.6 4.6A2 2 0 1 1 11 8H2" />
      <path d="M12.6 19.4A2 2 0 1 0 14 16H2" />
    </svg>
  );
}

function chooseTileIconKind(pt: PredictionPoint, weather: Weather | null): 'wind' | 'sun' | 'rain' {
  if (weather && rainLikely(weather) && weather.rainFrom) {
    const rainStartMs = Date.parse(weather.rainFrom.endsWith('Z') ? weather.rainFrom : `${weather.rainFrom}Z`);
    const ptMs = Date.parse(pt.ts);
    if (!Number.isNaN(rainStartMs) && !Number.isNaN(ptMs) && ptMs >= rainStartMs && ptMs <= rainStartMs + 9 * 3600_000) {
      return 'rain';
    }
  }
  const hour = new Date(pt.ts).getUTCHours(); // Accra is GMT (UTC+0)
  if (pt.pm25 < 50 && hour >= 8 && hour <= 16) return 'sun';
  return 'wind';
}

export function AirQualityPage({
  live,
  now,
  selectedLocation,
  onSelectLocation,
  weather,
  onFocusLocation,
  acknowledgedIds,
  onToggleAcknowledge,
  onAcknowledgeMany,
}: AirQualityPageProps) {
  const info = DOMAINS.air_quality;
  const byDevice = live.byDomain.air_quality;
  const lastSeen = live.lastSeenByDomain.air_quality;

  const rows = useMemo(() => buildRows(byDevice, lastSeen, now), [byDevice, lastSeen, now]);
  const labels = useMemo(() => sensorLabels(info, rows.map((r) => r.id)), [info, rows]);
  const deviceIdsKey = useMemo(() => rows.map((r) => r.id).sort().join(','), [rows]);

  const [tf, setTf] = useState<Timeframe>('live');
  const [picked, setPicked] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState<boolean>(false);

  // Historical hourly series when tf !== 'live'
  const [hourlyByDevice, setHourlyByDevice] = useState<Record<string, SeriesPoint[]>>({});
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Forecast state (/predictions/pm25)
  const [horizon, setHorizon] = useState<24 | 48>(24);
  const [prediction, setPrediction] = useState<PredictionResponse | null>(null);
  const [forecastLoading, setForecastLoading] = useState<boolean>(false);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const [usedFallbackStation, setUsedFallbackStation] = useState<boolean>(false);
  const [forecastRetry, setForecastRetry] = useState<number>(0);

  // Sync focused sensor when district dropdown changes
  useEffect(() => {
    if (selectedLocation === 'all') {
      setPicked(null);
      return;
    }
    const match = rows.find((r) => placeIdOf(r.id) === selectedLocation);
    if (match) setPicked(match.id);
  }, [selectedLocation, deviceIdsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const focusedRow: SensorRow | null = useMemo(() => {
    if (picked) {
      const hit = rows.find((r) => r.id === picked);
      if (hit) return hit;
    }
    if (selectedLocation !== 'all') {
      const locHit = rows.find((r) => placeIdOf(r.id) === selectedLocation);
      if (locHit) return locHit;
    }
    return rows.find((r) => !r.stale) ?? rows[0] ?? null;
  }, [picked, rows, selectedLocation]);

  const focusedId = focusedRow?.id ?? null;
  const focusedPlaceId: AccraPlaceId =
    (focusedId ? placeIdOf(focusedId) : null) ??
    (selectedLocation !== 'all' ? selectedLocation : 'nima');
  const focusedName = focusedId ? labels[focusedId] ?? placeOf(focusedId) : ACCRA_PLACES[focusedPlaceId].name;

  // Second comparison station: #2 worst fresh station (or #1 worst if user focused a lower station)
  const compareRow: SensorRow | null = useMemo(() => {
    if (!compareMode || rows.length < 2 || !focusedId) return null;
    const candidates = rows.filter((r) => r.id !== focusedId && !r.stale);
    if (candidates.length > 0) return candidates[0];
    return rows.find((r) => r.id !== focusedId) ?? null;
  }, [compareMode, rows, focusedId]);

  const compareId = compareRow?.id ?? null;
  const compareName = compareId ? labels[compareId] ?? placeOf(compareId) : null;

  // Fetch real hourly history for all air devices whenever timeframe is 24h / 7d / 30d
  useEffect(() => {
    if (tf === 'live') {
      setHistoryLoading(false);
      setHistoryError(null);
      return;
    }
    const ids = deviceIdsKey ? deviceIdsKey.split(',') : [];
    if (ids.length === 0) return;

    let cancelled = false;
    const { from, to } = timeframeWindow(tf);
    setHistoryLoading(true);
    setHistoryError(null);

    Promise.allSettled(ids.map((id) => fetchHourlyHistory(id, from, to))).then((results) => {
      if (cancelled) return;
      const next: Record<string, SeriesPoint[]> = {};
      let failed = 0;
      results.forEach((res, idx) => {
        const id = ids[idx];
        if (res.status === 'fulfilled') {
          next[id] = res.value
            .map((row: OpenDataRow) => ({
              t: Date.parse(row.hour),
              value: Math.round(row.avg * 10) / 10,
              min: Math.round(row.min * 10) / 10,
              max: Math.round(row.max * 10) / 10,
            }))
            .filter((p) => !Number.isNaN(p.t))
            .sort((a, b) => a.t - b.t);
        } else {
          failed += 1;
          next[id] = [];
        }
      });
      setHourlyByDevice(next);
      setHistoryError(failed === ids.length ? 'Could not load hourly rollups from the API.' : null);
      setHistoryLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [tf, deviceIdsKey]);

  // Fetch real PM2.5 forecast from /predictions/pm25 for focused device, falling back to aq-madina-001
  const forecastTargetId = focusedId && focusedId.startsWith('aq-') ? focusedId : FALLBACK_FORECAST_STATION;

  useEffect(() => {
    let cancelled = false;
    setForecastLoading(true);
    setForecastError(null);
    setUsedFallbackStation(false);

    async function load() {
      try {
        const primary = await fetchPredictions(forecastTargetId, horizon);
        if (!cancelled && primary.points && primary.points.length > 0) {
          setPrediction(primary);
          setUsedFallbackStation(false);
          setForecastError(null);
          return;
        }
        if (forecastTargetId !== FALLBACK_FORECAST_STATION) {
          const fallback = await fetchPredictions(FALLBACK_FORECAST_STATION, horizon);
          if (!cancelled) {
            setPrediction(fallback);
            setUsedFallbackStation(true);
            setForecastError(null);
            return;
          }
        }
        if (!cancelled) {
          setPrediction(primary);
        }
      } catch (err) {
        if (forecastTargetId !== FALLBACK_FORECAST_STATION) {
          try {
            const fallback = await fetchPredictions(FALLBACK_FORECAST_STATION, horizon);
            if (!cancelled) {
              setPrediction(fallback);
              setUsedFallbackStation(true);
              setForecastError(null);
              return;
            }
          } catch {
            // Fall through to report error
          }
        }
        if (!cancelled) {
          setPrediction(null);
          setForecastError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (!cancelled) setForecastLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [forecastTargetId, horizon, forecastRetry]);

  // Active series by device for chart & period stats
  const activeSeriesByDevice = useMemo<Record<string, SeriesPoint[]>>(() => {
    if (tf === 'live') {
      const out: Record<string, SeriesPoint[]> = {};
      for (const r of rows) {
        out[r.id] = r.readings.length > 0 ? smooth(r.readings) : [];
      }
      return out;
    }
    return hourlyByDevice;
  }, [tf, rows, hourlyByDevice]);

  // Unified chart rows keyed by bucketed timestamp so hover tooltip displays all districts simultaneously
  const { chartData, xMin, xMax, yMax } = useMemo(() => {
    const bucketMs = tf === 'live' ? 60_000 : 3_600_000;
    const byBucket = new Map<number, Record<string, number>>();
    let maxVal = 0;

    for (const [id, pts] of Object.entries(activeSeriesByDevice)) {
      for (const pt of pts) {
        const b = Math.floor(pt.t / bucketMs) * bucketMs;
        let rec = byBucket.get(b);
        if (!rec) {
          rec = { t: b };
          byBucket.set(b, rec);
        }
        rec[id] = pt.value;
        if (pt.value > maxVal) maxVal = pt.value;
      }
    }

    const sorted = [...byBucket.values()].sort((a, b) => a.t - b.t);
    const minT = sorted.length > 0 ? sorted[0].t : now - 3600_000;
    const maxT = sorted.length > 0 ? sorted[sorted.length - 1].t : now;
    const topY = Math.ceil(Math.max(80, maxVal * 1.12) / 10) * 10;
    return { chartData: sorted, xMin: minT, xMax: maxT, yMax: topY };
  }, [activeSeriesByDevice, tf, now]);

  // Focused sensor period stats
  const focusedStats = useMemo(() => {
    if (!focusedRow) {
      return {
        value: null as number | null,
        peak: null as number | null,
        low: null as number | null,
        delta: null as number | null,
        deltaLabel: '',
        whoRatio: null as number | null,
      };
    }
    const pts = activeSeriesByDevice[focusedRow.id] ?? [];
    const curVal = focusedRow.newest.value;
    let peak = curVal;
    let low = curVal;
    if (pts.length > 0) {
      peak = Math.max(...pts.map((p) => p.max ?? p.value));
      low = Math.min(...pts.map((p) => p.min ?? p.value));
    }

    let delta: number | null = null;
    if (pts.length >= 2) {
      delta = Math.round((pts[pts.length - 1].value - pts[0].value) * 10) / 10;
    }

    const spanWord = tf === 'live' ? '1 h' : tf === '24h' ? '24 h' : tf === '7d' ? '7 d' : '30 d';
    let deltaLabel = '';
    if (focusedRow.stale) {
      deltaLabel = `Last seen ${ago(focusedRow.newest.ts, now)} ago`;
    } else if (delta === null) {
      deltaLabel = '→ steady';
    } else if (Math.abs(delta) < 0.5) {
      deltaLabel = `→ steady in ${spanWord}`;
    } else if (delta > 0) {
      deltaLabel = `↑ +${delta.toFixed(1)} in ${spanWord}`;
    } else {
      deltaLabel = `↓ ${delta.toFixed(1)} in ${spanWord}`;
    }

    return {
      value: curVal,
      peak: Math.round(peak * 10) / 10,
      low: Math.round(low * 10) / 10,
      delta,
      deltaLabel,
      whoRatio: Math.round((curVal / WHO_GUIDELINE) * 10) / 10,
    };
  }, [focusedRow, activeSeriesByDevice, tf, now]);

  const freshCount = rows.filter((r) => !r.stale).length;
  const offlineCount = rows.length - freshCount;
  const tfMeta = timeframeWindow(tf, new Date(now));

  const otherDeviceIds = useMemo(
    () => rows.map((r) => r.id).filter((id) => id !== focusedId && id !== compareId),
    [rows, focusedId, compareId],
  );

  const outlookSlots = useMemo(
    () => (prediction?.points ? pickEightOutlookSlots(prediction.points, horizon) : []),
    [prediction, horizon],
  );

  const forecastPeak = useMemo(() => {
    if (!prediction?.points?.length) return null;
    return prediction.points.reduce((best, cur) => (cur.pm25 > best.pm25 ? cur : best));
  }, [prediction]);

  const focusedPill = focusedRow
    ? pillTone(focusedRow.newest.value, focusedRow.stale)
    : { label: 'No data', toneClass: 'ed-pill-muted', dotColor: '#9ca3af' };
  const focusedAdvice = focusedRow
    ? healthAdvice(focusedRow.newest.value, focusedRow.stale)
    : healthAdvice(0, true);
  const focusedLineColor = focusedRow
    ? epaColor(focusedRow.newest.value, focusedRow.stale)
    : '#dc2626';

  const gaugePct = focusedRow
    ? Math.max(2, Math.min(98, (focusedRow.newest.value / 95) * 100))
    : 0;

  const rainSubtitle = useMemo(() => {
    if (weather && rainLikely(weather)) {
      const fromText = weather.rainFrom ? `from ${whenLabel(weather.rainFrom, new Date(now))}` : 'in the next 24 h';
      return `Rain likely ${fromText} (${weather.rainChance}%) may wash out Harmattan dust`;
    }
    return `Hourly ML forecast from /predictions/pm25${usedFallbackStation ? ' · Madina baseline' : ''}`;
  }, [weather, now, usedFallbackStation]);

  function handleExport() {
    downloadJson('smartcity-air-quality.json', {
      exported_at: new Date().toISOString(),
      timeframe: tf,
      selected_location: selectedLocation,
      focused_sensor: focusedId,
      sensors: rows.map((r) => ({
        device_id: r.id,
        district: labels[r.id] ?? placeOf(r.id),
        pm25: r.newest.value,
        unit: info.unit,
        stale: r.stale,
        ts: r.newest.ts,
        category: tableCategory(r.newest.value, r.stale).label,
        trend: r.stale ? null : trendOf(info, r.readings),
      })),
      chart_series: activeSeriesByDevice,
      forecast: prediction,
    });
  }

  return (
    <div className="ed-page" aria-label="Air quality monitoring and forecast">
      {/* Header bar */}
      <header className="ed-page-head">
        <div>
          <p className="ed-breadcrumb">Monitor / Air quality</p>
          <h1 className="ed-page-title">Air quality · PM2.5</h1>
          <p className="ed-page-sub">
            {rows.length} {rows.length === 1 ? 'sensor' : 'sensors'}
            {offlineCount > 0 ? ` · ${offlineCount} offline` : ' · all online'}
            {' · '}
            {tf === 'live' ? 'live 1-min readings' : `hourly rollups (${tf})`}
          </p>
        </div>

        <div className="ed-head-controls">
          <div className="ed-tf-group" role="tablist" aria-label="Timeframe">
            {TIMEFRAMES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tf === item.id}
                className={tf === item.id ? 'active' : undefined}
                onClick={() => setTf(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <select
            className="ed-select"
            aria-label="Filter by Accra district"
            value={selectedLocation}
            onChange={(e) => onSelectLocation(e.target.value as SelectedLocation)}
          >
            <option value="all">All districts</option>
            {PLACE_IDS.map((pid) => (
              <option key={pid} value={pid}>
                {ACCRA_PLACES[pid].name}
              </option>
            ))}
          </select>

          <button type="button" className="ed-btn-dark" onClick={handleExport}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Export report
          </button>
        </div>
      </header>

      {/* Row 1: 64% PM2.5 Chart | 36% Focused District Inspector */}
      <div className="ed-split-64">
        {/* Left Card: Main PM2.5 Chart */}
        <section className="ed-card" aria-label="PM2.5 time series chart">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <h2 className="ed-card-title" style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>
                PM2.5 {tfMeta.caption}
              </h2>
              <p className="ed-card-sub" style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                {compareName ? `${focusedName} & ${compareName} highlighted` : `${focusedName} highlighted`}
                {' · other districts in grey · colour bands = US EPA AQI'}
              </p>
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <span className="ed-pill ed-pill-muted">{tf === 'live' ? '1-min avg' : '1-h avg'}</span>
              <span
                className={`ed-pill ${live.mode === 'push' ? 'ed-pill-ok' : live.mode === 'polling' ? 'ed-pill-warn' : 'ed-pill-muted'}`}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    display: 'inline-block',
                    background: live.mode === 'push' ? '#16a34a' : live.mode === 'polling' ? '#d97706' : '#9ca3af',
                  }}
                />
                {live.mode === 'push' ? 'Live' : live.mode === 'polling' ? 'Live (5 s)' : 'Connecting'}
              </span>
            </div>
          </div>

          {/* Clickable district chips sorted worst-first */}
          <div className="ed-chip-bar" role="list" aria-label="Air quality sensors sorted worst first">
            {rows.map((r) => {
              const isSelected = r.id === focusedId;
              const isCompared = r.id === compareId;
              const dotColor = isCompared ? COMPARE_COLOR : epaColor(r.newest.value, r.stale);
              return (
                <button
                  key={r.id}
                  type="button"
                  role="listitem"
                  aria-pressed={isSelected}
                  className={`ed-district-chip${isSelected ? ' active' : ''}${isCompared ? ' compared' : ''}${r.stale ? ' stale' : ''}`}
                  style={isCompared ? { borderColor: COMPARE_COLOR, boxShadow: `0 0 0 1px ${COMPARE_COLOR}` } : undefined}
                  onClick={() => setPicked(r.id)}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      display: 'inline-block',
                      background: dotColor,
                      flexShrink: 0,
                    }}
                  />
                  <span>{labels[r.id] ?? placeOf(r.id)}</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700, opacity: r.stale ? 0.65 : 1 }}>
                    {r.stale ? '—' : r.newest.value.toFixed(1)}
                  </strong>
                </button>
              );
            })}
          </div>

          {/* Recharts LineChart with soft EPA bands & WHO 15 guideline */}
          <div style={{ width: '100%', height: 276, position: 'relative' }}>
            {historyLoading ? (
              <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--ink-muted)', fontSize: '0.84rem' }}>
                Loading {tf} hourly rollups for {rows.length} sensors…
              </div>
            ) : historyError ? (
              <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--danger)', fontSize: '0.84rem' }}>
                {historyError}
              </div>
            ) : chartData.length === 0 ? (
              <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--ink-muted)', fontSize: '0.84rem', textAlign: 'center' }}>
                <div>
                  <strong style={{ color: 'var(--ink)', display: 'block', marginBottom: 4 }}>
                    No PM2.5 readings {tfMeta.caption}.
                  </strong>
                  <span>
                    {rows[0] ? `Last reading ${ago(rows[0].newest.ts, now)} ago.` : 'Waiting for air sensors…'}
                  </span>
                </div>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={276}>
                <LineChart data={chartData} margin={{ top: 10, right: 14, bottom: 6, left: -12 }}>
                  <ReferenceArea y1={0} y2={WHO_GUIDELINE} fill="#22c55e" fillOpacity={0.13} />
                  <ReferenceArea y1={WHO_GUIDELINE} y2={35.5} fill="#eab308" fillOpacity={0.14} />
                  <ReferenceArea y1={35.5} y2={55.5} fill="#f97316" fillOpacity={0.14} />
                  <ReferenceArea y1={55.5} y2={yMax} fill="#ef4444" fillOpacity={0.14} />

                  <CartesianGrid stroke="var(--border)" strokeOpacity={0.18} vertical={false} />

                  <ReferenceLine
                    y={WHO_GUIDELINE}
                    stroke="#374151"
                    strokeDasharray="4 4"
                    strokeWidth={1.25}
                    label={{
                      value: 'WHO 24 h guideline 15',
                      position: 'insideTopRight',
                      fill: '#374151',
                      fontSize: 10.5,
                      fontWeight: 600,
                    }}
                  />

                  <XAxis
                    dataKey="t"
                    type="number"
                    scale="time"
                    domain={[xMin, xMax]}
                    tickFormatter={(val: number) => formatAxisTick(val, tf)}
                    stroke="transparent"
                    tick={{ fill: 'var(--ink-muted)', fontSize: 11 }}
                    minTickGap={36}
                  />
                  <YAxis
                    domain={[0, yMax]}
                    allowDataOverflow
                    stroke="transparent"
                    tick={{ fill: 'var(--ink-muted)', fontSize: 11 }}
                    width={42}
                  />
                  <Tooltip
                    labelFormatter={(val) => `${accraDateShort(new Date(Number(val)).toISOString())} GMT`}
                    formatter={(value, name) => [`${Number(value).toFixed(1)} µg/m³`, String(name)]}
                    contentStyle={{
                      background: 'var(--surface)',
                      border: '1px solid color-mix(in srgb, var(--border) 60%, transparent)',
                      borderRadius: 10,
                      color: 'var(--ink)',
                      fontSize: 12,
                      boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
                    }}
                  />

                  {otherDeviceIds.map((id) => (
                    <Line
                      key={id}
                      type="monotone"
                      name={labels[id] ?? placeOf(id)}
                      dataKey={id}
                      stroke="#9ca3af"
                      strokeOpacity={0.48}
                      strokeWidth={1.25}
                      dot={false}
                      activeDot={{ r: 3 }}
                      connectNulls
                      isAnimationActive={false}
                    />
                  ))}

                  {compareId && (
                    <Line
                      key={compareId}
                      type="monotone"
                      name={`${labels[compareId] ?? placeOf(compareId)} (compare)`}
                      dataKey={compareId}
                      stroke={COMPARE_COLOR}
                      strokeWidth={2.2}
                      dot={false}
                      activeDot={{ r: 4 }}
                      connectNulls
                      isAnimationActive={false}
                    />
                  )}

                  {focusedId && (
                    <Line
                      key={focusedId}
                      type="monotone"
                      name={focusedName}
                      dataKey={focusedId}
                      stroke={focusedLineColor}
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{ r: 4.5, strokeWidth: 2, fill: '#fff', stroke: focusedLineColor }}
                      connectNulls
                      isAnimationActive={false}
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Right Card: Focused District Inspector */}
        <section className="ed-card" aria-label={`Focused district inspector for ${focusedName}`}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <h2 className="ed-card-title" style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700 }}>
              {focusedName}
            </h2>
            <span className={`ed-pill ${focusedPill.toneClass}`}>
              <span
                aria-hidden="true"
                style={{ width: 6, height: 6, borderRadius: '50%', display: 'inline-block', background: focusedPill.dotColor }}
              />
              {focusedPill.label}
            </span>
          </div>

          {/* Large tabular readout */}
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
            <span
              style={{
                fontSize: '2.45rem',
                fontWeight: 700,
                letterSpacing: '-0.03em',
                lineHeight: 1.05,
                fontVariantNumeric: 'tabular-nums',
                color: focusedRow?.stale ? 'var(--ink-muted)' : 'var(--ink)',
              }}
            >
              {focusedRow && !focusedRow.stale ? focusedRow.newest.value.toFixed(1) : '—'}
            </span>
            <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', fontWeight: 500 }}>
              µg/m³
            </span>
            {focusedStats.deltaLabel && (
              <span
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color:
                    focusedRow?.stale
                      ? 'var(--ink-muted)'
                      : focusedStats.delta !== null && focusedStats.delta >= 0.5
                        ? '#dc2626'
                        : focusedStats.delta !== null && focusedStats.delta <= -0.5
                          ? '#16a34a'
                          : 'var(--ink-muted)',
                }}
              >
                · {focusedStats.deltaLabel}
              </span>
            )}
          </div>

          {/* Multi-colour horizontal EPA bar with positioned marker tick */}
          <div
            className="ed-gauge-bar"
            role="meter"
            aria-label={`PM2.5 gauge for ${focusedName}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={focusedRow?.newest.value ?? 0}
            style={{
              position: 'relative',
              height: 8,
              borderRadius: 999,
              background: 'linear-gradient(90deg, #16a34a 0%, #eab308 24%, #f97316 54%, #dc2626 100%)',
              margin: '6px 0 4px',
            }}
          >
            {focusedRow && !focusedRow.stale && (
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: -4,
                  bottom: -4,
                  left: `${gaugePct}%`,
                  width: 3,
                  transform: 'translateX(-50%)',
                  borderRadius: 2,
                  background: 'var(--ink)',
                  boxShadow: '0 0 0 1.5px var(--surface)',
                }}
              />
            )}
          </div>

          {/* 2x2 Stat Grid */}
          <div className="ed-mini-grid">
            <div className="ed-mini-cell">
              <span className="ed-mini-label">vs WHO 24 h</span>
              <strong className="ed-mini-val" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {focusedStats.whoRatio !== null && !focusedRow?.stale ? `${focusedStats.whoRatio.toFixed(1)}×` : '—'}
              </strong>
            </div>
            <div className="ed-mini-cell">
              <span className="ed-mini-label">Period peak</span>
              <strong className="ed-mini-val" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {focusedStats.peak !== null ? focusedStats.peak.toFixed(1) : '—'}
              </strong>
            </div>
            <div className="ed-mini-cell">
              <span className="ed-mini-label">Period low</span>
              <strong className="ed-mini-val" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {focusedStats.low !== null ? focusedStats.low.toFixed(1) : '—'}
              </strong>
            </div>
            <div className="ed-mini-cell">
              <span className="ed-mini-label">Sensor</span>
              <strong className="ed-mini-val" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '0.82rem' }}>
                {focusedId ?? '—'}
              </strong>
            </div>
          </div>

          {/* Health advice box */}
          <div className={`ed-advice ${focusedAdvice.toneClass}`}>
            <p style={{ margin: 0, fontSize: '0.79rem', lineHeight: 1.48 }}>
              <strong>{focusedAdvice.title}</strong> {focusedAdvice.body}
            </p>
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 'auto' }}>
            {focusedRow && (focusedRow.stale || levelOf(info, focusedRow.newest.value) !== 'normal') && (() => {
              const ackKey = focusedRow.stale
                ? `stale:air_quality:${focusedRow.id}`
                : `live:air_quality:${focusedRow.id}`;
              const isAcked = acknowledgedIds.has(ackKey);
              return (
                <button
                  type="button"
                  className={isAcked ? 'ed-btn-outline' : 'ed-btn-dark'}
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={() => onToggleAcknowledge(ackKey)}
                >
                  {isAcked ? 'Acknowledged ✓ (restore)' : 'Acknowledge alert'}
                </button>
              );
            })()}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button
                type="button"
                className="ed-btn-dark"
                style={{ justifyContent: 'center' }}
                onClick={() => onFocusLocation(focusedPlaceId)}
              >
                Focus on 3D map
              </button>
              <button
                type="button"
                className={`ed-btn-outline${compareMode ? ' active' : ''}`}
                aria-pressed={compareMode}
                disabled={rows.length < 2}
                style={{
                  justifyContent: 'center',
                  borderColor: compareMode ? COMPARE_COLOR : undefined,
                  color: compareMode ? COMPARE_COLOR : undefined,
                }}
                onClick={() => setCompareMode((v) => !v)}
              >
                {compareMode && compareName ? `vs ${compareName}` : 'Compare'}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: 50% All Air Sensors Table | 50% Next 24 h Outlook */}
      <div className="ed-split-50">
        {/* Left Card: All air sensors table */}
        <section className="ed-card" aria-label="All air quality sensors">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <h2 className="ed-card-title" style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>
                All air sensors
              </h2>
              <p className="ed-card-sub" style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                Sorted by worst reading · click any row to inspect
              </p>
            </div>
            {(() => {
              const unackedAirIds = rows
                .filter((r) => !r.stale && levelOf(info, r.newest.value) !== 'normal')
                .map((r) => `live:air_quality:${r.id}`)
                .filter((id) => !acknowledgedIds.has(id));
              if (unackedAirIds.length === 0) return null;
              return (
                <button
                  type="button"
                  className="ed-btn-outline"
                  style={{ height: 30, padding: '0 10px', fontSize: '0.74rem' }}
                  onClick={() => onAcknowledgeMany(unackedAirIds)}
                >
                  Acknowledge all ({unackedAirIds.length})
                </button>
              );
            })()}
          </div>

          {rows.length === 0 ? (
            <p style={{ margin: '8px 0', color: 'var(--ink-muted)', fontSize: '0.84rem' }}>
              Waiting for air quality sensor readings…
            </p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="ed-table">
                <thead>
                  <tr>
                    <th>District</th>
                    <th style={{ textAlign: 'right' }}>PM2.5</th>
                    <th>Category</th>
                    <th>Trend</th>
                    <th style={{ textAlign: 'right' }}>Last seen</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const cat = tableCategory(r.newest.value, r.stale);
                    const tr = r.stale ? null : trendOf(info, r.readings);
                    const trendInfo = formatTrendText(tr, r.stale);
                    const isSelected = r.id === focusedId;
                    return (
                      <tr
                        key={r.id}
                        tabIndex={0}
                        aria-selected={isSelected}
                        className={isSelected ? 'active' : undefined}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setPicked(r.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setPicked(r.id);
                          }
                        }}
                      >
                        <td style={{ fontWeight: 600 }}>{labels[r.id] ?? placeOf(r.id)}</td>
                        <td
                          style={{
                            textAlign: 'right',
                            fontVariantNumeric: 'tabular-nums',
                            fontWeight: 600,
                            color: r.stale ? 'var(--ink-muted)' : 'var(--ink)',
                          }}
                          title={r.stale ? `Last value: ${r.newest.value.toFixed(1)} µg/m³` : undefined}
                        >
                          {r.stale ? '—' : r.newest.value.toFixed(1)}
                        </td>
                        <td>
                          <span className={`ed-pill ${cat.toneClass}`}>
                            <span
                              aria-hidden="true"
                              style={{ width: 6, height: 6, borderRadius: '50%', display: 'inline-block', background: cat.dotColor }}
                            />
                            {cat.label}
                          </span>
                        </td>
                        <td style={{ color: trendInfo.color, fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                          {trendInfo.arrow ? `${trendInfo.arrow} ${trendInfo.label}` : trendInfo.label}
                        </td>
                        <td
                          style={{
                            textAlign: 'right',
                            fontVariantNumeric: 'tabular-nums',
                            color: 'var(--ink-muted)',
                            whiteSpace: 'nowrap',
                            fontSize: '0.8rem',
                          }}
                        >
                          {r.stale ? `${ago(r.newest.ts, now)} ago` : accraClockShort(r.newest.ts)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Card: Next 24/48 h outlook */}
        <section className="ed-card" aria-label={`Next ${horizon} hour PM2.5 outlook for ${focusedName}`}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <h2 className="ed-card-title" style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>
                Next {horizon} h outlook · {focusedName}
              </h2>
              <p className="ed-card-sub" style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                {rainSubtitle}
              </p>
              {prediction && staleForecastStart(prediction) && (
                <p className="ed-card-sub" style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--warn)' }}>
                  Starts from the station's last reading, {staleForecastStart(prediction)} GMT, not from now.
                </p>
              )}
            </div>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              {prediction && (
                <span
                  className={`ed-pill ${prediction.model_version.includes('naive') ? 'ed-pill-warn' : 'ed-pill-muted'}`}
                  title={`Station ${prediction.station} · ${prediction.model_version}`}
                >
                  Model: {prediction.model_version}
                </span>
              )}
              <div className="ed-tf-group" role="tablist" aria-label="Forecast horizon">
                <button
                  type="button"
                  role="tab"
                  aria-selected={horizon === 24}
                  className={horizon === 24 ? 'active' : undefined}
                  onClick={() => setHorizon(24)}
                >
                  24 h
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={horizon === 48}
                  className={horizon === 48 ? 'active' : undefined}
                  onClick={() => setHorizon(48)}
                >
                  48 h
                </button>
              </div>
            </div>
          </div>

          {forecastLoading ? (
            <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--ink-muted)', fontSize: '0.84rem' }}>
              Loading {horizon} h PM2.5 forecast…
            </div>
          ) : forecastError ? (
            <div className="ed-advice ed-advice-warn" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: '0.82rem' }}>
                <strong>Forecast unavailable:</strong> {forecastError}
              </span>
              <button type="button" className="ed-btn-outline" onClick={() => setForecastRetry((n) => n + 1)}>
                Retry
              </button>
            </div>
          ) : outlookSlots.length === 0 ? (
            <p style={{ margin: '12px 0', color: 'var(--ink-muted)', fontSize: '0.84rem' }}>
              No hourly forecast points returned by /predictions/pm25 yet.
            </p>
          ) : (
            <>
              <div className="ed-outlook-grid" role="list" aria-label={`${horizon}-hour PM2.5 forecast tiles`}>
                {outlookSlots.map((pt) => {
                  const style = tileStyle(pt.pm25);
                  const iconKind = chooseTileIconKind(pt, weather);
                  return (
                    <div
                      key={pt.ts}
                      role="listitem"
                      className="ed-outlook-tile"
                      title={`${accraDateShort(pt.ts)} GMT · ${pt.pm25.toFixed(1)} µg/m³`}
                      style={{
                        background: style.bg,
                        border: `1px solid ${style.border}`,
                      }}
                    >
                      <span style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', fontVariantNumeric: 'tabular-nums' }}>
                        {accraClockShort(pt.ts)}
                      </span>
                      <OutlookIcon kind={iconKind} color={style.iconInk} />
                      <strong
                        style={{
                          fontSize: '0.95rem',
                          fontWeight: 700,
                          color: style.ink,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {Math.round(pt.pm25)}
                      </strong>
                    </div>
                  );
                })}
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                  marginTop: 6,
                  fontSize: '0.75rem',
                  color: 'var(--ink-muted)',
                }}
              >
                <span>
                  {forecastPeak
                    ? `Peak forecast: ${forecastPeak.pm25.toFixed(1)} µg/m³ at ${accraDateShort(forecastPeak.ts)} GMT`
                    : 'Values in µg/m³ (Accra GMT)'}
                </span>
                {prediction && (
                  <span>
                    Station: <code style={{ fontSize: '0.73rem' }}>{prediction.station}</code>
                  </span>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
