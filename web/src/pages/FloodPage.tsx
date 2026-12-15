// Flood & Drains editorial detail page: 4 KPI cards, live & historical Odaw drain chart (50 / 60 cm lines),
// focused drain inspector, flood alerts table, and interactive SVG Odaw channel & drain corridor map.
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
import { fetchHourlyHistory, type Alert, type OpenDataRow, type Reading } from '../api';
import {
  DOMAINS,
  levelOf,
  placeOf,
  sensorLabels,
  type Level,
} from '../domains';
import { ago, isStale, smooth } from '../readings';
import type { AlertBuckets, AllDomainsLive } from '../shell/nav';
import { rainExpected, whenLabel, type Weather } from '../weather';
import {
  TIMEFRAMES,
  accraClockShort,
  accraDateShort,
  downloadJson,
  placeSvgPos,
  timeframeWindow,
  type Timeframe,
} from './pageHelpers';

export interface FloodPageProps {
  live: AllDomainsLive;
  alerts: AlertBuckets;
  weather: Weather | null;
  now: number;
  selectedLocation: SelectedLocation;
  onSelectLocation: (loc: SelectedLocation) => void;
  onFocusLocation: (loc: AccraPlaceId) => void;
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

const WATCH_CM = DOMAINS.flood.watchFrom; // 50 cm
const WARN_CM = DOMAINS.flood.dangerFrom; // 60 cm
const SCALE_MAX_CM = DOMAINS.flood.axisMax; // 80 cm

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

function drainColor(cm: number, stale = false): string {
  if (stale) return '#9ca3af';
  const lvl: Level = levelOf(DOMAINS.flood, cm);
  if (lvl === 'danger') return '#dc2626';
  if (lvl === 'watch') return '#d97706';
  return '#0284c7';
}

function drainPill(cm: number, stale: boolean): { label: string; toneClass: string; dotColor: string } {
  if (stale) {
    return { label: 'Offline', toneClass: 'ed-pill-muted', dotColor: '#9ca3af' };
  }
  const lvl = levelOf(DOMAINS.flood, cm);
  if (lvl === 'danger') return { label: 'Warning', toneClass: 'ed-pill-danger', dotColor: '#dc2626' };
  if (lvl === 'watch') return { label: 'Watch', toneClass: 'ed-pill-warn', dotColor: '#d97706' };
  return { label: 'Normal', toneClass: 'ed-pill-ok', dotColor: '#16a34a' };
}

function floodAdvice(
  cm: number,
  stale: boolean,
  weather: Weather | null,
): { toneClass: string; title: string; body: string } {
  if (stale) {
    return {
      toneClass: 'ed-advice-muted',
      title: 'Gauge offline.',
      body: 'No live drain reading received in the last 3 minutes. Verify telemetry or monitor the paired Odaw channel gauge.',
    };
  }
  const lvl = levelOf(DOMAINS.flood, cm);
  if (lvl === 'danger') {
    return {
      toneClass: 'ed-advice-danger',
      title: 'Flood warning active.',
      body: 'Water has reached or exceeded the 60 cm warning threshold. Dispatch AMA drainage crews and keep traffic clear of Circle and Odaw underpasses.',
    };
  }
  if (lvl === 'watch') {
    return {
      toneClass: 'ed-advice-warn',
      title: 'Drain on watch.',
      body: 'Water level is between 50 cm and 60 cm. Monitor upstream Nima tributary inflows and prepare flood barriers if rainfall intensifies.',
    };
  }
  if (weather && rainExpected(weather)) {
    return {
      toneClass: 'ed-advice-warn',
      title: 'Normal level · rain expected.',
      body: `Current level is safely below 50 cm, but ${weather.rainMm.toFixed(1)} mm of rain is forecast in the next 24 h. Keep intake grates clear.`,
    };
  }
  return {
    toneClass: 'ed-advice-ok',
    title: 'Channel normal.',
    body: 'Odaw drain water level is safely below the 50 cm watch line with normal flow clearance.',
  };
}

function compute15mDelta(readings: Reading[]): number | null {
  if (readings.length < 2) return null;
  const newest = readings[readings.length - 1];
  const target = Date.parse(newest.ts) - 15 * 60 * 1000;
  const earlier = readings.find((r) => Date.parse(r.ts) >= target) ?? readings[0];
  if (earlier === newest) return null;
  return Math.round((newest.value - earlier.value) * 10) / 10;
}

function toPlaceId(neighbourhood: string, deviceId?: string): AccraPlaceId | null {
  if (deviceId) {
    const fromDev = placeIdOf(deviceId);
    if (fromDev) return fromDev;
  }
  const slug = neighbourhood.trim().toLowerCase().replace(/\s+/g, '-');
  return slug in ACCRA_PLACES ? (slug as AccraPlaceId) : null;
}

function alertKindLabel(kind: Alert['kind']): string {
  if (kind === 'flood_warning') return 'Flood warning';
  if (kind === 'anomaly') return 'Rapid rise';
  return 'Bin due';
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

export function FloodPage({
  live,
  alerts,
  weather,
  now,
  selectedLocation,
  onSelectLocation,
  onFocusLocation,
}: FloodPageProps) {
  const info = DOMAINS.flood;
  const byDevice = live.byDomain.flood;
  const lastSeen = live.lastSeenByDomain.flood;

  const rows = useMemo(() => buildRows(byDevice, lastSeen, now), [byDevice, lastSeen, now]);
  const labels = useMemo(() => sensorLabels(info, rows.map((r) => r.id)), [info, rows]);
  const deviceIdsKey = useMemo(() => rows.map((r) => r.id).sort().join(','), [rows]);

  const [tf, setTf] = useState<Timeframe>('live');
  const [picked, setPicked] = useState<string | null>(null);
  const [hourlyByDevice, setHourlyByDevice] = useState<Record<string, SeriesPoint[]>>({});
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Sync focused drain when district dropdown selects a place with a drain gauge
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
    (selectedLocation !== 'all' && ACCRA_PLACES[selectedLocation].domains.includes('flood')
      ? selectedLocation
      : 'asylum-down');
  const focusedName = focusedId ? labels[focusedId] ?? placeOf(focusedId) : ACCRA_PLACES[focusedPlaceId].name;

  // Fetch real hourly history when timeframe is 24h / 7d / 30d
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
      setHistoryError(failed === ids.length ? 'Could not load hourly drain rollups from the API.' : null);
      setHistoryLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [tf, deviceIdsKey]);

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

  // Unified chart rows
  const { chartData, xMin, xMax, yMax } = useMemo(() => {
    const bucketMs = tf === 'live' ? 15_000 : 3_600_000;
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
    const topY = Math.ceil(Math.max(SCALE_MAX_CM, maxVal * 1.12) / 10) * 10;
    return { chartData: sorted, xMin: minT, xMax: maxT, yMax: topY };
  }, [activeSeriesByDevice, tf, now]);

  // KPI computations
  const freshRows = useMemo(() => rows.filter((r) => !r.stale), [rows]);
  const offlineCount = rows.length - freshRows.length;
  const warningCount = useMemo(
    () => freshRows.filter((r) => r.newest.value >= WARN_CM).length,
    [freshRows],
  );
  const watchCount = useMemo(
    () => freshRows.filter((r) => r.newest.value >= WATCH_CM && r.newest.value < WARN_CM).length,
    [freshRows],
  );
  const highestFresh = freshRows[0] ?? null;

  const openFloodAlerts = useMemo(
    () => alerts.open.filter((a) => a.domain === 'flood'),
    [alerts.open],
  );
  const closedFloodAlerts = useMemo(
    () => alerts.closed.filter((a) => a.domain === 'flood').slice(0, 8),
    [alerts.closed],
  );
  const combinedAlerts = useMemo(
    () => [...openFloodAlerts, ...closedFloodAlerts].slice(0, 10),
    [openFloodAlerts, closedFloodAlerts],
  );

  // Focused drain inspector stats
  const focusedStats = useMemo(() => {
    if (!focusedRow) {
      return {
        vsWarn: null as number | null,
        peak: null as number | null,
        change15m: null as number | null,
        deltaLabel: '',
      };
    }
    const pts = activeSeriesByDevice[focusedRow.id] ?? [];
    const curVal = focusedRow.newest.value;
    const peak = pts.length > 0 ? Math.max(...pts.map((p) => p.max ?? p.value)) : curVal;
    const change15m = focusedRow.stale ? null : compute15mDelta(focusedRow.readings);
    const vsWarn = Math.round((curVal - WARN_CM) * 10) / 10;

    let deltaLabel = '';
    if (focusedRow.stale) {
      deltaLabel = `Last seen ${ago(focusedRow.newest.ts, now)} ago`;
    } else if (change15m === null) {
      deltaLabel = '→ steady';
    } else if (Math.abs(change15m) < 0.5) {
      deltaLabel = '→ steady in 15 min';
    } else if (change15m > 0) {
      deltaLabel = `↑ +${change15m.toFixed(1)} in 15 min`;
    } else {
      deltaLabel = `↓ ${change15m.toFixed(1)} in 15 min`;
    }

    return { vsWarn, peak: Math.round(peak * 10) / 10, change15m, deltaLabel };
  }, [focusedRow, activeSeriesByDevice, now]);

  const tfMeta = timeframeWindow(tf, new Date(now));
  const otherDeviceIds = useMemo(
    () => rows.map((r) => r.id).filter((id) => id !== focusedId),
    [rows, focusedId],
  );

  const focusedPill = focusedRow
    ? drainPill(focusedRow.newest.value, focusedRow.stale)
    : { label: 'No data', toneClass: 'ed-pill-muted', dotColor: '#9ca3af' };
  const focusedAdvice = focusedRow
    ? floodAdvice(focusedRow.newest.value, focusedRow.stale, weather)
    : floodAdvice(0, true, weather);
  const focusedLineColor = focusedRow ? drainColor(focusedRow.newest.value, focusedRow.stale) : '#0284c7';

  const gaugePct = focusedRow
    ? Math.max(2, Math.min(98, (focusedRow.newest.value / SCALE_MAX_CM) * 100))
    : 0;

  // SVG Map positions for Accra neighbourhoods & Odaw channel
  const mapCoords = useMemo(() => {
    const pos: Record<AccraPlaceId, { x: number; y: number }> = {
      makola: placeSvgPos('makola'),
      jamestown: placeSvgPos('jamestown'),
      nima: placeSvgPos('nima'),
      'asylum-down': placeSvgPos('asylum-down'),
      'east-legon': placeSvgPos('east-legon'),
      madina: placeSvgPos('madina'),
    };
    return pos;
  }, []);

  // Build map drain markers from real sensors (fallback to canonical Nima & Asylum Down placeholders if loading)
  const mapDrainNodes = useMemo(() => {
    if (rows.length > 0) {
      return rows
        .map((r) => {
          const pid = placeIdOf(r.id);
          if (!pid) return null;
          return {
            id: r.id,
            placeId: pid,
            name: labels[r.id] ?? placeOf(r.id),
            pos: mapCoords[pid],
            value: r.newest.value,
            stale: r.stale,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
    }
    return (['asylum-down', 'nima'] as AccraPlaceId[]).map((pid) => ({
      id: `fl-${pid}-001`,
      placeId: pid,
      name: ACCRA_PLACES[pid].name,
      pos: mapCoords[pid],
      value: null as number | null,
      stale: true,
    }));
  }, [rows, labels, mapCoords]);

  const contextPlaces: AccraPlaceId[] = ['madina', 'east-legon', 'makola', 'jamestown'];

  function handleExport() {
    downloadJson('smartcity-flood-drains.json', {
      exported_at: new Date().toISOString(),
      timeframe: tf,
      selected_location: selectedLocation,
      focused_drain: focusedId,
      thresholds_cm: { watch: WATCH_CM, warning: WARN_CM },
      weather_24h: weather,
      drains: rows.map((r) => ({
        device_id: r.id,
        district: labels[r.id] ?? placeOf(r.id),
        level_cm: r.newest.value,
        stale: r.stale,
        ts: r.newest.ts,
        status: drainPill(r.newest.value, r.stale).label,
        change_15m_cm: r.stale ? null : compute15mDelta(r.readings),
      })),
      chart_series: activeSeriesByDevice,
      alerts: {
        open: openFloodAlerts,
        closed: closedFloodAlerts,
      },
    });
  }

  const monitoredNames =
    rows.length > 0
      ? rows.map((r) => placeOf(r.id)).join(', ')
      : 'Asylum Down, Nima';

  return (
    <div className="ed-page" aria-label="Flood and drain monitoring">
      {/* Header bar */}
      <header className="ed-page-head">
        <div>
          <p className="ed-breadcrumb">Monitor / Flood &amp; drains</p>
          <h1 className="ed-page-title">Flood &amp; drains</h1>
          <p className="ed-page-sub">
            {rows.length || 2} drain gauges · Odaw channel · 50 / 60 cm warning lines
            {offlineCount > 0 ? ` · ${offlineCount} offline` : ''}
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

      {/* Row 1: 4 KPI Cards */}
      <section className="ed-kpi-grid" aria-label="Flood monitoring summary">
        <div className="ed-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="ed-kpi-label">Drains monitored</span>
            <span className={`ed-pill ${offlineCount === 0 && rows.length > 0 ? 'ed-pill-ok' : 'ed-pill-warn'}`}>
              <span
                aria-hidden="true"
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  display: 'inline-block',
                  background: offlineCount === 0 && rows.length > 0 ? '#16a34a' : '#d97706',
                }}
              />
              {offlineCount === 0 && rows.length > 0 ? 'Live' : `${offlineCount} offline`}
            </span>
          </div>
          <strong className="ed-kpi-val" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {rows.length}
          </strong>
          <span className="ed-kpi-sub">{monitoredNames}</span>
        </div>

        <div className="ed-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="ed-kpi-label">Warning (≥ 60 cm)</span>
            {openFloodAlerts.length > 0 && (
              <span className="ed-pill ed-pill-danger">Active</span>
            )}
          </div>
          <strong
            className="ed-kpi-val"
            style={{
              fontVariantNumeric: 'tabular-nums',
              color: warningCount > 0 ? '#dc2626' : undefined,
            }}
          >
            {warningCount}
          </strong>
          <span className="ed-kpi-sub" style={{ color: openFloodAlerts.length > 0 ? '#dc2626' : undefined }}>
            {openFloodAlerts.length > 0
              ? `${openFloodAlerts.length} open flood ${openFloodAlerts.length === 1 ? 'alert' : 'alerts'}`
              : 'No active flood alerts'}
          </span>
        </div>

        <div className="ed-kpi-card">
          <span className="ed-kpi-label">Watch (≥ 50 cm)</span>
          <strong
            className="ed-kpi-val"
            style={{
              fontVariantNumeric: 'tabular-nums',
              color: watchCount > 0 ? '#d97706' : undefined,
            }}
          >
            {watchCount}
          </strong>
          <span className="ed-kpi-sub" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {highestFresh
              ? `Peak now: ${highestFresh.newest.value.toFixed(1)} cm · ${placeOf(highestFresh.id)}`
              : 'No live drain readings'}
          </span>
        </div>

        <div className="ed-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="ed-kpi-label">24 h rain outlook</span>
            {weather && rainExpected(weather) && (
              <span className="ed-pill ed-pill-warn">Rain likely</span>
            )}
          </div>
          <strong className="ed-kpi-val" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {weather ? `${weather.rainChance}%` : '—'}
          </strong>
          <span className="ed-kpi-sub">
            {weather
              ? `${weather.rainMm.toFixed(1)} mm total${weather.rainFrom ? ` · from ${whenLabel(weather.rainFrom, new Date(now))}` : ''}`
              : 'Unavailable'}
          </span>
        </div>
      </section>

      {/* Row 2: 64% Drain Level Chart | 36% Focused Drain Inspector */}
      <div className="ed-split-64">
        {/* Left Card: Drain Water Level Chart */}
        <section className="ed-card" aria-label="Drain water level chart">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <h2 className="ed-card-title" style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>
                Drain water level {tfMeta.caption}
              </h2>
              <p className="ed-card-sub" style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                {focusedName} highlighted · Odaw thresholds: 50 cm watch / 60 cm flood warning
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

          {/* Clickable drain chips */}
          <div className="ed-chip-bar" role="list" aria-label="Odaw drain gauges sorted worst first">
            {rows.map((r) => {
              const isSelected = r.id === focusedId;
              const dotColor = drainColor(r.newest.value, r.stale);
              return (
                <button
                  key={r.id}
                  type="button"
                  role="listitem"
                  aria-pressed={isSelected}
                  className={`ed-district-chip${isSelected ? ' active' : ''}${r.stale ? ' stale' : ''}`}
                  onClick={() => setPicked(r.id)}
                >
                  <span
                    aria-hidden="true"
                    style={{ width: 7, height: 7, borderRadius: '50%', display: 'inline-block', background: dotColor }}
                  />
                  <span>{labels[r.id] ?? placeOf(r.id)}</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700, opacity: r.stale ? 0.65 : 1 }}>
                    {r.stale ? '—' : `${r.newest.value.toFixed(1)} cm`}
                  </strong>
                </button>
              );
            })}
          </div>

          {/* Recharts LineChart with 50 cm Watch & 60 cm Warning lines */}
          <div style={{ width: '100%', height: 276 }}>
            {historyLoading ? (
              <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--ink-muted)', fontSize: '0.84rem' }}>
                Loading {tf} hourly drain rollups…
              </div>
            ) : historyError ? (
              <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--danger)', fontSize: '0.84rem' }}>
                {historyError}
              </div>
            ) : chartData.length === 0 ? (
              <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--ink-muted)', fontSize: '0.84rem', textAlign: 'center' }}>
                <div>
                  <strong style={{ color: 'var(--ink)', display: 'block', marginBottom: 4 }}>
                    No drain readings {tfMeta.caption}.
                  </strong>
                  <span>
                    {rows[0] ? `Last reading ${ago(rows[0].newest.ts, now)} ago.` : 'Waiting for Odaw drain gauges…'}
                  </span>
                </div>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={276}>
                <LineChart data={chartData} margin={{ top: 10, right: 14, bottom: 6, left: -12 }}>
                  <ReferenceArea y1={0} y2={WATCH_CM} fill="#22c55e" fillOpacity={0.1} />
                  <ReferenceArea y1={WATCH_CM} y2={WARN_CM} fill="#f59e0b" fillOpacity={0.16} />
                  <ReferenceArea y1={WARN_CM} y2={yMax} fill="#ef4444" fillOpacity={0.15} />

