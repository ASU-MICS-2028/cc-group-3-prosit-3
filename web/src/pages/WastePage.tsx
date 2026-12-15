// Waste Bins monitoring page: live bin fill KPIs, 5-min fill-level bars with 70%/90% ticks,
// automated collection route planner (from ml/waste.py port), and interactive inline SVG Accra Bin map.
import { useEffect, useMemo, useState } from 'react';
import {
  ACCRA_PLACES,
  PLACE_IDS,
  nearestWithDomain,
  placeIdOf,
  type AccraPlaceId,
  type SelectedLocation,
} from '../accraPlaces';
import { fetchOpenData, type OpenDataRow, type Reading } from '../api';
import { DOMAINS, levelOf, sensorLabels, trendOf, type Trend } from '../domains';
import { ago, isStale, smooth } from '../readings';
import type { AllDomainsLive } from '../shell/nav';
import { FULL_PCT, MIN_RATE_PCT_PER_HOUR, SHIFT_H, WATCH_PCT, planWasteRoute, type BinPrediction } from '../wasteRoute';
import {
  TIMEFRAMES,
  accraClockShort,
  downloadJson,
  placeSvgPos,
  timeframeWindow,
  type Timeframe,
} from './pageHelpers';

export interface WastePageProps {
  live: AllDomainsLive;
  now: number;
  selectedLocation: SelectedLocation;
  onSelectLocation: (loc: SelectedLocation) => void;
  onFocusLocation: (loc: AccraPlaceId) => void;
  onShowRouteOnMap: () => void;
}

interface BinRow {
  id: string;
  label: string;
  placeId: AccraPlaceId | null;
  readings: Reading[];
  newest: Reading;
  displayPct: number; // 5-min smoothed average when live history exists, else newest.value
  stale: boolean;
  trend: Trend | null;
  prediction: BinPrediction | null;
}

const TREND_COPY: Record<Trend, { arrow: string; label: string; color: string }> = {
  rising: { arrow: '↑', label: 'filling', color: '#b45309' },
  steady: { arrow: '→', label: 'steady', color: 'var(--ink-muted)' },
  falling: { arrow: '↓', label: 'emptied', color: '#15803d' },
};

function statusStyle(pct: number, stale: boolean): {
  label: string;
  barColor: string;
  pillBg: string;
  pillColor: string;
  dotColor: string;
  markerFill: string;
} {
  if (stale) {
    return {
      label: 'Offline',
      barColor: '#94a3b8',
      pillBg: 'rgba(148, 163, 184, 0.16)',
      pillColor: '#64748b',
      dotColor: '#94a3b8',
      markerFill: '#94a3b8',
    };
  }
  if (pct >= FULL_PCT) {
    return {
      label: 'Collect now',
      barColor: '#dc2626',
      pillBg: 'rgba(220, 38, 38, 0.12)',
      pillColor: '#b91c1c',
      dotColor: '#dc2626',
      markerFill: '#dc2626',
    };
  }
  if (pct >= WATCH_PCT) {
    return {
      label: 'Collect soon',
      barColor: '#d97706',
      pillBg: 'rgba(217, 119, 6, 0.14)',
      pillColor: '#b45309',
      dotColor: '#d97706',
      markerFill: '#d97706',
    };
  }
  return {
    label: 'OK',
    barColor: '#16803c',
    pillBg: 'rgba(22, 163, 74, 0.12)',
    pillColor: '#15803d',
    dotColor: '#16a34a',
    markerFill: '#16803c',
  };
}

function formatTo90Eta(pred: BinPrediction | null, pct: number, stale: boolean): { text: string; urgent: boolean } {
  if (stale) return { text: '—', urgent: false };
  if (pct >= FULL_PCT || pred?.hoursToFull === 0) return { text: 'Now', urgent: true };
  if (!pred) return { text: '—', urgent: false };
  if (pred.hoursToFull !== null) {
    if (pred.hoursToFull > 24) return { text: '> 1 day', urgent: false };
    if (pred.hoursToFull < 1) return { text: `~${Math.max(0.1, pred.hoursToFull).toFixed(1)} h (est.)`, urgent: true };
    return { text: `~${Math.round(pred.hoursToFull)} h (est.)`, urgent: pred.hoursToFull <= SHIFT_H };
  }
  if (pred.fillRatePctPerHour !== null && pred.fillRatePctPerHour <= MIN_RATE_PCT_PER_HOUR) {
    return { text: '> 1 day', urgent: false };
  }
  return { text: '—', urgent: false };
}

function summarizeNeighbourhoods(rows: BinRow[]): string {
  if (rows.length === 0) return 'No bins reporting';
  const counts = new Map<string, number>();
  for (const r of rows) {
    const name = r.placeId ? ACCRA_PLACES[r.placeId].name : r.label;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, n]) => (n > 1 ? `${name} ×${n}` : name))
    .join(', ');
}

function formatStopName(placeId: AccraPlaceId, depot: AccraPlaceId): string {
  const name = ACCRA_PLACES[placeId].name;
  return placeId === depot ? `${name} Depot` : name;
}

