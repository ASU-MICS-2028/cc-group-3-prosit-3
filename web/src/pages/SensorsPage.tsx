// Sensors & Devices fleet health page: 4 summary KPIs, truthful telemetry notice banner,
// domain & attention filters, and full device inventory sourced live from SmartCity Accra API & MQTT.
import { useMemo, useState } from 'react';
import {
  ACCRA_PLACES,
  PLACE_IDS,
  placeIdOf,
  type AccraPlaceId,
  type SelectedLocation,
} from '../accraPlaces';
import type { Domain, Reading } from '../api';
import { DOMAINS, levelOf, placeOf, sensorLabels } from '../domains';
import { ago, isStale } from '../readings';
import type { AllDomainsLive } from '../shell/nav';
import { TIMEFRAMES, accraClockShort, downloadJson, type Timeframe } from './pageHelpers';

export interface SensorsPageProps {
  live: AllDomainsLive;
  now: number;
  selectedLocation: SelectedLocation;
  onSelectLocation: (loc: SelectedLocation) => void;
  onFocusLocation: (loc: AccraPlaceId) => void;
  onOpenDomain: (d: Domain) => void;
}

type SensorFilter = 'all' | 'air_quality' | 'flood' | 'waste' | 'attention';

const DOMAIN_ORDER: Record<Domain, number> = {
  air_quality: 0,
  flood: 1,
  waste: 2,
};

const DOMAIN_TYPE_LABEL: Record<Domain, string> = {
  air_quality: 'Air · PM2.5',
  flood: 'Drain level',
  waste: 'Bin fill',
};

const DOMAIN_STATION_NOUN: Record<Domain, string> = {
  air_quality: 'air station',
  flood: 'drain sensor',
  waste: 'bin sensor',
};

const LOW_BATTERY_PCT = 25;

interface DeviceRow {
  reading: Reading;
  placeId: AccraPlaceId | null;
  areaLabel: string;
  stale: boolean;
  needsAttention: boolean;
  isSimulated: boolean;
  isOpenAq: boolean;
  sourceLabel: string;
}

function formatLastReading(reading: Reading, stale: boolean, now: number): string {
  const ageMs = Math.max(0, now - Date.parse(reading.ts));
  if (stale && ageMs >= 60 * 60 * 1000) {
    return `${ago(reading.ts, now)} ago`;
  }
  return accraClockShort(reading.ts);
}