                  <CartesianGrid stroke="var(--border)" strokeOpacity={0.18} vertical={false} />

                  <ReferenceLine
                    y={WATCH_CM}
                    stroke="#d97706"
                    strokeDasharray="4 4"
                    strokeWidth={1.3}
                    label={{
                      value: '50 cm watch',
                      position: 'insideBottomRight',
                      fill: '#b45309',
                      fontSize: 10.5,
                      fontWeight: 600,
                    }}
                  />
                  <ReferenceLine
                    y={WARN_CM}
                    stroke="#dc2626"
                    strokeDasharray="4 4"
                    strokeWidth={1.4}
                    label={{
                      value: '60 cm warning',
                      position: 'insideTopRight',
                      fill: '#b91c1c',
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
                    formatter={(value, name) => [`${Number(value).toFixed(1)} cm`, String(name)]}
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
                      strokeOpacity={0.5}
                      strokeWidth={1.5}
                      dot={false}
                      activeDot={{ r: 3 }}
                      connectNulls
                      isAnimationActive={false}
                    />
                  ))}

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

        {/* Right Card: Focused Drain Inspector */}
        <section className="ed-card" aria-label={`Focused drain inspector for ${focusedName}`}>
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

          {/* Huge cm readout */}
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
            <span style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', fontWeight: 500 }}>cm</span>
            {focusedStats.deltaLabel && (
              <span
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color:
                    focusedRow?.stale
                      ? 'var(--ink-muted)'
                      : focusedStats.change15m !== null && focusedStats.change15m >= 0.5
                        ? '#dc2626'
                        : focusedStats.change15m !== null && focusedStats.change15m <= -0.5
                          ? '#16a34a'
                          : 'var(--ink-muted)',
                }}
              >
                · {focusedStats.deltaLabel}
              </span>
            )}
          </div>

          {/* Horizontal gauge bar against 50 / 60 cm */}
          <div>
            <div
              className="ed-gauge-bar"
              role="meter"
              aria-label={`Water level gauge for ${focusedName}`}
              aria-valuemin={0}
              aria-valuemax={SCALE_MAX_CM}
              aria-valuenow={focusedRow?.newest.value ?? 0}
              style={{
                position: 'relative',
                height: 8,
                borderRadius: 999,
                background: 'linear-gradient(90deg, #0284c7 0%, #16a34a 58%, #f59e0b 68%, #dc2626 82%)',
                margin: '6px 0 4px',
              }}
            >
              {/* 50 cm watch tick (62.5%) */}
              <span
                aria-hidden="true"
                title="50 cm watch line"
                style={{
                  position: 'absolute',
                  top: -2,
                  bottom: -2,
                  left: `${(WATCH_CM / SCALE_MAX_CM) * 100}%`,
                  width: 1.5,
                  background: '#ffffff',
                  opacity: 0.9,
                }}
              />
              {/* 60 cm warning tick (75%) */}
              <span
                aria-hidden="true"
                title="60 cm warning line"
                style={{
                  position: 'absolute',
                  top: -2,
                  bottom: -2,
                  left: `${(WARN_CM / SCALE_MAX_CM) * 100}%`,
                  width: 1.5,
                  background: '#ffffff',
                  opacity: 0.9,
                }}
              />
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
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--ink-muted)' }}>
              <span>0 cm</span>
              <span>50 cm watch · 60 cm warn</span>
              <span>80 cm</span>
            </div>
          </div>

          {/* 2x2 Stat Grid */}
          <div className="ed-mini-grid">
            <div className="ed-mini-cell">
              <span className="ed-mini-label">vs 60 cm line</span>
              <strong
                className="ed-mini-val"
                style={{
                  fontVariantNumeric: 'tabular-nums',
                  color:
                    focusedStats.vsWarn !== null && focusedStats.vsWarn >= 0 && !focusedRow?.stale
                      ? '#dc2626'
                      : undefined,
                }}
              >
                {focusedStats.vsWarn !== null && !focusedRow?.stale
                  ? `${focusedStats.vsWarn >= 0 ? '+' : ''}${focusedStats.vsWarn.toFixed(1)} cm`
                  : '—'}
              </strong>
            </div>
            <div className="ed-mini-cell">
              <span className="ed-mini-label">Period peak</span>
              <strong className="ed-mini-val" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {focusedStats.peak !== null ? `${focusedStats.peak.toFixed(1)} cm` : '—'}
              </strong>
            </div>
            <div className="ed-mini-cell">
              <span className="ed-mini-label">15-min change</span>
              <strong className="ed-mini-val" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {focusedStats.change15m !== null
                  ? `${focusedStats.change15m >= 0 ? '+' : ''}${focusedStats.change15m.toFixed(1)} cm`
                  : '—'}
              </strong>
            </div>
            <div className="ed-mini-cell">
              <span className="ed-mini-label">Sensor</span>
              <strong className="ed-mini-val" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '0.78rem' }}>
                {focusedId ?? '—'}
              </strong>
            </div>
          </div>

          {/* Flood safety advice */}
          <div className={`ed-advice ${focusedAdvice.toneClass}`}>
            <p style={{ margin: 0, fontSize: '0.79rem', lineHeight: 1.48 }}>
              <strong>{focusedAdvice.title}</strong> {focusedAdvice.body}
            </p>
          </div>

          {/* Action button */}
          <div style={{ marginTop: 'auto' }}>
            <button
              type="button"
              className="ed-btn-dark"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={() => onFocusLocation(focusedPlaceId)}
            >
              Focus on 3D map
            </button>
          </div>
        </section>
      </div>

      {/* Row 3: 50% Active & Recent Flood Alerts | 50% Odaw Channel & Drain Corridor Map */}
      <div className="ed-split-50">
        {/* Left Card: Flood alerts table */}
        <section className="ed-card" aria-label="Active and recent flood alerts">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <h2 className="ed-card-title" style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>
                Flood alerts
              </h2>
              <p className="ed-card-sub" style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                Automated 60 cm warnings &amp; rapid-rise anomalies (Accra GMT)
              </p>
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span className={`ed-pill ${openFloodAlerts.length > 0 ? 'ed-pill-danger' : 'ed-pill-ok'}`}>
                {openFloodAlerts.length} open
              </span>
              <span className="ed-pill ed-pill-muted">{closedFloodAlerts.length} recent</span>
            </div>
          </div>

          {combinedAlerts.length === 0 ? (
            <p style={{ margin: '10px 0', color: 'var(--ink-muted)', fontSize: '0.84rem' }}>
              No active or recent flood warnings recorded. All Odaw gauges are operating within normal bounds.
            </p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="ed-table">
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>District</th>
                    <th>Opened</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {combinedAlerts.map((a) => {
                    const place = toPlaceId(a.neighbourhood, a.device_id);
                    const isOpen = a.status === 'open';
                    const toneClass = !isOpen
                      ? 'ed-pill-muted'
                      : a.kind === 'flood_warning'
                        ? 'ed-pill-danger'
                        : 'ed-pill-warn';
                    const dotColor = !isOpen
                      ? '#9ca3af'
                      : a.kind === 'flood_warning'
                        ? '#dc2626'
                        : '#d97706';
                    return (
                      <tr
                        key={a.id}
                        style={{ cursor: place ? 'pointer' : undefined }}
                        onClick={() => {
                          if (a.device_id && rows.some((r) => r.id === a.device_id)) {
                            setPicked(a.device_id);
                          } else if (place) {
                            const match = rows.find((r) => placeIdOf(r.id) === place);
                            if (match) setPicked(match.id);
                            else onFocusLocation(place);
                          }
                        }}
                      >
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span className={`ed-pill ${toneClass}`}>
                            <span
                              aria-hidden="true"
                              style={{ width: 6, height: 6, borderRadius: '50%', display: 'inline-block', background: dotColor }}
                            />
                            {alertKindLabel(a.kind)}
                            {!isOpen ? ' · closed' : ''}
                          </span>
                        </td>
                        <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{a.neighbourhood}</td>
                        <td style={{ whiteSpace: 'nowrap', fontSize: '0.78rem', color: 'var(--ink-muted)', fontVariantNumeric: 'tabular-nums' }}>
                          {accraDateShort(a.opened_at)}
                        </td>
                        <td style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>{a.reason}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Card: Inline SVG Odaw Channel & Drain Corridor Map */}
        <section className="ed-card" aria-label="Odaw channel and drain corridor map">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <h2 className="ed-card-title" style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>
                Odaw channel &amp; drain corridor
              </h2>
              <p className="ed-card-sub" style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                Real Accra coordinates · click a drain marker to inspect
              </p>
            </div>
            <button
              type="button"
              className="ed-btn-outline"
              style={{ padding: '4px 10px', fontSize: '0.74rem' }}
              onClick={() => onFocusLocation(focusedPlaceId)}
            >
              Open 3D map
            </button>
          </div>

          <div
            style={{
              borderRadius: 12,
              overflow: 'hidden',
              border: '1px solid color-mix(in srgb, var(--border) 35%, transparent)',
              background: 'color-mix(in srgb, var(--bg) 60%, var(--surface))',
            }}
          >
            <svg
              viewBox="0 0 840 240"
              role="img"
              aria-label="Schematic map of the Odaw drainage corridor in Accra with live Nima and Asylum Down gauge levels"
              style={{ width: '100%', height: 'auto', display: 'block' }}
            >
              {/* Soft land canvas */}
              <rect x="0" y="0" width="840" height="240" fill="#f7f5f0" />

              {/* Subtle map grid */}
              {[60, 120, 180].map((y) => (
                <line key={`hy-${y}`} x1="0" y1={y} x2="840" y2={y} stroke="#e5e1d8" strokeWidth="1" strokeDasharray="3 4" />
              ))}
              {[140, 280, 420, 560, 700].map((x) => (
                <line key={`vx-${x}`} x1={x} y1="0" x2={x} y2="240" stroke="#e5e1d8" strokeWidth="1" strokeDasharray="3 4" />
              ))}

              {/* Gulf of Guinea coastline along south / southeast */}
              <path
                d="M 0 214 Q 140 222 250 212 T 520 198 T 840 176 L 840 240 L 0 240 Z"
                fill="#dbeafe"
                stroke="#93c5fd"
                strokeWidth="1.5"
              />
              <text
                x="635"
                y="222"
                fill="#3b82f6"
                fontSize="10"
                fontWeight="700"
                letterSpacing="1.6"
                opacity="0.78"
              >
                GULF OF GUINEA
              </text>

              {/* Korle Lagoon basin near Asylum Down / Jamestown outfall */}
              <ellipse
                cx={mapCoords.jamestown.x - 10}
                cy={mapCoords.jamestown.y - 6}
                rx="28"
                ry="12"
                fill="#bfdbfe"
                stroke="#60a5fa"
                strokeWidth="1.2"
              />
              <text
                x={mapCoords.jamestown.x - 76}
                y={mapCoords.jamestown.y - 2}
                fill="#2563eb"
                fontSize="9.5"
                fontWeight="600"
                opacity="0.85"
              >
                Korle Lagoon
              </text>

              {/* Odaw main channel flowing from Madina valley -> Circle/Asylum Down -> Korle Lagoon */}
              <path
                d={`M ${mapCoords.madina.x - 45} 14 C ${mapCoords.madina.x - 85} 62, ${mapCoords['asylum-down'].x + 24} 95, ${mapCoords['asylum-down'].x} ${mapCoords['asylum-down'].y} S ${mapCoords.jamestown.x - 4} ${mapCoords.jamestown.y - 14}, ${mapCoords.jamestown.x - 10} ${mapCoords.jamestown.y + 4}`}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="5"
                strokeLinecap="round"
                opacity="0.55"
              />
              <path
                d={`M ${mapCoords.madina.x - 45} 14 C ${mapCoords.madina.x - 85} 62, ${mapCoords['asylum-down'].x + 24} 95, ${mapCoords['asylum-down'].x} ${mapCoords['asylum-down'].y} S ${mapCoords.jamestown.x - 4} ${mapCoords.jamestown.y - 14}, ${mapCoords.jamestown.x - 10} ${mapCoords.jamestown.y + 4}`}
                fill="none"
                stroke="#0284c7"
                strokeWidth="2"
                strokeLinecap="round"
              />

              {/* Nima Creek tributary feeding into Odaw main channel near Asylum Down */}
              <path
                d={`M ${mapCoords.nima.x + 58} ${mapCoords.nima.y - 18} Q ${mapCoords.nima.x + 22} ${mapCoords.nima.y - 4}, ${mapCoords.nima.x} ${mapCoords.nima.y} T ${mapCoords['asylum-down'].x} ${mapCoords['asylum-down'].y}`}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="3.5"
                strokeLinecap="round"
                opacity="0.55"
              />
              <path
                d={`M ${mapCoords.nima.x + 58} ${mapCoords.nima.y - 18} Q ${mapCoords.nima.x + 22} ${mapCoords.nima.y - 4}, ${mapCoords.nima.x} ${mapCoords.nima.y} T ${mapCoords['asylum-down'].x} ${mapCoords['asylum-down'].y}`}
                fill="none"
                stroke="#0284c7"
                strokeWidth="1.5"
                strokeDasharray="4 3"
                strokeLinecap="round"
              />

              <text
                x={mapCoords['asylum-down'].x - 82}
                y={mapCoords['asylum-down'].y - 34}
                fill="#0369a1"
                fontSize="10"
                fontWeight="700"
              >
                Odaw River
              </text>

              {/* Context neighbourhood landmarks */}
              {contextPlaces.map((pid) => {
                const pt = mapCoords[pid];
                const labelOffsetY = pid === 'jamestown' ? 16 : -10;
                return (
                  <g key={pid}>
                    <circle cx={pt.x} cy={pt.y} r="3.5" fill="#9ca3af" stroke="#ffffff" strokeWidth="1.5" />
                    <text
                      x={pt.x + 8}
                      y={pt.y + labelOffsetY / 2 + 4}
                      fill="#6b7280"
                      fontSize="10.5"
                      fontWeight="500"
                    >
                      {ACCRA_PLACES[pid].name}
                    </text>
                  </g>
                );
              })}

              {/* Interactive live drain gauge markers */}
              {mapDrainNodes.map((node) => {
                const isSelected = node.id === focusedId;
                const fill = node.value !== null ? drainColor(node.value, node.stale) : '#9ca3af';
                const badgeText = node.value !== null && !node.stale ? `${node.value.toFixed(1)} cm` : 'Offline';
                const placeLeft = node.placeId === 'asylum-down';
                const badgeW = placeLeft ? 156 : 134;
                const badgeX = placeLeft ? node.pos.x - badgeW - 14 : node.pos.x + 14;
                const badgeY = node.pos.y - 13;

                return (
                  <g
                    key={node.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${node.name} drain gauge: ${badgeText}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setPicked(node.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setPicked(node.id);
                      }
                    }}
                  >
                    {isSelected && (
                      <circle
                        cx={node.pos.x}
                        cy={node.pos.y}
                        r="16"
                        fill={fill}
                        fillOpacity="0.18"
                        stroke={fill}
                        strokeWidth="1.5"
                      />
                    )}
                    <circle
                      cx={node.pos.x}
                      cy={node.pos.y}
                      r="8"
                      fill={fill}
                      stroke="#ffffff"
                      strokeWidth="2.5"
                    />

                    {/* Crisp live reading pill */}
                    <rect
                      x={badgeX}
                      y={badgeY}
                      width={badgeW}
                      height="26"
                      rx="13"
                      fill={isSelected ? '#18181b' : '#ffffff'}
                      stroke={isSelected ? '#18181b' : '#d6d3cb'}
                      strokeWidth="1"
                    />
                    <text
                      x={badgeX + 10}
                      y={badgeY + 16.5}
                      fill={isSelected ? '#ffffff' : '#1f2937'}
                      fontSize="11"
                      fontWeight="700"
                    >
                      {node.name}
                    </text>
                    <text
                      x={badgeX + badgeW - 10}
                      y={badgeY + 16.5}
                      textAnchor="end"
                      fill={isSelected ? '#93c5fd' : fill}
                      fontSize="11"
                      fontWeight="700"
                    >
                      {badgeText}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Map legend */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              flexWrap: 'wrap',
              fontSize: '0.74rem',
              color: 'var(--ink-muted)',
              marginTop: 4,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#0284c7', display: 'inline-block' }} />
              &lt; 50 cm Normal
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#d97706', display: 'inline-block' }} />
              50–59 cm Watch
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#dc2626', display: 'inline-block' }} />
              ≥ 60 cm Warning
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginLeft: 'auto' }}>
              <span style={{ width: 14, height: 3, borderRadius: 2, background: '#0284c7', display: 'inline-block' }} />
              Odaw drainage corridor
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