function markerColorForLevel(level: 'normal' | 'watch' | 'danger', stale: boolean): string {
  if (stale) return '#94a3b8';
  if (level === 'danger') return '#dc2626';
  if (level === 'watch') return '#d97706';
  return '#16803c';
}

export function WastePage({
  live,
  now,
  selectedLocation,
  onSelectLocation,
  onFocusLocation,
  onShowRouteOnMap,
}: WastePageProps) {
  const [timeframe, setTimeframe] = useState<Timeframe>('live');
  const [historyRows, setHistoryRows] = useState<OpenDataRow[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [showAirLayer, setShowAirLayer] = useState(false);
  const [showDrainsLayer, setShowDrainsLayer] = useState(false);
  const [showBinsLayer, setShowBinsLayer] = useState(true);
  const [copied, setCopied] = useState(false);

  const info = DOMAINS.waste;
  const byDevice = live.byDomain.waste;
  const lastSeen = live.lastSeenByDomain.waste;

  // Fetch historical hourly waste aggregates when user picks 24 h / 7 d / 30 d
  useEffect(() => {
    if (timeframe === 'live') {
      setHistoryRows(null);
      setHistoryLoading(false);
      return;
    }
    let cancelled = false;
    setHistoryLoading(true);
    const { from, to } = timeframeWindow(timeframe, new Date());
    fetchOpenData('waste', from, to)
      .then((rows) => {
        if (!cancelled) setHistoryRows(rows);
      })
      .catch(() => {
        if (!cancelled) setHistoryRows([]);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [timeframe]);

  // Full waste route plan across all monitored bins
  const routePlan = useMemo(
    () => planWasteRoute(byDevice, lastSeen),
    [byDevice, lastSeen],
  );

  const predictionById = useMemo(
    () => new Map(routePlan.predictions.map((p) => [p.deviceId, p])),
    [routePlan.predictions],
  );

  // Build all bin rows (sorted fullest live first, then stale)
  const allRows = useMemo<BinRow[]>(() => {
    const ids = [...new Set([...Object.keys(lastSeen), ...Object.keys(byDevice)])];
    const labels = sensorLabels(info, ids);
    const out: BinRow[] = [];
    for (const id of ids) {
      const readings = byDevice[id] ?? [];
      const newest = readings[readings.length - 1] ?? lastSeen[id];
      if (!newest) continue;
      const stale = isStale(newest, now);
      const smoothed = readings.length > 0 ? smooth(readings) : [];
      const displayPct = smoothed.length > 0 ? smoothed[smoothed.length - 1].value : newest.value;
      const trend = stale ? null : trendOf(info, readings);
      out.push({
        id,
        label: labels[id] ?? id,
        placeId: placeIdOf(id),
        readings,
        newest,
        displayPct: Math.round(displayPct * 10) / 10,
        stale,
        trend,
        prediction: predictionById.get(id) ?? null,
      });
    }
    const byFill = (a: BinRow, b: BinRow) => b.displayPct - a.displayPct;
    return [
      ...out.filter((r) => !r.stale).sort(byFill),
      ...out.filter((r) => r.stale).sort(byFill),
    ];
  }, [byDevice, lastSeen, info, now, predictionById]);

  // Filter rows by selected district when a specific district is chosen
  const visibleRows = useMemo(
    () => (selectedLocation === 'all' ? allRows : allRows.filter((r) => r.placeId === selectedLocation)),
    [allRows, selectedLocation],
  );

  // Latest reading clock across waste sensors
  const latestClock = useMemo(() => {
    let bestTs = 0;
    let bestIso: string | null = null;
    for (const r of allRows) {
      const t = Date.parse(r.newest.ts);
      if (t > bestTs) {
        bestTs = t;
        bestIso = r.newest.ts;
      }
    }
    if (bestIso) return accraClockShort(bestIso);
    return live.updatedAt ? accraClockShort(live.updatedAt.toISOString()) : null;
  }, [allRows, live.updatedAt]);

  // KPI metrics (scoped to visibleRows)
  const kpis = useMemo(() => {
    const fresh = visibleRows.filter((r) => !r.stale);
    const reporting = fresh.length > 0 ? fresh : visibleRows;
    const collectNow = reporting.filter((r) => r.displayPct >= FULL_PCT);
    const collectSoon = reporting.filter((r) => r.displayPct >= WATCH_PCT && r.displayPct < FULL_PCT);
    const belowWatch = reporting.filter((r) => r.displayPct < WATCH_PCT);
    const closestBelow = belowWatch.length > 0 ? belowWatch[0] : null;
    const avgFill =
      reporting.length > 0
        ? Math.round((reporting.reduce((sum, r) => sum + r.displayPct, 0) / reporting.length) * 10) / 10
        : null;
    return {
      total: visibleRows.length,
      liveCount: fresh.length,
      collectNowCount: collectNow.length,
      collectSoonCount: collectSoon.length,
      topSoon: collectSoon[0] ?? null,
      closestBelow,
      avgFill,
      reportingCount: reporting.length,
      areaSummary: summarizeNeighbourhoods(visibleRows),
    };
  }, [visibleRows]);

  // Historical summary string for non-live timeframes
  const historySummary = useMemo(() => {
    if (timeframe === 'live') return null;
    if (historyLoading) return 'Loading historical averages…';
    if (!historyRows || historyRows.length === 0) {
      return `No archived hourly rows ${timeframeWindow(timeframe).caption} · showing live 5-min averages`;
    }
    const scoped =
      selectedLocation === 'all'
        ? historyRows
        : historyRows.filter((r) => r.neighbourhood.toLowerCase().replace(/\s+/g, '-') === selectedLocation);
    if (scoped.length === 0) {
      return `Showing live 5-min averages`;
    }
    const mean = scoped.reduce((s, r) => s + r.avg, 0) / scoped.length;
    const peak = Math.max(...scoped.map((r) => r.max));
    return `${timeframeWindow(timeframe).caption}: mean ${mean.toFixed(1)}%, peak ${peak.toFixed(1)}% (${scoped.length} hourly buckets)`;
  }, [timeframe, historyLoading, historyRows, selectedLocation]);

  // Preview stops for the Collection route card
  const previewStops = useMemo(() => {
    const dueBins = allRows.filter((r) => r.prediction?.due || r.displayPct >= FULL_PCT);
    if (dueBins.length > 0) return dueBins;
    return allRows.slice(0, 2);
  }, [allRows]);

  const topTwoPhrase = useMemo(() => {
    const top = allRows.slice(0, 2).map((r) => r.label);
    if (top.length === 0) return 'monitored bins';
    if (top.length === 1) return top[0];
    return `${top[0]} and ${top[1]}`;
  }, [allRows]);

  // Copy plain-text crew dispatch brief
  const handleCopyCrewBrief = async () => {
    const stamp = latestClock ? `${latestClock} GMT` : 'live';
    const routeLine =
      routePlan.stops.length > 0
        ? `Route: ${routePlan.stops.map((s) => formatStopName(s, routePlan.depot)).join(' -> ')} (${routePlan.roundTripKm.toFixed(1)} km straight-line)`
        : routePlan.dueCount > 0
          ? `Route: Makola Depot only (${routePlan.dueCount} depot bin${routePlan.dueCount === 1 ? '' : 's'} due)`
          : `Route: No pickup needed tonight. Next likely stops: ${topTwoPhrase}.`;
    const binLines = allRows.map((r) => {
      const st = statusStyle(r.displayPct, r.stale);
      const eta = formatTo90Eta(r.prediction, r.displayPct, r.stale);
      return `- ${r.label} (${r.id}): ${r.displayPct.toFixed(1)}% [${st.label}] | To 90%: ${eta.text}`;
    });
    const text = [
      `AMA SmartCity Accra — Waste Collection Crew Brief (${stamp})`,
      routeLine,
      '',
      'Monitored bins:',
      ...binLines,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard blocked in non-HTTPS contexts — fallback to JSON download
      downloadJson('accra-waste-crew-brief.json', {
        generated_at: new Date().toISOString(),
        route: routePlan,
        bins: allRows.map((r) => ({ id: r.id, label: r.label, fill_pct: r.displayPct })),
      });
    }
  };

  // Export structured JSON report
  const handleExport = () => {
    downloadJson(`accra-waste-bins-${timeframe}.json`, {
      exported_at: new Date().toISOString(),
      timeframe,
      district: selectedLocation,
      kpis,
      route_plan: routePlan,
      bins: visibleRows.map((r) => ({
        device_id: r.id,
        label: r.label,
        neighbourhood: r.placeId ? ACCRA_PLACES[r.placeId].name : null,
        fill_pct_5m_avg: r.displayPct,
        latest_raw_pct: r.newest.value,
        stale: r.stale,
        trend: r.trend,
        prediction: r.prediction,
        last_seen: r.newest.ts,
      })),
      historical_hourly: historyRows ?? undefined,
    });
  };

  // Map layer readings for Air & Drains overlays
  const airMarkers = useMemo(() => {
    return Object.values(live.lastSeenByDomain.air_quality)
      .map((r) => {
        const pid = placeIdOf(r.device_id);
        if (!pid) return null;
        const pos = placeSvgPos(pid);
        const stale = isStale(r, now);
        const lvl = levelOf(DOMAINS.air_quality, r.value);
        return {
          id: r.device_id,
          placeId: pid,
          x: pos.x + 14,
          y: pos.y - 10,
          value: r.value,
          color: markerColorForLevel(lvl, stale),
          title: `${ACCRA_PLACES[pid].name} Air PM2.5: ${r.value} µg/m³${stale ? ' (Offline)' : ''}`,
        };
      })
      .filter((m): m is NonNullable<typeof m> => m !== null);
  }, [live.lastSeenByDomain.air_quality, now]);

  const drainMarkers = useMemo(() => {
    return Object.values(live.lastSeenByDomain.flood)
      .map((r) => {
        const pid = placeIdOf(r.device_id);
        if (!pid) return null;
        const pos = placeSvgPos(pid);
        const stale = isStale(r, now);
        const lvl = levelOf(DOMAINS.flood, r.value);
        return {
          id: r.device_id,
          placeId: pid,
          x: pos.x - 14,
          y: pos.y - 8,
          value: r.value,
          color: markerColorForLevel(lvl, stale),
          title: `${ACCRA_PLACES[pid].name} Drain: ${r.value} cm${stale ? ' (Offline)' : ''}`,
        };
      })
      .filter((m): m is NonNullable<typeof m> => m !== null);
  }, [live.lastSeenByDomain.flood, now]);

  // Bin markers with deterministic micro-offset when multiple bins share Makola
  const binMarkers = useMemo(() => {
    const seenAtPlace = new Map<AccraPlaceId, number>();
    return allRows
      .map((r) => {
        if (!r.placeId) return null;
        const idx = seenAtPlace.get(r.placeId) ?? 0;
        seenAtPlace.set(r.placeId, idx + 1);
        const base = placeSvgPos(r.placeId);
        // Spread multi-bin neighbourhoods (Makola bin 1 & bin 2) cleanly around centre
        const dx = idx === 0 ? (r.placeId === 'makola' ? -11 : 0) : 13;
        const dy = idx === 0 ? (r.placeId === 'makola' ? -6 : 0) : 8;
        const st = statusStyle(r.displayPct, r.stale);
        return {
          row: r,
          placeId: r.placeId,
          x: base.x + dx,
          y: base.y + dy,
          fill: st.markerFill,
          title: `${r.label}: ${r.displayPct.toFixed(1)}% (${st.label})`,
        };
      })
      .filter((m): m is NonNullable<typeof m> => m !== null);
  }, [allRows]);

  // Dashed route polyline coordinates on the inline SVG map when due stops exist
  const svgRoutePoints = useMemo(() => {
    if (routePlan.stops.length < 2) return '';
    return routePlan.stops
      .map((pid) => {
        const p = placeSvgPos(pid);
        return `${p.x},${p.y}`;
      })
      .join(' ');
  }, [routePlan.stops]);

  const nearestWastePlace =
    selectedLocation !== 'all' && visibleRows.length === 0
      ? nearestWithDomain(selectedLocation, 'waste')
      : null;

  return (
    <div className="ed-page" aria-label="Waste bins monitoring">
      {/* Page header */}
      <header className="ed-page-head">
        <div>
          <p className="ed-crumb">Monitor / Waste bins</p>
          <h1 className="ed-title">Waste bins</h1>
          <p className="ed-sub">
            {allRows.length} fill {allRows.length === 1 ? 'sensor' : 'sensors'}
            {latestClock ? ` · live ${latestClock}` : ' · waiting for telemetry'}
          </p>
        </div>

        <div className="ed-head-controls">
          {/* Live | 24 h | 7 d | 30 d segmented switcher */}
          <div className="ed-seg" role="tablist" aria-label="Timeframe">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                role="tab"
                aria-selected={timeframe === tf.id}
                className={`ed-seg-btn${timeframe === tf.id ? ' active' : ''}`}
                onClick={() => setTimeframe(tf.id)}
              >
                {tf.label}
              </button>
            ))}
          </div>

          {/* All districts dropdown synced with selectedLocation */}
          <label className="ed-select-wrap" aria-label="Filter by district">
            <span className="ed-select-ico">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
                <line x1="8" y1="2" x2="8" y2="18" />
                <line x1="16" y1="6" x2="16" y2="22" />
              </svg>
            </span>
            <select
              className="ed-select"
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
            <svg
              className="ed-select-caret"
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </label>

          {/* Solid dark Export report button */}
          <button type="button" className="ed-btn-dark" onClick={handleExport}>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>Export report</span>
          </button>
        </div>
      </header>

      {/* Row 1 — 4 KPI cards */}
      <section className="ed-kpi-grid" aria-label="Waste bin summary metrics">
        {/* KPI 1: Bins monitored */}
        <article className="ed-card ed-kpi-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span className="ed-kpi-label">Bins monitored</span>
            <span
              className={`ed-pill ${kpis.liveCount > 0 ? 'ed-pill-ok' : 'ed-pill-muted'}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '2px 8px',
                borderRadius: '999px',
                fontSize: '0.72rem',
                fontWeight: 600,
                background: kpis.liveCount > 0 ? 'rgba(22, 163, 74, 0.12)' : 'rgba(148, 163, 184, 0.16)',
                color: kpis.liveCount > 0 ? '#15803d' : '#64748b',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: kpis.liveCount > 0 ? '#16a34a' : '#94a3b8',
                }}
              />
              {kpis.liveCount > 0 ? 'Live' : 'Stale'}
            </span>
          </div>
          <div className="ed-kpi-figure">
            <strong className="ed-kpi-num" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {kpis.total}
            </strong>
          </div>
          <p className="ed-kpi-foot">{kpis.areaSummary}</p>
        </article>

        {/* KPI 2: Collect now (>= 90%) */}
        <article className="ed-card ed-kpi-card">
          <span className="ed-kpi-label">Collect now (&ge; {FULL_PCT}%)</span>
          <div className="ed-kpi-figure">
            <strong className="ed-kpi-num" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {kpis.collectNowCount}
            </strong>
          </div>
          <p
            className="ed-kpi-foot"
            style={{ color: kpis.collectNowCount === 0 ? '#15803d' : '#dc2626', fontWeight: 500 }}
          >
            {kpis.collectNowCount === 0 ? 'Nothing overflowing' : 'Urgent pickup'}
          </p>
        </article>

        {/* KPI 3: Collect soon (>= 70%) */}
        <article className="ed-card ed-kpi-card">
          <span className="ed-kpi-label">Collect soon (&ge; {WATCH_PCT}%)</span>
          <div className="ed-kpi-figure">
            <strong className="ed-kpi-num" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {kpis.collectSoonCount}
            </strong>
          </div>
          <p
            className="ed-kpi-foot"
            style={{
              color: kpis.collectSoonCount === 0 ? '#15803d' : '#b45309',
              fontWeight: 500,
            }}
          >
            {kpis.topSoon
              ? `${kpis.topSoon.label} at ${kpis.topSoon.displayPct.toFixed(1)}%`
              : kpis.closestBelow
                ? `${kpis.closestBelow.label} closest at ${kpis.closestBelow.displayPct.toFixed(1)}%`
                : 'No bins reporting'}
          </p>
        </article>

        {/* KPI 4: Average fill */}
        <article className="ed-card ed-kpi-card">
          <span className="ed-kpi-label">Average fill</span>
          <div className="ed-kpi-figure">
            <strong className="ed-kpi-num" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {kpis.avgFill !== null ? kpis.avgFill.toFixed(1) : '—'}
            </strong>
            {kpis.avgFill !== null && <span className="ed-kpi-unit">%</span>}
          </div>
          <p className="ed-kpi-foot">
            Across {kpis.reportingCount} {kpis.reportingCount === 1 ? 'bin' : 'bins'}
          </p>
        </article>
      </section>

      {/* Row 2 — 58% / 42% split: Bin fill levels + Collection route */}
      <section className="ed-split-58" aria-label="Bin fill levels and collection route">
        {/* Left card: Bin fill levels */}
        <article className="ed-card">
          <div className="ed-card-head">
            <div>
              <h2 className="ed-card-title">Bin fill levels</h2>
              <p className="ed-card-sub">
                Ticks at {WATCH_PCT}% (collect soon) and {FULL_PCT}% (collect now) · 5-min averages
                {historySummary ? ` · ${historySummary}` : ''}
              </p>
            </div>
          </div>

          {visibleRows.length === 0 ? (
            <div style={{ padding: '20px 4px', display: 'grid', gap: '10px', justifyItems: 'start' }}>
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
                {selectedLocation === 'all'
                  ? 'Waiting for waste bin sensor telemetry…'
                  : `No waste bin sensors are deployed in ${ACCRA_PLACES[selectedLocation].name}.`}
              </p>
              {nearestWastePlace && (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="ed-btn-outline"
                    onClick={() => onSelectLocation(nearestWastePlace)}
                  >
                    View nearest ({ACCRA_PLACES[nearestWastePlace].name})
                  </button>
                  <button
                    type="button"
                    className="ed-btn-outline"
                    onClick={() => onSelectLocation('all')}
                  >
                    Show all districts
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="ed-table" aria-label="Bin fill levels">
                <thead>
                  <tr>
                    <th>Bin</th>
                    <th style={{ minWidth: '210px' }}>Fill</th>
                    <th>Status</th>
                    <th>Trend</th>
                    <th>To {FULL_PCT}%</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => {
                    const st = statusStyle(row.displayPct, row.stale);
                    const tr = row.trend ? TREND_COPY[row.trend] : TREND_COPY.steady;
                    const eta = formatTo90Eta(row.prediction, row.displayPct, row.stale);
                    const barWidth = Math.max(2, Math.min(100, row.displayPct));
                    return (
                      <tr
                        key={row.id}
                        onClick={() => row.placeId && onFocusLocation(row.placeId)}
                        style={{ cursor: row.placeId ? 'pointer' : 'default' }}
                        title={`${row.label} (${row.id}) · click to focus on 3D map`}
                      >
                        <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {row.label}
                          {row.stale && (
                            <div style={{ fontSize: '0.72rem', fontWeight: 400, color: 'var(--ink-muted)' }}>
                              {ago(row.newest.ts, now)} ago
                            </div>
                          )}
                        </td>

                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <div
                              style={{
                                position: 'relative',
                                flex: 1,
                                minWidth: '120px',
                                height: '7px',
                                borderRadius: '999px',
                                background: 'color-mix(in srgb, var(--ink) 10%, transparent)',
                              }}
                              aria-label={`${row.displayPct.toFixed(1)}% full`}
                            >
                              <div
                                style={{
                                  width: `${barWidth}%`,
                                  height: '100%',
                                  borderRadius: '999px',
                                  background: st.barColor,
                                  transition: 'width 260ms ease',
                                }}
                              />
                              {/* 70% Collect soon amber tick */}
                              <span
                                aria-hidden="true"
                                title="70% collect soon"
                                style={{
                                  position: 'absolute',
                                  left: `${WATCH_PCT}%`,
                                  top: '-4px',
                                  bottom: '-4px',
                                  width: '2px',
                                  borderRadius: '1px',
                                  background: '#d97706',
                                }}
                              />
                              {/* 90% Collect now red tick */}
                              <span
                                aria-hidden="true"
                                title="90% collect now"
                                style={{
                                  position: 'absolute',
                                  left: `${FULL_PCT}%`,
                                  top: '-4px',
                                  bottom: '-4px',
                                  width: '2px',
                                  borderRadius: '1px',
                                  background: '#dc2626',
                                }}
                              />
                            </div>
                            <span
                              style={{
                                minWidth: '46px',
                                textAlign: 'right',
                                fontWeight: 700,
                                fontVariantNumeric: 'tabular-nums',
                                fontSize: '0.84rem',
                              }}
                            >
                              {row.displayPct.toFixed(1)}%
                            </span>
                          </div>
                        </td>

                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span
                            className="ed-pill"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '3px 9px',
                              borderRadius: '999px',
                              fontSize: '0.73rem',
                              fontWeight: 600,
                              background: st.pillBg,
                              color: st.pillColor,
                            }}
                          >
                            <span
                              aria-hidden="true"
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                background: st.dotColor,
                              }}
                            />
                            {st.label}
                          </span>
                        </td>

                        <td style={{ whiteSpace: 'nowrap', color: tr.color, fontSize: '0.82rem' }}>
                          {row.stale ? '—' : `${tr.arrow} ${tr.label}`}
                        </td>

                        <td
                          style={{
                            whiteSpace: 'nowrap',
                            fontVariantNumeric: 'tabular-nums',
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                            fontSize: '0.79rem',
                            fontWeight: eta.urgent ? 700 : 400,
                            color: eta.urgent ? '#dc2626' : 'var(--ink-muted)',
                          }}
                        >
                          {eta.text}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </article>

        {/* Right card: Collection route */}
        <article className="ed-card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="ed-card-head" style={{ alignItems: 'flex-start' }}>
            <div>
              <h2 className="ed-card-title">Collection route</h2>
              <p className="ed-card-sub">
                Builds itself when a bin passes {FULL_PCT}% or is due within {SHIFT_H} h
              </p>
            </div>
            <span
              className="ed-pill"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '3px 9px',
                borderRadius: '999px',
                fontSize: '0.73rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                background:
                  routePlan.dueCount === 0
                    ? 'rgba(22, 163, 74, 0.12)'
                    : kpis.collectNowCount > 0
                      ? 'rgba(220, 38, 38, 0.12)'
                      : 'rgba(217, 119, 6, 0.14)',
                color:
                  routePlan.dueCount === 0
                    ? '#15803d'
                    : kpis.collectNowCount > 0
                      ? '#b91c1c'
                      : '#b45309',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background:
                    routePlan.dueCount === 0
                      ? '#16a34a'
                      : kpis.collectNowCount > 0
                        ? '#dc2626'
                        : '#d97706',
                }}
              />
              {routePlan.dueCount === 0 ? 'Nothing due' : `${routePlan.dueCount} due`}
            </span>
          </div>

          {/* Soft rounded inner summary box with truck icon */}
          <div
            style={{
              background: 'color-mix(in srgb, var(--ink) 4%, transparent)',
              borderRadius: '12px',
              padding: '18px 16px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              style={{ opacity: 0.78, marginBottom: '2px' }}
            >
              <rect x="1" y="3" width="15" height="13" rx="1.5" />
              <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
              <circle cx="5.5" cy="18.5" r="2.5" />
              <circle cx="18.5" cy="18.5" r="2.5" />
            </svg>

            {routePlan.dueCount === 0 ? (
              <>
                <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>No pickup needed tonight</div>
                <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ink-muted)', maxWidth: '300px', lineHeight: 1.45 }}>
                  If trends hold, {topTwoPhrase} will join tomorrow&apos;s first run.
                </p>
              </>
            ) : routePlan.stops.length > 0 ? (
              <>
                <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                  Pickup route ready ({routePlan.roundTripKm.toFixed(1)} km straight-line)
                </div>
                <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ink-muted)', lineHeight: 1.45 }}>
                  {routePlan.stops.map((s) => formatStopName(s, routePlan.depot)).join(' → ')}
                </p>
              </>
            ) : (
              <>
                <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Makola depot pickup ready</div>
                <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ink-muted)', lineHeight: 1.45 }}>
                  {routePlan.dueCount} {routePlan.dueCount === 1 ? 'bin' : 'bins'} at Makola Depot due within {SHIFT_H} h — no off-depot trip needed.
                </p>
              </>
            )}
          </div>

          {/* PREVIEW · NEXT LIKELY STOPS */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div
              style={{
                fontSize: '0.68rem',
                fontWeight: 700,
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
                color: 'var(--ink-muted)',
              }}
            >
              {routePlan.dueCount > 0 ? 'NEXT SCHEDULED STOPS' : 'PREVIEW · NEXT LIKELY STOPS'}
            </div>

            {previewStops.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                Waiting for live bin readings…
              </p>
            ) : (
              <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {previewStops.map((stop, idx) => (
                  <li key={stop.id}>
                    <button
                      type="button"
                      onClick={() => stop.placeId && onFocusLocation(stop.placeId)}
                      style={{
                        width: '100%',
                        border: 0,
                        background: 'transparent',
                        padding: '3px 4px',
                        borderRadius: '8px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        cursor: stop.placeId ? 'pointer' : 'default',
                        textAlign: 'left',
                        color: 'inherit',
                        font: 'inherit',
                      }}
                    >
                      <span
                        style={{
                          width: '24px',
                          height: '24px',
                          borderRadius: '50%',
                          background: 'var(--ink)',
                          color: 'var(--bg)',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          display: 'grid',
                          placeItems: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {idx + 1}
                      </span>
                      <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
                        <strong style={{ fontSize: '0.84rem', fontWeight: 600 }}>{stop.label}</strong>
                        <small style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', fontVariantNumeric: 'tabular-nums' }}>
                          {stop.displayPct.toFixed(1)}% now
                          {stop.prediction?.due ? ' · due within 12 h' : ''}
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: 'auto', paddingTop: '4px', flexWrap: 'wrap' }}>
            <button type="button" className="ed-btn-outline" onClick={onShowRouteOnMap}>
              Plan route on 3D map
            </button>
            <button type="button" className="ed-btn-dark" onClick={() => void handleCopyCrewBrief()}>
              {copied ? 'Copied!' : 'Copy crew brief'}
            </button>
          </div>
        </article>
      </section>

      {/* Row 3 — Full-width Bin map card */}
      <section className="ed-card" aria-label="Accra bin fill map">
        <div className="ed-card-head">
          <div>
            <h2 className="ed-card-title">Bin map</h2>
            <p className="ed-card-sub">Colour = fill status</p>
          </div>

          <div className="ed-filter-pills" style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`ed-chip-toggle${showAirLayer ? ' active' : ''}`}
              aria-pressed={showAirLayer}
              onClick={() => setShowAirLayer((v) => !v)}
              style={{
                padding: '5px 11px',
                borderRadius: '8px',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
                border: showAirLayer ? '1px solid var(--ink)' : '1px solid color-mix(in srgb, var(--border) 45%, transparent)',
                background: showAirLayer ? 'var(--ink)' : 'transparent',
                color: showAirLayer ? 'var(--bg)' : 'var(--ink)',
              }}
            >
              {showAirLayer ? '✓' : '+'} Air PM2.5
            </button>

            <button
              type="button"
              className={`ed-chip-toggle${showDrainsLayer ? ' active' : ''}`}
              aria-pressed={showDrainsLayer}
              onClick={() => setShowDrainsLayer((v) => !v)}
              style={{
                padding: '5px 11px',
                borderRadius: '8px',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
                border: showDrainsLayer ? '1px solid var(--ink)' : '1px solid color-mix(in srgb, var(--border) 45%, transparent)',
                background: showDrainsLayer ? 'var(--ink)' : 'transparent',
                color: showDrainsLayer ? 'var(--bg)' : 'var(--ink)',
              }}
            >
              {showDrainsLayer ? '✓' : '+'} Drains
            </button>

            <button
              type="button"
              className={`ed-chip-toggle${showBinsLayer ? ' active' : ''}`}
              aria-pressed={showBinsLayer}
              onClick={() => setShowBinsLayer((v) => !v)}
              style={{
                padding: '5px 11px',
                borderRadius: '8px',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
                border: showBinsLayer ? '1px solid var(--ink)' : '1px solid color-mix(in srgb, var(--border) 45%, transparent)',
                background: showBinsLayer ? 'var(--ink)' : 'transparent',
                color: showBinsLayer ? 'var(--bg)' : 'var(--ink)',
              }}
            >
              {showBinsLayer ? '✓' : '+'} Bins
            </button>

            <button
              type="button"
              className="ed-chip-toggle"
              onClick={onShowRouteOnMap}
              style={{
                padding: '5px 11px',
                borderRadius: '8px',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
                border: '1px solid color-mix(in srgb, var(--border) 45%, transparent)',
                background: 'transparent',
                color: 'var(--ink)',
              }}
            >
              + Open 3D map
            </button>
          </div>
        </div>

        {/* Crisp inline SVG Accra map */}
        <div
          style={{
            width: '100%',
            borderRadius: '12px',
            overflow: 'hidden',
            border: '1px solid color-mix(in srgb, var(--border) 28%, transparent)',
            background: '#f2f4f0',
          }}
        >
          <svg
            viewBox="0 0 840 240"
            role="img"
            aria-label="Accra waste bin status map"
            style={{ display: 'block', width: '100%', height: 'auto', minHeight: '220px' }}
          >
            {/* Base light sage-stone terrain */}
            <rect x="0" y="0" width="840" height="240" fill="#f2f4f0" />

            {/* Gulf of Guinea coastal strip along bottom */}
            <path
              d="M 150 240 Q 340 225, 560 208 T 840 182 L 840 240 Z"
              fill="#cfe2ee"
            />
            <path
              d="M 150 240 Q 340 225, 560 208 T 840 182"
              fill="none"
              stroke="#b4d2e4"
              strokeWidth="1.5"
            />

            {/* Soft translucent district circles */}
            {PLACE_IDS.map((pid) => {
              const pos = placeSvgPos(pid);
              const isSelected = selectedLocation === pid;
              const rx = pid === 'east-legon' ? 68 : pid === 'nima' || pid === 'asylum-down' ? 58 : 54;
              const ry = pid === 'east-legon' ? 36 : 32;
              return (
                <ellipse
                  key={`zone-${pid}`}
                  cx={pos.x}
                  cy={pos.y}
                  rx={rx}
                  ry={ry}
                  fill={isSelected ? 'rgba(22, 128, 60, 0.14)' : 'rgba(180, 192, 176, 0.28)'}
                  stroke={isSelected ? 'rgba(22, 128, 60, 0.65)' : 'rgba(148, 162, 144, 0.35)'}
                  strokeWidth={isSelected ? 1.5 : 1}
                  strokeDasharray={isSelected ? 'none' : '3 3'}
                  style={{ cursor: 'pointer' }}
                  onClick={() => onFocusLocation(pid)}
                />
              );
            })}

            {/* Clean white arterial road network */}
            <g fill="none" stroke="#ffffff" strokeLinecap="round" strokeLinejoin="round">
              {/* Southwest-to-Northeast coastal/East Legon arterial */}
              <path d="M 48 219 L 202 206 L 250 191 L 331 149 L 510 118 L 659 87 L 802 44" strokeWidth="6" />
              {/* Ring Road / Liberation / Madina corridor */}
              <path d="M 254 168 L 348 134 L 468 78 L 553 33 L 598 4" strokeWidth="4.5" />
              {/* West connector to Asylum Down */}
              <path d="M 110 156 L 254 168 L 331 149" strokeWidth="3.5" opacity="0.85" />
            </g>

            {/* Light blue Odaw channel curve */}
            <path
              d="M 392 0 C 378 58, 355 110, 316 146 C 282 178, 245 198, 212 240"
              fill="none"
              stroke="#89b8d4"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <text
              x="388"
              y="36"
              fill="#5a88a6"
              fontSize="11.5"
              fontStyle="italic"
              fontWeight="500"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              Odaw channel
            </text>

            {/* Dashed collection route polyline when bins are due */}
            {svgRoutePoints && (
              <polyline
                points={svgRoutePoints}
                fill="none"
                stroke="#d97706"
                strokeWidth="2.4"
                strokeDasharray="6 4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* District labels */}
            {PLACE_IDS.map((pid) => {
              const pos = placeSvgPos(pid);
              // Tuned label offsets to keep labels crisp and collision-free
              const labelOffset: Record<AccraPlaceId, { dx: number; dy: number; anchor: 'start' | 'middle' | 'end' }> = {
                jamestown: { dx: -20, dy: 18, anchor: 'end' },
                makola: { dx: 18, dy: 24, anchor: 'start' },
                'asylum-down': { dx: -16, dy: 5, anchor: 'end' },
                nima: { dx: 0, dy: 25, anchor: 'middle' },
                'east-legon': { dx: 0, dy: 24, anchor: 'middle' },
                madina: { dx: 0, dy: 21, anchor: 'middle' },
              };
              const off = labelOffset[pid];
              return (
                <text
                  key={`lbl-${pid}`}
                  x={pos.x + off.dx}
                  y={pos.y + off.dy}
                  textAnchor={off.anchor}
                  fill="#374151"
                  fontSize="11.5"
                  fontWeight="600"
                  fontFamily="system-ui, -apple-system, sans-serif"
                  style={{ cursor: 'pointer', userSelect: 'none' }}
                  onClick={() => onFocusLocation(pid)}
                >
                  {ACCRA_PLACES[pid].name}
                </text>
              );
            })}

            {/* Optional Air PM2.5 layer (circles) */}
            {showAirLayer &&
              airMarkers.map((m) => (
                <g
                  key={`air-${m.id}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => onFocusLocation(m.placeId)}
                >
                  <title>{m.title}</title>
                  <circle
                    cx={m.x}
                    cy={m.y}
                    r="6.5"
                    fill={m.color}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                </g>
              ))}

            {/* Optional Drains layer (diamonds) */}
            {showDrainsLayer &&
              drainMarkers.map((m) => (
                <g
                  key={`drain-${m.id}`}
                  transform={`translate(${m.x}, ${m.y}) rotate(45)`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => onFocusLocation(m.placeId)}
                >
                  <title>{m.title}</title>
                  <rect
                    x="-5.5"
                    y="-5.5"
                    width="11"
                    height="11"
                    rx="1.5"
                    fill={m.color}
                    stroke="#ffffff"
                    strokeWidth="1.8"
                  />
                </g>
              ))}

            {/* Active Bins layer (squares) */}
            {showBinsLayer &&
              binMarkers.map((m) => (
                <g
                  key={`bin-${m.row.id}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => onFocusLocation(m.placeId)}
                >
                  <title>{m.title}</title>
                  <rect
                    x={m.x - 7}
                    y={m.y - 7}
                    width="14"
                    height="14"
                    rx="2.5"
                    fill={m.fill}
                    stroke="#ffffff"
                    strokeWidth="2.2"
                  />
                </g>
              ))}
          </svg>
        </div>
      </section>
    </div>
  );
}