export function SensorsPage({
  live,
  now,
  selectedLocation,
  onSelectLocation,
  onFocusLocation,
  onOpenDomain,
}: SensorsPageProps) {
  const [timeframe, setTimeframe] = useState<Timeframe>('live');
  const [filter, setFilter] = useState<SensorFilter>('all');

  // Deduplicate latest reading per device across live.allLatest and lastSeenByDomain
  const allDevices = useMemo<DeviceRow[]>(() => {
    const byId = new Map<string, Reading>();
    for (const r of live.allLatest) {
      const prev = byId.get(r.device_id);
      if (!prev || Date.parse(r.ts) > Date.parse(prev.ts)) {
        byId.set(r.device_id, r);
      }
    }
    for (const domain of ['air_quality', 'flood', 'waste'] as Domain[]) {
      for (const r of Object.values(live.lastSeenByDomain[domain])) {
        const prev = byId.get(r.device_id);
        if (!prev || Date.parse(r.ts) > Date.parse(prev.ts)) {
          byId.set(r.device_id, r);
        }
      }
    }

    const list = [...byId.values()];
    // Compute human-friendly area labels per domain (e.g. "Makola · bin 1", "Makola · bin 2")
    const labelsByDomain: Record<Domain, Record<string, string>> = {
      air_quality: sensorLabels(
        DOMAINS.air_quality,
        list.filter((r) => r.domain === 'air_quality').map((r) => r.device_id),
      ),
      flood: sensorLabels(
        DOMAINS.flood,
        list.filter((r) => r.domain === 'flood').map((r) => r.device_id),
      ),
      waste: sensorLabels(
        DOMAINS.waste,
        list.filter((r) => r.domain === 'waste').map((r) => r.device_id),
      ),
    };

    return list
      .map<DeviceRow>((reading) => {
        const placeId = placeIdOf(reading.device_id);
        const areaLabel =
          labelsByDomain[reading.domain][reading.device_id] ??
          (placeId ? ACCRA_PLACES[placeId].name : placeOf(reading.device_id));
        const stale = isStale(reading, now);
        const lowBattery =
          typeof reading.battery_pct === 'number' && reading.battery_pct < LOW_BATTERY_PCT;
        const level = levelOf(DOMAINS[reading.domain], reading.value);
        const needsAttention = stale || lowBattery || level !== 'normal';

        const src = (reading.source ?? '').toLowerCase();
        const isSimulated = src === 'simulator';
        const isOpenAq = src === 'openaq';
        const sourceLabel = isSimulated
          ? 'Simulated'
          : isOpenAq
            ? 'Real station'
            : reading.source
              ? reading.source
              : 'Real';

        return {
          reading,
          placeId,
          areaLabel,
          stale,
          needsAttention,
          isSimulated,
          isOpenAq,
          sourceLabel,
        };
      })
      .sort((a, b) => {
        const dDiff = DOMAIN_ORDER[a.reading.domain] - DOMAIN_ORDER[b.reading.domain];
        if (dDiff !== 0) return dDiff;
        return a.reading.device_id.localeCompare(b.reading.device_id);
      });
  }, [live.allLatest, live.lastSeenByDomain, now]);

  // Scope by selected district dropdown
  const districtDevices = useMemo(
    () =>
      selectedLocation === 'all'
        ? allDevices
        : allDevices.filter((d) => d.placeId === selectedLocation),
    [allDevices, selectedLocation],
  );

  // KPI metrics (100% live & truthful to real payloads)
  const kpis = useMemo(() => {
    const total = districtDevices.length;
    const airCount = districtDevices.filter((d) => d.reading.domain === 'air_quality').length;
    const drainCount = districtDevices.filter((d) => d.reading.domain === 'flood').length;
    const binCount = districtDevices.filter((d) => d.reading.domain === 'waste').length;

    const reporting = districtDevices.filter((d) => !d.stale).length;
    const offlineRows = districtDevices.filter((d) => d.stale);
    const livePct = total > 0 ? Math.round((reporting / total) * 100) : 0;

    const simulatedCount = districtDevices.filter((d) => d.isSimulated).length;
    const openaqCount = districtDevices.filter((d) => d.isOpenAq).length;
    const otherRealCount = total - simulatedCount - openaqCount;
    const attentionCount = districtDevices.filter((d) => d.needsAttention).length;

    let offlineSummary = 'All devices live';
    if (offlineRows.length === 1) {
      const off = offlineRows[0];
      const place = off.placeId ? ACCRA_PLACES[off.placeId].name : off.areaLabel;
      offlineSummary = `${place} ${DOMAIN_STATION_NOUN[off.reading.domain]} · ${ago(off.reading.ts, now)}`;
    } else if (offlineRows.length > 1) {
      const first = offlineRows[0];
      const place = first.placeId ? ACCRA_PLACES[first.placeId].name : first.areaLabel;
      offlineSummary = `${place} +${offlineRows.length - 1} more offline`;
    }

    const sourceSummary =
      openaqCount > 0 && otherRealCount === 0
        ? `${simulatedCount} simulated · ${openaqCount} real OpenAQ`
        : `${simulatedCount} simulated · ${openaqCount + otherRealCount} real`;

    return {
      total,
      airCount,
      drainCount,
      binCount,
      reporting,
      offlineCount: offlineRows.length,
      offlineSummary,
      livePct,
      simulatedCount,
      sourceSummary,
      attentionCount,
    };
  }, [districtDevices, now]);

  // Apply table filter pill
  const visibleDevices = useMemo(() => {
    switch (filter) {
      case 'all':
        return districtDevices;
      case 'attention':
        return districtDevices.filter((d) => d.needsAttention);
      default:
        return districtDevices.filter((d) => d.reading.domain === filter);
    }
  }, [districtDevices, filter]);

  const handleExport = () => {
    downloadJson(`accra-sensors-fleet-${timeframe}.json`, {
      exported_at: new Date().toISOString(),
      timeframe,
      district: selectedLocation,
      summary: kpis,
      devices: visibleDevices.map((d) => ({
        device_id: d.reading.device_id,
        domain: d.reading.domain,
        type: DOMAIN_TYPE_LABEL[d.reading.domain],
        area: d.areaLabel,
        source: d.reading.source ?? null,
        battery_pct: d.reading.battery_pct ?? null,
        status: d.stale ? 'offline' : 'live',
        latest_value: d.reading.value,
        unit: d.reading.unit,
        last_reading_ts: d.reading.ts,
      })),
    });
  };

  return (
    <div className="ed-page" aria-label="Sensors and devices fleet health">
      {/* Page header */}
      <header className="ed-page-head">
        <div>
          <p className="ed-crumb">Operations / Sensors &amp; devices</p>
          <h1 className="ed-title">Sensors &amp; devices</h1>
          <p className="ed-sub">Network health for air, drain and bin sensors</p>
        </div>

        <div className="ed-head-controls">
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
      <section className="ed-kpi-grid" aria-label="Fleet health summary">
        <article className="ed-card ed-kpi-card">
          <span className="ed-kpi-label">Devices</span>
          <div className="ed-kpi-figure">
            <strong className="ed-kpi-num" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {kpis.total}
            </strong>
          </div>
          <p className="ed-kpi-foot">
            {kpis.airCount} air · {kpis.drainCount} drain · {kpis.binCount} bin
          </p>
        </article>

        <article className="ed-card ed-kpi-card">
          <span className="ed-kpi-label">Reporting</span>
          <div className="ed-kpi-figure">
            <strong className="ed-kpi-num" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {kpis.reporting}
            </strong>
          </div>
          <p className="ed-kpi-foot" style={{ color: '#0f766e', fontWeight: 500 }}>
            {kpis.livePct}% of devices live
          </p>
        </article>

        <article className="ed-card ed-kpi-card">
          <span className="ed-kpi-label">Offline</span>
          <div className="ed-kpi-figure">
            <strong className="ed-kpi-num" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {kpis.offlineCount}
            </strong>
          </div>
          <p
            className="ed-kpi-foot"
            style={{
              color: kpis.offlineCount > 0 ? '#dc2626' : '#15803d',
              fontWeight: 500,
            }}
          >
            {kpis.offlineSummary}
          </p>
        </article>

        <article className="ed-card ed-kpi-card">
          <span className="ed-kpi-label">Simulated</span>
          <div className="ed-kpi-figure">
            <strong className="ed-kpi-num" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {kpis.simulatedCount}
            </strong>
          </div>
          <p className="ed-kpi-foot" style={{ color: '#c2410c', fontWeight: 500 }}>
            {kpis.sourceSummary}
          </p>
        </article>
      </section>

      {/* Row 2 — Honest amber info notice banner */}
      <div
        className="ed-notice-warn"
        role="note"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '12px 16px',
          borderRadius: '12px',
          fontSize: '0.82rem',
          lineHeight: 1.45,
        }}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#d97706"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={{ flexShrink: 0 }}
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
        <span>
          <strong>Signal strength (RSSI) isn&apos;t reported yet.</strong> Simulated devices report{' '}
          <code>battery_pct</code>; the real OpenAQ Madina station omits battery.
        </span>
      </div>

      {/* Row 3 — All devices table card */}
      <section className="ed-card" aria-label="All sensors and devices">
        <div className="ed-card-head">
          <div>
            <h2 className="ed-card-title">All devices</h2>
            <p className="ed-card-sub">Source and last contact for every sensor</p>
          </div>

          <div
            className="ed-filter-pills"
            role="tablist"
            aria-label="Filter devices"
            style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}
          >
            {(
              [
                ['all', `All ${kpis.total}`],
                ['air_quality', 'Air'],
                ['flood', 'Drain'],
                ['waste', 'Bin'],
                [
                  'attention',
                  kpis.attentionCount > 0 ? `Needs attention (${kpis.attentionCount})` : 'Needs attention',
                ],
              ] as [SensorFilter, string][]
            ).map(([id, label]) => {
              const active = filter === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`ed-filter-pill${active ? ' active' : ''}`}
                  onClick={() => setFilter(id)}
                  style={{
                    padding: '4px 11px',
                    borderRadius: '999px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: 0,
                    background: active
                      ? 'var(--ink)'
                      : 'color-mix(in srgb, var(--ink) 6%, transparent)',
                    color: active ? 'var(--bg)' : 'var(--ink-muted)',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {visibleDevices.length === 0 ? (
          <div style={{ padding: '20px 4px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
              {districtDevices.length === 0
                ? 'Waiting for sensor telemetry…'
                : 'No devices match this filter.'}
            </span>
            {(filter !== 'all' || selectedLocation !== 'all') && (
              <button
                type="button"
                className="ed-btn-outline"
                onClick={() => {
                  setFilter('all');
                  onSelectLocation('all');
                }}
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="ed-table" aria-label="Device fleet inventory">
              <thead>
                <tr>
                  <th>Device</th>
                  <th>Type</th>
                  <th>Area</th>
                  <th>Source</th>
                  <th>Battery</th>
                  <th>Status</th>
                  <th>Last reading</th>
                  <th style={{ textAlign: 'right' }} aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {visibleDevices.map((d) => {
                  const { reading } = d;
                  const hasBattery = typeof reading.battery_pct === 'number';
                  const batteryPct = hasBattery ? Math.round(reading.battery_pct as number) : null;
                  const lowBattery = batteryPct !== null && batteryPct < LOW_BATTERY_PCT;

                  return (
                    <tr key={reading.device_id}>
                      <td
                        style={{
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                          fontWeight: 700,
                          fontSize: '0.8rem',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {reading.device_id}
                      </td>

                      <td style={{ whiteSpace: 'nowrap', color: 'var(--ink-muted)', fontSize: '0.84rem' }}>
                        {DOMAIN_TYPE_LABEL[reading.domain]}
                      </td>

                      <td style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>
                        {d.areaLabel}
                      </td>

                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span
                          className="ed-pill"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '2px 9px',
                            borderRadius: '999px',
                            fontSize: '0.73rem',
                            fontWeight: 600,
                            background: d.isSimulated
                              ? 'rgba(234, 88, 12, 0.12)'
                              : 'rgba(13, 148, 136, 0.12)',
                            color: d.isSimulated ? '#c2410c' : '#0f766e',
                          }}
                        >
                          {d.sourceLabel}
                        </span>
                      </td>

                      <td
                        style={{
                          whiteSpace: 'nowrap',
                          fontVariantNumeric: 'tabular-nums',
                          fontSize: '0.82rem',
                          fontWeight: lowBattery ? 700 : 500,
                          color: lowBattery
                            ? '#dc2626'
                            : hasBattery
                              ? 'var(--ink)'
                              : 'var(--ink-muted)',
                        }}
                      >
                        {batteryPct !== null ? `${batteryPct}%` : '—'}
                      </td>

                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span
                          className="ed-pill"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '2px 9px',
                            borderRadius: '999px',
                            fontSize: '0.73rem',
                            fontWeight: 600,
                            background: d.stale
                              ? 'rgba(220, 38, 38, 0.12)'
                              : 'rgba(22, 163, 74, 0.12)',
                            color: d.stale ? '#dc2626' : '#15803d',
                          }}
                        >
                          <span
                            aria-hidden="true"
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              background: d.stale ? '#dc2626' : '#16a34a',
                            }}
                          />
                          {d.stale ? 'Offline' : 'Live'}
                        </span>
                      </td>

                      <td
                        style={{
                          whiteSpace: 'nowrap',
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                          fontVariantNumeric: 'tabular-nums',
                          fontSize: '0.8rem',
                          color: 'var(--ink-muted)',
                        }}
                      >
                        {formatLastReading(reading, d.stale, now)}
                      </td>

                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '12px' }}>
                          <button
                            type="button"
                            className="ed-link"
                            onClick={() => onOpenDomain(reading.domain)}
                            style={{
                              border: 0,
                              background: 'transparent',
                              padding: 0,
                              color: '#0f766e',
                              font: 'inherit',
                              fontSize: '0.82rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            Details
                          </button>
                          {d.placeId && (
                            <button
                              type="button"
                              className="ed-link"
                              onClick={() => onFocusLocation(d.placeId!)}
                              style={{
                                border: 0,
                                background: 'transparent',
                                padding: 0,
                                color: '#0f766e',
                                font: 'inherit',
                                fontSize: '0.82rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              Map
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
