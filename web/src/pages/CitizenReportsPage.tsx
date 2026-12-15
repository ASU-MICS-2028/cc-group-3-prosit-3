// Citizen reports page — reports residents send from the citizen app (GET /reports, admin token only).
import { useEffect, useMemo, useState } from 'react';
import { ACCRA_PLACES, PLACE_IDS, type AccraPlaceId, type SelectedLocation } from '../accraPlaces';
import { fetchReports, type CitizenReportRecord } from '../api';
import type { MapReportPin } from '../shell/nav';
import { accraDateShort } from './pageHelpers';
import { REPORTS_SDG_SCOPED_CSS } from './ReportsSdgPage';

export interface CitizenReportsPageProps {
  selectedLocation: SelectedLocation;
  onSelectLocation: (loc: SelectedLocation) => void;
  onFocusLocation: (loc: AccraPlaceId) => void;
  onReportsLoaded: (pins: MapReportPin[]) => void;
}

const CATEGORY_META: Record<string, { label: string; tone: 'danger' | 'warn' | 'ok' | 'stale' }> = {
  flooding: { label: 'Flooding', tone: 'danger' },
  waste: { label: 'Waste', tone: 'warn' },
  air: { label: 'Air quality', tone: 'warn' },
  other: { label: 'Other', tone: 'stale' },
};

const REPORTS_POLL_MS = 20_000;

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

