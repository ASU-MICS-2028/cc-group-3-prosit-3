// Reports & SDG 11 page: Tab 1 Citizen Reports (GET /reports with map pin overlay); Tab 2 SDG 11 & Open Data Explorer.
import { useEffect, useMemo, useState } from 'react';
import { ACCRA_PLACES, PLACE_IDS, type AccraPlaceId } from '../accraPlaces';
import {
  API_URL,
  fetchOpenData,
  fetchReports,
  type CitizenReportRecord,
  type Domain,
  type OpenDataRow,
} from '../api';
import { DOMAINS } from '../domains';
import { SDG11, WHO_ANNUAL_PM25, airNow } from '../sdg';
import type { AllDomainsLive, MapReportPin } from '../shell/nav';

export interface ReportsSdgPageProps {
  live: AllDomainsLive;
  now: number;
  onFocusLocation: (loc: AccraPlaceId) => void;
  onReportsLoaded: (pins: MapReportPin[]) => void;
}

const SUPPORT_WORDS = { partly: 'Partly supported', no: 'Can’t measure' } as const;

const CATEGORY_LABELS: Record<string, { label: string; tone: 'danger' | 'warn' | 'ok' | 'stale' }> = {
  flooding: { label: 'Flooding', tone: 'danger' },
  waste: { label: 'Waste', tone: 'warn' },
  air: { label: 'Air quality', tone: 'warn' },
  other: { label: 'Other', tone: 'stale' },
};

function formatAccraDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Africa/Accra',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function nearestPlaceId(lat: number, lon: number): AccraPlaceId {
  let best: AccraPlaceId = PLACE_IDS[0];
  let bestDist = Infinity;
  for (const id of PLACE_IDS) {
    const p = ACCRA_PLACES[id];
    const d = Math.hypot(p.lat - lat, p.lon - lon);
    if (d < bestDist) {
      bestDist = d;
      best = id;
    }
  }
  return best;
}

function toMapPins(reports: CitizenReportRecord[]): MapReportPin[] {
  return reports.map((r) => ({
    id: r.id,
    category: r.category,
    description: r.description,
    lat: r.lat,
    lon: r.lon,
    received_at: r.received_at,
  }));
}

