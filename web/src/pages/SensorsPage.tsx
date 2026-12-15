// Sensors & Devices fleet page: summary KPIs, domain filters, and full device health/status table.
import { useMemo, useState } from 'react';
import { ACCRA_PLACES, placeIdOf, type AccraPlaceId } from '../accraPlaces';
import type { Domain, Reading } from '../api';
import { DOMAINS, accraTime, levelOf, placeOf } from '../domains';
import { ago, isStale } from '../readings';
import type { AllDomainsLive } from '../shell/nav';

export interface SensorsPageProps {
  live: AllDomainsLive;
  now: number;
  onFocusLocation: (loc: AccraPlaceId) => void;
}

type FilterDomain = 'all' | Domain;

function formatAccraTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Africa/Accra',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function SensorsPage({ live, now, onFocusLocation }: SensorsPageProps) {
  const [filter, setFilter] = useState<FilterDomain>('all');

  // Combine latest reading per device across all domains
  const devices = useMemo(() => {
    const byId = new Map<string, Reading>();
    for (const r of live.allLatest) {
      const existing = byId.get(r.device_id);
      if (!existing || Date.parse(r.ts) > Date.parse(existing.ts)) {
        byId.set(r.device_id, r);
      }
    }
    for (const domain of ['flood', 'air_quality', 'waste'] as Domain[]) {
      for (const r of Object.values(live.lastSeenByDomain[domain])) {
        const existing = byId.get(r.device_id);
        if (!existing || Date.parse(r.ts) > Date.parse(existing.ts)) {
          byId.set(r.device_id, r);
        }
      }
    }
    return [...byId.values()].sort((a, b) => {
      const aStale = isStale(a, now) ? 1 : 0;
      const bStale = isStale(b, now) ? 1 : 0;
      if (aStale !== bStale) return aStale - bStale;
      return a.device_id.localeCompare(b.device_id);
    });
  }, [live.allLatest, live.lastSeenByDomain, now]);

  const kpis = useMemo(() => {
    let online = 0;
    let stale = 0;
    let simulator = 0;
    let openaq = 0;
    let otherSource = 0;
    for (const d of devices) {
      if (isStale(d, now)) stale++;
      else online++;
      const src = (d.source ?? '').toLowerCase();
      if (src === 'simulator') simulator++;
      else if (src === 'openaq') openaq++;
      else otherSource++;
    }
    return { total: devices.length, online, stale, simulator, openaq, otherSource };
  }, [devices, now]);

  const visible = useMemo(
    () => (filter === 'all' ? devices : devices.filter((d) => d.domain === filter)),
    [devices, filter],
  );

  const countByDomain = useMemo(() => {
    const counts: Record<Domain, number> = { air_quality: 0, flood: 0, waste: 0 };
    for (const d of devices) counts[d.domain]++;
    return counts;
  }, [devices]);

  return (
    <div className="page-shell" aria-label="Sensors and devices inventory">
      <header className="page-head">
        <div>
          <h1 className="page-title">Sensors &amp; devices</h1>
          <p className="page-sub">
            Live fleet health across Accra pilot neighbourhoods · stale threshold &gt; 3 min without reading
          </p>
        </div>
        {live.updatedAt && (
          <span className="chip">Updated {accraTime(live.updatedAt).slice(0, 5)} GMT</span>
        )}
      </header>

      {/* Summary KPIs */}
      <div className="page-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        <div className="page-card glass tile">
          <span className="label">Total devices</span>
          <span className="value" style={{ fontSize: '1.85rem' }}>{kpis.total}</span>
          <span className="meta">Across 3 domains</span>
        </div>
        <div className="page-card glass tile">
          <span className="label">Online (&le; 3 min)</span>
          <span className="value" style={{ fontSize: '1.85rem', color: 'var(--ok)' }}>{kpis.online}</span>
          <span className="meta">Actively reporting</span>
        </div>
        <div className="page-card glass tile">
          <span className="label">Stale (&gt; 3 min)</span>
          <span
            className="value"
            style={{ fontSize: '1.85rem', color: kpis.stale > 0 ? 'var(--warn)' : 'var(--ink-muted)' }}
          >
            {kpis.stale}
          </span>
          <span className="meta">{kpis.stale > 0 ? 'Check power or link' : 'All reporting on time'}</span>
        </div>
        <div className="page-card glass tile">
          <span className="label">Data sources</span>
          <span className="value" style={{ fontSize: '1.25rem', lineHeight: 1.4 }}>
            {kpis.simulator} simulator · {kpis.openaq} openaq
          </span>
          <span className="meta">
            {kpis.otherSource > 0 ? `+ ${kpis.otherSource} hardware/other` : 'Madina OpenAQ 3025587 + pilot fleet'}
          </span>
        </div>
      </div>

      {/* Filter chips + Device table */}
      <section className="page-card glass">
        <div className="card-head">
          <div className="pill-tabs" role="tablist" aria-label="Filter devices by domain">
            {(
              [
                ['all', `All (${devices.length})`],
                ['air_quality', `Air (${countByDomain.air_quality})`],
                ['flood', `Flood (${countByDomain.flood})`],
                ['waste', `Bins (${countByDomain.waste})`],
              ] as [FilterDomain, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                className={`chip${filter === id ? ' active' : ''}`}
                aria-selected={filter === id}
                onClick={() => setFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="muted" style={{ fontSize: '0.8125rem' }}>
            Showing {visible.length} of {devices.length} devices
          </span>
        </div>

        {visible.length === 0 ? (
          <p className="muted">No devices reporting for this filter yet.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Device ID</th>
                  <th>Neighbourhood</th>
                  <th>Domain</th>
                  <th>Latest value</th>
                  <th>Battery</th>
                  <th>Source</th>
                  <th>Last seen (Accra GMT)</th>
                  <th aria-label="Map action" />
                </tr>
              </thead>
              <tbody>
                {visible.map((reading) => {
                  const info = DOMAINS[reading.domain];
                  const stale = isStale(reading, now);
                  const level = levelOf(info, reading.value);
                  const placeSlug = placeIdOf(reading.device_id);
                  const statusTone = stale
                    ? 'stale'
                    : level === 'danger'
                      ? 'danger'
                      : level === 'watch'
                        ? 'warn'
                        : 'ok';
                  const statusWord = stale ? 'Stale' : info.levelWords[level];
                  return (
                    <tr key={reading.device_id}>
                      <td><code>{reading.device_id}</code></td>
                      <td>
                        <strong>
                          {placeSlug ? ACCRA_PLACES[placeSlug].name : placeOf(reading.device_id)}
                        </strong>
                      </td>
                      <td><span className="chip">{info.tab}</span></td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <strong style={{ fontVariantNumeric: 'tabular-nums', marginRight: '8px' }}>
                          {reading.value} {info.unit}
                        </strong>
                        <span className={`badge ${statusTone}`}>{statusWord}</span>
                      </td>
                      <td style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {typeof reading.battery_pct === 'number'
                          ? `${Math.round(reading.battery_pct)}%`
                          : '—'}
                      </td>
                      <td>
                        <span className="chip">{reading.source ?? 'unknown'}</span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span>{ago(reading.ts, now)} ago</span>
                        <div className="muted" style={{ fontSize: '0.75rem' }}>
                          {formatAccraTime(reading.ts)}
                        </div>
                      </td>
                      <td>
                        {placeSlug ? (
                          <button
                            type="button"
                            className="btn ghost small"
                            onClick={() => onFocusLocation(placeSlug)}
                          >
                            Focus on map
                          </button>
                        ) : (
                          <span className="muted">—</span>
                        )}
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