export function CitizenReportsPage({
  selectedLocation,
  onSelectLocation,
  onFocusLocation,
  onReportsLoaded,
}: CitizenReportsPageProps) {
  // --- Citizen Reports state (zero-persistence ADMIN_TOKEN) ---
  const [token, setToken] = useState('');
  const [reports, setReports] = useState<CitizenReportRecord[] | null>(null);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState<string | null>(null);
  const [showPinsOnMap, setShowPinsOnMap] = useState(true);

  // Clear sensitive admin token on unmount (keep any loaded pins on the 3D map)
  useEffect(() => {
    return () => {
      setToken('');
    };
  }, []);

  // Only reports nearest the selected district
  const visibleReports = useMemo(() => {
    if (!reports) return null;
    if (selectedLocation === 'all') return reports;
    return reports.filter((r) => nearestPlaceId(r.lat, r.lon) === selectedLocation);
  }, [reports, selectedLocation]);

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

  // New phone submissions show up without the official pressing Refresh.
  useEffect(() => {
    if (reports === null || !token) return;
    const id = window.setInterval(() => {
      fetchReports(token)
        .then((data) => {
          if (data.length === reports.length && data[0]?.id === reports[0]?.id) return;
          setReports(data);
          if (showPinsOnMap) onReportsLoaded(toMapPins(data));
        })
        .catch(() => {}); // keep the last good list; manual Refresh shows the error
    }, REPORTS_POLL_MS);
    return () => window.clearInterval(id);
  }, [reports, token, showPinsOnMap, onReportsLoaded]);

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

  return (
    <div className="ed-page" aria-label="Citizen reports">
      <style>{REPORTS_SDG_SCOPED_CSS}</style>

      <header className="ed-page-head">
        <div>
          <p className="ed-crumb">Operations / Citizen reports</p>
          <h1 className="ed-title">Citizen reports</h1>
          <p className="ed-sub">Flooding, waste and air problems sent from the citizen app · officials only</p>
        </div>
      </header>

      <section aria-label="Citizen reports list">
        <article className="ed-card" aria-label="Citizen reports">
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
              marginBottom: '12px',
            }}
          >
            <div>
              <h2 className="ed-card-title">
                Citizen reports{' '}
                <code style={{ fontSize: '0.76rem', fontWeight: 500, opacity: 0.72 }}>
                  (GET /reports)
                </code>
              </h2>
              <p className="ed-card-sub">
                {reports === null
                  ? 'Anonymous field submissions with GPS coordinates & optional photos'
                  : `${visibleReports?.length ?? 0} of ${reports.length} received report${reports.length === 1 ? '' : 's'} shown`}
              </p>
            </div>

            {reports !== null && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={showPinsOnMap ? 'ed-btn-dark' : 'ed-btn-outline'}
                  aria-pressed={showPinsOnMap}
                  onClick={handleTogglePins}
                  style={{ height: '30px', fontSize: '0.74rem', padding: '0 10px' }}
                >
                  {showPinsOnMap ? 'Pins shown on 3D map' : 'Show pins on 3D map'}
                </button>
                <button
                  type="button"
                  className="ed-btn-outline"
                  disabled={reportsLoading || !token}
                  onClick={() => void loadReports(token)}
                  style={{ height: '30px', fontSize: '0.74rem', padding: '0 10px' }}
                >
                  {reportsLoading ? 'Refreshing…' : 'Refresh'}
                </button>
                <button
                  type="button"
                  className="ed-btn-outline"
                  onClick={handleLockReports}
                  style={{ height: '30px', fontSize: '0.74rem', padding: '0 10px' }}
                >
                  Lock
                </button>
              </div>
            )}
          </div>

          {reports === null ? (
            <form
              onSubmit={handleReportsSubmit}
              aria-label="Unlock citizen reports with admin token"
              style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
            >
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--ink-muted)', lineHeight: 1.5 }}>
                Residents submit flooding, waste, and air-quality incidents from the citizen app (no names or phone
                numbers stored). Enter <code>ADMIN_TOKEN</code> to view reports and plot pins on the 3D map. The token
                stays in memory only and is cleared on lock or page exit.
              </p>

              <label
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '5px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  color: 'var(--ink)',
                }}
              >
                Admin token
                <input
                  type="password"
                  autoComplete="off"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste AMA admin token"
                  style={{
                    font: 'inherit',
                    fontSize: '0.84rem',
                    fontWeight: 400,
                    padding: '9px 12px',
                    borderRadius: '10px',
                    color: 'var(--ink)',
                    background: 'var(--bg)',
                    border: '1px solid color-mix(in srgb, var(--border) 48%, transparent)',
                  }}
                />
              </label>

              {reportsError && (
                <p
                  role="alert"
                  style={{
                    margin: 0,
                    fontSize: '0.8rem',
                    fontWeight: 500,
                    color: 'var(--danger)',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    background: 'var(--danger-bg)',
                  }}
                >
                  {reportsError}
                </p>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '2px' }}>
                <button
                  type="submit"
                  className="ed-btn-dark"
                  disabled={reportsLoading || token.trim() === ''}
                >
                  {reportsLoading ? 'Loading reports…' : 'Load citizen reports'}
                </button>
              </div>
            </form>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {reportsError && (
                <p
                  role="alert"
                  style={{
                    margin: 0,
                    fontSize: '0.8rem',
                    fontWeight: 500,
                    color: 'var(--danger)',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    background: 'var(--danger-bg)',
                  }}
                >
                  {reportsError}
                </p>
              )}

              {visibleReports && visibleReports.length === 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-start' }}>
                  <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                    {reports.length === 0
                      ? 'No citizen reports have been submitted yet.'
                      : `No citizen reports near ${selectedLocation !== 'all' ? ACCRA_PLACES[selectedLocation].name : 'this district'} (${reports.length} in other districts).`}
                  </p>
                  {reports.length > 0 && selectedLocation !== 'all' && (
                    <button
                      type="button"
                      className="ed-btn-outline"
                      onClick={() => onSelectLocation('all')}
                      style={{ height: '30px', fontSize: '0.74rem', padding: '0 10px' }}
                    >
                      Show all districts
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Description</th>
                        <th>Location</th>
                        <th>Accra time</th>
                        <th aria-label="Actions" />
                      </tr>
                    </thead>
                    <tbody>
                      {(visibleReports ?? []).map((rep) => {
                        const cat = CATEGORY_META[rep.category] ?? {
                          label: rep.category,
                          tone: 'stale' as const,
                        };
                        const nearest = nearestPlaceId(rep.lat, rep.lon);
                        return (
                          <tr key={rep.id}>
                            <td>
                              <span className={`chip ${cat.tone}`}>{cat.label}</span>
                            </td>
                            <td style={{ maxWidth: '220px', fontSize: '0.8rem' }}>
                              <div>{rep.description}</div>
                              {rep.photo_url && (
                                <a
                                  href={rep.photo_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="sdg-kpi-teal"
                                  style={{
                                    display: 'inline-block',
                                    marginTop: '3px',
                                    fontSize: '0.74rem',
                                    fontWeight: 600,
                                  }}
                                >
                                  View photo ↗
                                </a>
                              )}
                            </td>
                            <td
                              style={{
                                whiteSpace: 'nowrap',
                                fontVariantNumeric: 'tabular-nums',
                                fontSize: '0.78rem',
                              }}
                            >
                              {rep.lat.toFixed(4)}, {rep.lon.toFixed(4)}
                              <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                                Near {ACCRA_PLACES[nearest].name}
                              </div>
                            </td>
                            <td style={{ whiteSpace: 'nowrap', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                              {accraDateShort(rep.received_at)}
                            </td>
                            <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <button
                                type="button"
                                className="ed-btn-outline"
                                onClick={() => onFocusLocation(nearest)}
                                style={{ height: '28px', fontSize: '0.74rem', padding: '0 9px' }}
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
            </div>
          )}
        </article>
      </section>
    </div>
  );
}