export function ReportsSdgPage({
  live,
  now,
  onFocusLocation,
  onReportsLoaded,
}: ReportsSdgPageProps) {
  const [activeTab, setActiveTab] = useState<'reports' | 'sdg'>('reports');

  // --- Tab 1: Citizen Reports state (token never persisted) ---
  const [token, setToken] = useState('');
  const [reports, setReports] = useState<CitizenReportRecord[] | null>(null);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState<string | null>(null);
  const [showPinsOnMap, setShowPinsOnMap] = useState(true);

  useEffect(() => {
    return () => {
      // Clear sensitive token on unmount (keep any loaded map pins active so user can inspect them on 3D map)
      setToken('');
    };
  }, []);

  async function loadReports(rawToken: string) {
    setReportsLoading(true);
    setReportsError(null);
    try {
      const data = await fetchReports(rawToken);
      setReports(data);
      if (showPinsOnMap) {
        onReportsLoaded(toMapPins(data));
      }
    } catch (err) {
      setReportsError(err instanceof Error ? err.message : String(err));
    } finally {
      setReportsLoading(false);
    }
  }

  function handleReportsSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!token.trim()) return;
    void loadReports(token);
  }

  function handleLockReports() {
    setToken('');
    setReports(null);
    setReportsError(null);
    onReportsLoaded([]);
  }

  function handleTogglePins() {
    const next = !showPinsOnMap;
    setShowPinsOnMap(next);
    if (reports) {
      onReportsLoaded(next ? toMapPins(reports) : []);
    }
  }

  // --- Tab 2: SDG 11 & Open Data Explorer ---
  const liveAir = useMemo(() => airNow(live.allLatest, now), [live.allLatest, now]);
  const [openDomain, setOpenDomain] = useState<Domain>('air_quality');
  const [openRows, setOpenRows] = useState<OpenDataRow[]>([]);
  const [openLoading, setOpenLoading] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const [openRetryTick, setOpenRetryTick] = useState(0);

  useEffect(() => {
    if (activeTab !== 'sdg') return;
    let cancelled = false;
    setOpenLoading(true);
    setOpenError(null);
    fetchOpenData(openDomain)
      .then((rows) => {
        if (!cancelled) setOpenRows(rows);
      })
      .catch((err) => {
        if (!cancelled) {
          setOpenRows([]);
          setOpenError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (!cancelled) setOpenLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, openDomain, openRetryTick]);

  function handleDownloadJson() {
    const blob = new Blob([JSON.stringify(openRows, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `smartcity-accra-${openDomain}-open-data.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const previewRows = useMemo(() => [...openRows].reverse().slice(0, 25), [openRows]);

  return (
    <div className="page-shell" aria-label="Citizen reports, SDG 11 and open data">
      <header className="page-head">
        <div>
          <h1 className="page-title">Reports &amp; SDG 11</h1>
          <p className="page-sub">
            Citizen field reports for AMA operations, UN SDG 11 coverage, and public CC BY 4.0 neighbourhood open data
          </p>
        </div>
        <div className="pill-tabs" role="tablist" aria-label="Reports and SDG sections">
          <button
            type="button"
            role="tab"
            className={`chip${activeTab === 'reports' ? ' active' : ''}`}
            aria-selected={activeTab === 'reports'}
            onClick={() => setActiveTab('reports')}
          >
            Citizen Reports
            {reports !== null ? ` (${reports.length})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            className={`chip${activeTab === 'sdg' ? ' active' : ''}`}
            aria-selected={activeTab === 'sdg'}
            onClick={() => setActiveTab('sdg')}
          >
            SDG 11 &amp; Open Data
          </button>
        </div>
      </header>

      {activeTab === 'reports' ? (
        <section className="page-card glass" aria-label="Citizen reports">
          {reports === null ? (
            <form
              className="flags-form"
              onSubmit={handleReportsSubmit}
              aria-label="Unlock citizen reports with admin token"
              style={{ maxWidth: '480px' }}
            >
              <h2 className="card-title">Citizen reports inbox (<code>GET /reports</code>)</h2>
              <p className="season-hint">
                Residents submit flooding, waste, and air-quality incidents with GPS coordinates and optional photos
                from the citizen app (no names or phone numbers stored). Enter <code>ADMIN_TOKEN</code> to view
                submitted reports and plot them on the 3D map.
              </p>
              <label className="season-token">
                Admin token
                <input
                  type="password"
                  autoComplete="off"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste ADMIN_TOKEN"
                />
              </label>
              {reportsError && (
                <p className="season-error" role="alert">
                  {reportsError}
                </p>
              )}
              <div className="season-actions" style={{ justifyContent: 'flex-start' }}>
                <button
                  type="submit"
                  className="btn small"
                  disabled={reportsLoading || token.trim() === ''}
                >
                  {reportsLoading ? 'Loading reports…' : 'Load citizen reports'}
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="card-head">
                <div>
                  <h2 className="card-title">Received citizen reports ({reports.length})</h2>
                  <p className="page-sub">
                    Anonymous field submissions · coordinates shown in WGS 84 (lat, lon)
                  </p>
                </div>
                <div className="row">
                  <button
                    type="button"
                    className={`chip${showPinsOnMap ? ' active' : ''}`}
                    aria-pressed={showPinsOnMap}
                    onClick={handleTogglePins}
                  >
                    {showPinsOnMap ? '✓ Pins shown on 3D map' : 'Show pins on 3D map'}
                  </button>
                  <button
                    type="button"
                    className="btn ghost small"
                    disabled={reportsLoading || !token}
                    onClick={() => void loadReports(token)}
                  >
                    {reportsLoading ? 'Refreshing…' : 'Refresh'}
                  </button>
                  <button type="button" className="btn small" onClick={handleLockReports}>
                    Lock
                  </button>
                </div>
              </div>

              {reportsError && (
                <p className="season-error" role="alert">
                  {reportsError}
                </p>
              )}

              {reports.length === 0 ? (
                <p className="muted">No citizen reports have been submitted yet.</p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Description</th>
                        <th>Location (lat, lon)</th>
                        <th>Received (Accra GMT)</th>
                        <th>Photo</th>
                        <th aria-label="Map action" />
                      </tr>
                    </thead>
                    <tbody>
                      {reports.map((rep) => {
                        const cat = CATEGORY_LABELS[rep.category] ?? {
                          label: rep.category,
                          tone: 'stale' as const,
                        };
                        const nearest = nearestPlaceId(rep.lat, rep.lon);
                        return (
                          <tr key={rep.id}>
                            <td>
                              <span className={`badge ${cat.tone}`}>{cat.label}</span>
                            </td>
                            <td>{rep.description}</td>
                            <td style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                              {rep.lat.toFixed(4)}, {rep.lon.toFixed(4)}
                              <div className="muted" style={{ fontSize: '0.75rem' }}>
                                Near {ACCRA_PLACES[nearest].name}
                              </div>
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              {formatAccraDateTime(rep.received_at)}
                            </td>
                            <td>
                              {rep.photo_url ? (
                                <a
                                  href={rep.photo_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn ghost small"
                                >
                                  View photo
                                </a>
                              ) : (
                                <span className="muted">—</span>
                              )}
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn ghost small"
                                onClick={() => onFocusLocation(nearest)}
                              >
                                Focus on map
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      ) : (
        <div className="stack">
          {/* Live PM2.5 vs WHO Guideline + SDG 11 indicator cards */}
          <section className="page-card glass" aria-label="SDG 11 indicator coverage">
            <div className="card-head">
              <div>
                <h2 className="card-title">UN SDG 11: what our data can and can&rsquo;t show</h2>
                <p className="page-sub">
                  Honest assessment of SmartCity Accra coverage against UN Sustainable Cities indicators (#39)
                </p>
              </div>
              {liveAir ? (
                <span
                  className={`badge ${
                    liveAir.mean > WHO_ANNUAL_PM25 * 3 ? 'warn' : 'ok'
                  }`}
                >
                  Live PM2.5 avg: {liveAir.mean} µg/m³ ({liveAir.monitors} monitors)
                </span>
              ) : (
                <span className="badge stale">No fresh PM2.5 monitors</span>
              )}
            </div>

            <div className="alert ok" style={{ marginTop: '4px' }}>
              <span aria-hidden="true">i</span>
              <div>
                <p className="title">
                  {liveAir
                    ? `Current snapshot: ${liveAir.mean} µg/m³ across ${liveAir.monitors} reporting air monitors vs WHO yearly guideline of ${WHO_ANNUAL_PM25} µg/m³`
                    : `WHO 2021 annual PM2.5 guideline: ${WHO_ANNUAL_PM25} µg/m³ (no fresh air monitor reporting right now)`}
                </p>
                <p className="when">
                  This is a live snapshot, not the population-weighted annual average required by indicator 11.6.2.
                </p>
              </div>
            </div>

            <div className="page-grid" style={{ marginTop: '8px' }}>
              {SDG11.map((ind) => (
                <article
                  key={ind.code}
                  className="page-card"
                  style={{
                    background: 'color-mix(in srgb, var(--surface) 75%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--border) 45%, transparent)',
                    borderRadius: 'var(--radius-sm)',
                    padding: 'var(--space-3) var(--space-4)',
                  }}
                >
                  <div className="row between" style={{ alignItems: 'flex-start' }}>
                    <strong>
                      SDG {ind.code} · {ind.name}
                    </strong>
                    <span className={`badge ${ind.support === 'partly' ? 'ok' : 'stale'}`}>
                      {SUPPORT_WORDS[ind.support]}
                    </span>
                  </div>
                  <p className="muted" style={{ fontSize: '0.84rem', marginTop: '6px' }}>
                    {ind.why}
                  </p>
                </article>
              ))}
            </div>
          </section>

          {/* Open Data Explorer */}
          <section className="page-card glass" aria-label="Open data explorer">
            <div className="card-head">
              <div>
                <h2 className="card-title">Open Data Explorer (CC BY 4.0)</h2>
                <p className="page-sub">
                  Completed hourly neighbourhood aggregates only — zero device IDs, GPS pins, battery levels, or PII
                </p>
              </div>
              <div className="row">
                <button
                  type="button"
                  className="btn small"
                  disabled={openLoading || openRows.length === 0}
                  onClick={handleDownloadJson}
                >
                  Download JSON ({openRows.length})
                </button>
                <a
                  href={`${API_URL}/open-data`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn ghost small"
                >
                  Open Data portal ↗
                </a>
              </div>
            </div>

            <div className="row between">
              <div className="pill-tabs" role="tablist" aria-label="Open data domain">
                {(
                  [
                    ['air_quality', 'Air quality'],
                    ['waste', 'Waste'],
                    ['flood', 'Flood'],
                  ] as [Domain, string][]
                ).map(([d, label]) => (
                  <button
                    key={d}
                    type="button"
                    role="tab"
                    className={`chip${openDomain === d ? ' active' : ''}`}
                    aria-selected={openDomain === d}
                    onClick={() => setOpenDomain(d)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="muted" style={{ fontSize: '0.8125rem' }}>
                Last 7 days · showing up to 25 most recent completed hours
              </span>
            </div>

            {openLoading && <p className="muted">Loading public {DOMAINS[openDomain].tab.toLowerCase()} dataset…</p>}

            {openError && (
              <div className="alert warn" role="alert">
                <span aria-hidden="true">!</span>
                <div className="row between" style={{ width: '100%' }}>
                  <div>
                    <p className="title">Could not load open data for {DOMAINS[openDomain].tab}</p>
                    <p className="when">{openError}</p>
                  </div>
                  <button
                    type="button"
                    className="btn ghost small"
                    onClick={() => setOpenRetryTick((n) => n + 1)}
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}

            {!openLoading && !openError && previewRows.length === 0 && (
              <p className="muted">
                No completed open-data hours available in the last 7 days for {DOMAINS[openDomain].tab.toLowerCase()}.
              </p>
            )}

            {!openLoading && !openError && previewRows.length > 0 && (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Hour (Accra GMT)</th>
                      <th>Neighbourhood</th>
                      <th>Avg ({DOMAINS[openDomain].unit})</th>
                      <th>Min / Max</th>
                      <th>Readings</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row) => (
                      <tr key={`${row.neighbourhood}-${row.hour}`}>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatAccraDateTime(row.hour)}</td>
                        <td><strong>{row.neighbourhood}</strong></td>
                        <td style={{ fontVariantNumeric: 'tabular-nums' }}>
                          <strong>{Math.round(row.avg * 10) / 10}</strong>
                        </td>
                        <td style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                          {Math.round(row.min * 10) / 10} – {Math.round(row.max * 10) / 10}
                        </td>
                        <td style={{ fontVariantNumeric: 'tabular-nums' }}>{row.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
