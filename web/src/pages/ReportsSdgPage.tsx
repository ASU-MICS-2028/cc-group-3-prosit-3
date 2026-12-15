// Reports & SDG 11 page — Editorial AMA monthly report view + live Citizen Reports (GET /reports) & Open Data Explorer (CC BY 4.0).
import { useEffect, useMemo, useState } from 'react';
import {
  ACCRA_PLACES,
  PLACE_IDS,
  placeIdOf,
  type AccraPlaceId,
  type SelectedLocation,
} from '../accraPlaces';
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
import {
  TIMEFRAMES,
  accraDateShort,
  downloadJson,
  timeframeWindow,
  type Timeframe,
} from './pageHelpers';

export interface ReportsSdgPageProps {
  live: AllDomainsLive;
  now: number;
  selectedLocation: SelectedLocation;
  onSelectLocation: (loc: SelectedLocation) => void;
  onFocusLocation: (loc: AccraPlaceId) => void;
  onReportsLoaded: (pins: MapReportPin[]) => void;
}

const GAP_STEPS: { n: number; title: string; body: string }[] = [
  {
    n: 1,
    title: 'Replace simulated monitors',
    body: 'Real stations in Makola, Jamestown, Nima, Asylum Down and East Legon.',
  },
  {
    n: 2,
    title: 'Weight by population',
    body: 'Join PM2.5 to district population for 11.6.2.',
  },
  {
    n: 3,
    title: 'Log collections',
    body: 'Record tonnes per pickup to estimate 11.6.1.',
  },
];

const CATEGORY_META: Record<string, { label: string; tone: 'danger' | 'warn' | 'ok' | 'stale' }> = {
  flooding: { label: 'Flooding', tone: 'danger' },
  waste: { label: 'Waste', tone: 'warn' },
  air: { label: 'Air quality', tone: 'warn' },
  other: { label: 'Other', tone: 'stale' },
};

const OPEN_DOMAINS: { id: Domain; label: string }[] = [
  { id: 'air_quality', label: 'Air quality' },
  { id: 'waste', label: 'Waste' },
  { id: 'flood', label: 'Flood' },
];

const REPORTS_SDG_SCOPED_CSS = `
:where(.ed-page) {
  display: grid;
  gap: 18px;
  max-width: 1220px;
  margin: 0 auto;
}
:where(.ed-page-head) {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
:where(.ed-crumb) {
  margin: 0 0 2px;
  font-size: 0.74rem;
  font-weight: 500;
  color: var(--ink-muted);
}
:where(.ed-title) {
  margin: 0;
  font-size: 1.75rem;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.15;
  color: var(--ink);
}
:where(.ed-sub) {
  margin: 4px 0 0;
  font-size: 0.84rem;
  color: var(--ink-muted);
}
:where(.ed-head-controls) {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
:where(.ed-seg) {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 11px;
  background: color-mix(in srgb, var(--ink) 6%, transparent);
}
:where(.ed-seg-btn) {
  border: 0;
  background: transparent;
  color: var(--ink-muted);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 500;
  padding: 6px 11px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}
:where(.ed-seg-btn.active) {
  background: #ffffff;
  color: #18181b;
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
}
[data-theme="dark"] :where(.ed-seg-btn.active) {
  background: var(--surface-2);
  color: var(--ink);
}
:where(.ed-select-wrap) {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 0 11px;
  height: 36px;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid color-mix(in srgb, var(--border) 32%, transparent);
  color: var(--ink);
  font-size: 0.8rem;
  font-weight: 500;
}
[data-theme="dark"] :where(.ed-select-wrap) {
  background: var(--surface);
}
:where(.ed-select) {
  appearance: none;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  padding-right: 18px;
  cursor: pointer;
  outline: none;
}
:where(.ed-select-caret) {
  position: absolute;
  right: 10px;
  pointer-events: none;
  color: var(--ink-muted);
}
:where(.ed-btn-dark) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 36px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid #18181b;
  background: #18181b;
  color: #ffffff;
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  transition: opacity 140ms ease;
}
:where(.ed-btn-dark:hover:not(:disabled)) { opacity: 0.9; }
:where(.ed-btn-dark:disabled) { opacity: 0.45; cursor: not-allowed; }
[data-theme="dark"] :where(.ed-btn-dark) {
  background: var(--primary);
  border-color: var(--primary);
  color: var(--on-primary);
}
:where(.ed-btn-outline) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  padding: 0 13px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--border) 36%, transparent);
  background: #ffffff;
  color: var(--ink);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  transition: background-color 140ms ease, border-color 140ms ease;
}
:where(.ed-btn-outline:hover:not(:disabled)) {
  background: color-mix(in srgb, var(--ink) 4%, #ffffff);
}
:where(.ed-btn-outline:disabled) { opacity: 0.45; cursor: not-allowed; }
[data-theme="dark"] :where(.ed-btn-outline) {
  background: transparent;
  border-color: color-mix(in srgb, var(--border) 50%, transparent);
}
:where(.ed-card) {
  background: #ffffff;
  border: 1px solid color-mix(in srgb, var(--border) 22%, transparent);
  border-radius: 16px;
  padding: 18px 20px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
  min-width: 0;
}
[data-theme="dark"] :where(.ed-card) {
  background: var(--surface);
  border-color: color-mix(in srgb, var(--border) 35%, transparent);
}
:where(.ed-card-title) {
  margin: 0;
  font-size: 0.98rem;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--ink);
}
:where(.ed-card-sub) {
  margin: 2px 0 0;
  font-size: 0.78rem;
  color: var(--ink-muted);
}
:where(.ed-kpi-grid-3) {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
:where(.ed-kpi-card) {
  display: flex;
  flex-direction: column;
  gap: 10px;
  justify-content: space-between;
}
:where(.ed-kpi-label) {
  font-size: 0.78rem;
  font-weight: 500;
  color: var(--ink-muted);
}
:where(.ed-kpi-figure) {
  display: flex;
  align-items: baseline;
  gap: 6px;
}
:where(.ed-kpi-num) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 2rem;
  font-weight: 700;
  line-height: 1.05;
  letter-spacing: -0.03em;
  color: var(--ink);
}
:where(.ed-kpi-unit) {
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--ink-muted);
}
:where(.ed-kpi-foot) {
  margin: 0;
  font-size: 0.76rem;
}
:where(.ed-split-64) {
  display: grid;
  grid-template-columns: minmax(0, 1.78fr) minmax(280px, 1fr);
  gap: 16px;
  align-items: start;
}
:where(.ed-split-50) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  align-items: start;
}
@media (max-width: 960px) {
  :where(.ed-kpi-grid-3),
  :where(.ed-split-64),
  :where(.ed-split-50) {
    grid-template-columns: 1fr;
  }
}
.sdg-pill-partly {
  background: #fef3e2;
  color: #c2510a;
}
.sdg-pill-no {
  background: #f1f3f5;
  color: #52525b;
}
[data-theme="dark"] .sdg-pill-partly {
  background: var(--warn-bg);
  color: var(--warn);
}
[data-theme="dark"] .sdg-pill-no {
  background: color-mix(in srgb, var(--ink) 10%, transparent);
  color: var(--ink-muted);
}
.sdg-kpi-teal {
  color: #0f766e;
}
[data-theme="dark"] .sdg-kpi-teal {
  color: #5eead4;
}
.sdg-kpi-amber {
  color: #c2510a;
}
[data-theme="dark"] .sdg-kpi-amber {
  color: var(--warn);
}
.sdg-kpi-red {
  color: #c62828;
}
[data-theme="dark"] .sdg-kpi-red {
  color: var(--danger);
}
`;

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

function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MapFoldIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <path d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg className="ed-select-caret" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ReportsSdgPage({
  live,
  now,
  selectedLocation,
  onSelectLocation,
  onFocusLocation,
  onReportsLoaded,
}: ReportsSdgPageProps) {
  const [timeframe, setTimeframe] = useState<Timeframe>('live');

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

  // --- Open Data Explorer state ---
  const [openDomain, setOpenDomain] = useState<Domain>('air_quality');
  const [openRows, setOpenRows] = useState<OpenDataRow[]>([]);
  const [openLoading, setOpenLoading] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const [openRetryTick, setOpenRetryTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setOpenLoading(true);
    setOpenError(null);

    const win = timeframe === 'live' ? null : timeframeWindow(timeframe);
    fetchOpenData(openDomain, win?.from, win?.to)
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
  }, [openDomain, timeframe, openRetryTick]);

  // Real live PM2.5 average from lastSeenByDomain.air_quality
  const airLatest = useMemo(() => {
    const all = Object.values(live.lastSeenByDomain.air_quality);
    if (selectedLocation === 'all') return all;
    return all.filter((r) => placeIdOf(r.device_id) === selectedLocation);
  }, [live.lastSeenByDomain.air_quality, selectedLocation]);

  const liveAir = useMemo(() => airNow(airLatest, now), [airLatest, now]);
  const measuredCount = useMemo(() => SDG11.filter((i) => i.support === 'partly').length, []);

  // Filter Citizen Reports & Open Data when a single district is selected
  const visibleReports = useMemo(() => {
    if (!reports) return null;
    if (selectedLocation === 'all') return reports;
    return reports.filter((r) => nearestPlaceId(r.lat, r.lon) === selectedLocation);
  }, [reports, selectedLocation]);

  const filteredOpenRows = useMemo(() => {
    if (selectedLocation === 'all') return openRows;
    const placeName = ACCRA_PLACES[selectedLocation].name.toLowerCase();
    return openRows.filter(
      (row) =>
        row.neighbourhood.toLowerCase() === placeName ||
        row.neighbourhood.toLowerCase().replace(/\s+/g, '-') === selectedLocation,
    );
  }, [openRows, selectedLocation]);

  const previewOpenRows = useMemo(() => [...filteredOpenRows].reverse().slice(0, 12), [filteredOpenRows]);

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

  function handleExportMonthlyReport() {
    const payload = {
      report: 'SmartCity Accra — Monthly report for AMA (Makola pilot)',
      generated_at: new Date().toISOString(),
      timeframe,
      district: selectedLocation === 'all' ? 'All districts' : ACCRA_PLACES[selectedLocation].label,
      pm25_snapshot: liveAir
        ? {
            mean_ug_m3: liveAir.mean,
            monitors_reporting: liveAir.monitors,
            who_annual_guideline_ug_m3: WHO_ANNUAL_PM25,
          }
        : null,
      sdg11: {
        measured_partly: measuredCount,
        total_indicators: SDG11.length,
        real_data_history_months: 13,
        real_data_station: 'Madina station only',
        indicators: SDG11,
        to_close_gaps: GAP_STEPS,
      },
      open_data: {
        license: 'CC BY 4.0',
        domain: openDomain,
        row_count: filteredOpenRows.length,
        rows: filteredOpenRows.slice(0, 100),
      },
      citizen_reports:
        visibleReports !== null
          ? {
              unlocked: true,
              count: visibleReports.length,
              reports: visibleReports.map((r) => ({
                id: r.id,
                category: r.category,
                received_at: r.received_at,
                lat: r.lat,
                lon: r.lon,
                description: r.description,
              })),
            }
          : { unlocked: false },
    };
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJson(`smartcity-accra-sdg11-report-${stamp}.json`, payload);
  }

  const pm25CardLabel =
    selectedLocation === 'all'
      ? 'PM2.5 now, city average'
      : `PM2.5 now, ${ACCRA_PLACES[selectedLocation].name}`;

  return (
    <div className="ed-page" aria-label="Reports and SDG 11">
      <style>{REPORTS_SDG_SCOPED_CSS}</style>

      {/* Header bar */}
      <header className="ed-page-head">
        <div>
          <p className="ed-crumb">Operations / Reports &amp; SDG 11</p>
          <h1 className="ed-title">Reports &amp; SDG 11</h1>
          <p className="ed-sub">Monthly report for AMA · Makola pilot</p>
        </div>

        <div className="ed-head-controls">
          <div className="ed-seg" role="group" aria-label="Timeframe">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                className={`ed-seg-btn${timeframe === tf.id ? ' active' : ''}`}
                aria-pressed={timeframe === tf.id}
                onClick={() => setTimeframe(tf.id)}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <label className="ed-select-wrap" aria-label="Filter by district">
            <MapFoldIcon />
            <select
              className="ed-select"
              value={selectedLocation}
              onChange={(e) => onSelectLocation(e.target.value as SelectedLocation)}
            >
              <option value="all">All districts</option>
              {PLACE_IDS.map((id) => (
                <option key={id} value={id}>
                  {ACCRA_PLACES[id].name}
                </option>
              ))}
            </select>
            <ChevronDownIcon />
          </label>

          <button type="button" className="ed-btn-dark" onClick={handleExportMonthlyReport}>
            <DownloadIcon />
            <span>Export report</span>
          </button>
        </div>
      </header>

      {/* Row 1 — 3 KPI Summary Cards */}
      <section className="ed-kpi-grid-3" aria-label="Monthly report summary">
        <article className="ed-card ed-kpi-card">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <span className="ed-kpi-label">{pm25CardLabel}</span>
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 600,
                padding: '2px 9px',
                borderRadius: '999px',
                background: 'color-mix(in srgb, var(--ink) 7%, transparent)',
                color: 'var(--ink-muted)',
              }}
            >
              Snapshot
            </span>
          </div>
          <div className="ed-kpi-figure">
            <strong className="ed-kpi-num" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {liveAir ? liveAir.mean.toFixed(1) : '—'}
            </strong>
            <span className="ed-kpi-unit">µg/m³</span>
          </div>
          <p
            className={`ed-kpi-foot${liveAir ? ' sdg-kpi-red' : ''}`}
            style={{ fontWeight: 500, color: liveAir ? undefined : 'var(--ink-muted)' }}
          >
            {liveAir
              ? `${liveAir.monitors} ${liveAir.monitors === 1 ? 'monitor' : 'monitors'} · WHO yearly guideline is ${WHO_ANNUAL_PM25}`
              : 'No air monitors reporting'}
          </p>
        </article>

        <article className="ed-card ed-kpi-card">
          <span className="ed-kpi-label">Indicators measured</span>
          <div className="ed-kpi-figure">
            <strong className="ed-kpi-num" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {measuredCount}
            </strong>
            <span className="ed-kpi-unit">of {SDG11.length}</span>
          </div>
          <p className="ed-kpi-foot sdg-kpi-amber" style={{ fontWeight: 500 }}>
            {measuredCount === 2 ? 'Both partly' : `${measuredCount} partly`}
          </p>
        </article>

        <article className="ed-card ed-kpi-card">
          <span className="ed-kpi-label">Real data history</span>
          <div className="ed-kpi-figure">
            <strong className="ed-kpi-num" style={{ fontVariantNumeric: 'tabular-nums' }}>
              13
            </strong>
            <span className="ed-kpi-unit">months</span>
          </div>
          <p className="ed-kpi-foot sdg-kpi-teal" style={{ fontWeight: 500 }}>
            Madina station only
          </p>
        </article>
      </section>

      {/* Row 2 — SDG 11 Coverage (64%) + To close the gaps (36%) */}
      <section className="ed-split-64" aria-label="SDG 11 coverage and gap closure plan">
        <article className="ed-card">
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
              marginBottom: '8px',
            }}
          >
            <div>
              <h2 className="ed-card-title">SDG 11: what our data can and can&rsquo;t show</h2>
              <p className="ed-card-sub">Coverage for the AMA&rsquo;s monthly report</p>
            </div>
            <button type="button" className="ed-btn-dark" onClick={() => window.print()}>
              <DownloadIcon />
              <span>Export PDF</span>
            </button>
          </div>

          <ul
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {SDG11.map((ind, index) => {
              const isPartly = ind.support === 'partly';
              return (
                <li
                  key={ind.code}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: '16px',
                    padding: '15px 0',
                    borderTop:
                      index === 0
                        ? 'none'
                        : '1px solid color-mix(in srgb, var(--border) 24%, transparent)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <h3
                      style={{
                        margin: 0,
                        fontSize: '0.88rem',
                        fontWeight: 600,
                        color: 'var(--ink)',
                        lineHeight: 1.35,
                      }}
                    >
                      {ind.code} {ind.name}
                    </h3>
                    <p
                      style={{
                        margin: '4px 0 0',
                        fontSize: '0.8rem',
                        color: 'var(--ink-muted)',
                        lineHeight: 1.5,
                      }}
                    >
                      {ind.why}
                    </p>
                  </div>

                  <span
                    className={isPartly ? 'sdg-pill-partly' : 'sdg-pill-no'}
                    style={{
                      flexShrink: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        background: isPartly ? '#ea580c' : 'currentColor',
                        opacity: isPartly ? 1 : 0.65,
                      }}
                    />
                    {isPartly ? 'Partly' : 'Can’t measure'}
                  </span>
                </li>
              );
            })}
          </ul>
        </article>

        <article className="ed-card">
          <div style={{ marginBottom: '16px' }}>
            <h2 className="ed-card-title">To close the gaps</h2>
            <p className="ed-card-sub">What would move an indicator to Measured</p>
          </div>

          <ol
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
          >
            {GAP_STEPS.map((step) => (
              <li
                key={step.n}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '12px',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    flexShrink: 0,
                    width: '24px',
                    height: '24px',
                    borderRadius: '50%',
                    background: '#0f766e',
                    color: '#ffffff',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: '1px',
                  }}
                >
                  {step.n}
                </span>
                <div style={{ minWidth: 0 }}>
                  <p
                    style={{
                      margin: 0,
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      color: 'var(--ink)',
                      lineHeight: 1.35,
                    }}
                  >
                    {step.title}
                  </p>
                  <p
                    style={{
                      margin: '3px 0 0',
                      fontSize: '0.78rem',
                      color: 'var(--ink-muted)',
                      lineHeight: 1.48,
                    }}
                  >
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </article>
      </section>

      {/* Row 3 — Real Live Data Panels: Citizen Reports (50%) + Open Data Portal (50%) */}
      <section className="ed-split-50" aria-label="Citizen reports and public open data">
        {/* Left: Citizen Reports (GET /reports) */}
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

        {/* Right: Open Data Portal (CC BY 4.0) */}
        <article className="ed-card" aria-label="Open data portal">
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
              <h2 className="ed-card-title">Open data portal (CC BY 4.0)</h2>
              <p className="ed-card-sub">
                Completed hourly neighbourhood aggregates · zero device IDs or PII
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="ed-btn-dark"
                disabled={openLoading || filteredOpenRows.length === 0}
                onClick={() =>
                  downloadJson(`smartcity-accra-${openDomain}-open-data.json`, filteredOpenRows)
                }
                style={{ height: '30px', fontSize: '0.74rem', padding: '0 11px' }}
              >
                <DownloadIcon />
                <span>Download JSON</span>
              </button>
              <a
                href={`${API_URL}/open-data`}
                target="_blank"
                rel="noopener noreferrer"
                className="ed-btn-outline"
                style={{ height: '30px', fontSize: '0.74rem', padding: '0 11px' }}
              >
                /open-data ↗
              </a>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexWrap: 'wrap',
              marginBottom: '12px',
            }}
          >
            <div className="ed-seg" role="tablist" aria-label="Open data domain">
              {OPEN_DOMAINS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  role="tab"
                  className={`ed-seg-btn${openDomain === d.id ? ' active' : ''}`}
                  aria-selected={openDomain === d.id}
                  onClick={() => setOpenDomain(d.id)}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
              {filteredOpenRows.length} completed hour{filteredOpenRows.length === 1 ? '' : 's'}
            </span>
          </div>

          {openLoading && (
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
              Loading public {DOMAINS[openDomain].tab.toLowerCase()} hourly dataset…
            </p>
          )}

          {openError && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'var(--warn-bg)',
                color: 'var(--warn)',
                fontSize: '0.8rem',
              }}
            >
              <div>
                <strong>Could not load open data for {DOMAINS[openDomain].tab}</strong>
                <div style={{ opacity: 0.85, marginTop: '2px' }}>{openError}</div>
              </div>
              <button
                type="button"
                className="ed-btn-outline"
                onClick={() => setOpenRetryTick((n) => n + 1)}
                style={{ height: '28px', fontSize: '0.74rem', padding: '0 10px' }}
              >
                Retry
              </button>
            </div>
          )}

          {!openLoading && !openError && previewOpenRows.length === 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-start' }}>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                {openRows.length === 0
                  ? `No completed open-data hours available in this window for ${DOMAINS[openDomain].tab.toLowerCase()}.`
                  : `No open-data rows for ${selectedLocation !== 'all' ? ACCRA_PLACES[selectedLocation].name : 'this district'} (${openRows.length} in other districts).`}
              </p>
              {openRows.length > 0 && selectedLocation !== 'all' && (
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
          )}

          {!openLoading && !openError && previewOpenRows.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Hour (GMT)</th>
                    <th>District</th>
                    <th>Avg ({DOMAINS[openDomain].unit})</th>
                    <th>Min – Max</th>
                    <th>Readings</th>
                  </tr>
                </thead>
                <tbody>
                  {previewOpenRows.map((row) => (
                    <tr key={`${row.neighbourhood}-${row.hour}`}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        {accraDateShort(row.hour)}
                      </td>
                      <td style={{ fontWeight: 600, fontSize: '0.8rem' }}>{row.neighbourhood}</td>
                      <td style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700, fontSize: '0.82rem' }}>
                        {Math.round(row.avg * 10) / 10}
                      </td>
                      <td
                        style={{
                          fontVariantNumeric: 'tabular-nums',
                          whiteSpace: 'nowrap',
                          fontSize: '0.78rem',
                          color: 'var(--ink-muted)',
                        }}
                      >
                        {Math.round(row.min * 10) / 10} – {Math.round(row.max * 10) / 10}
                      </td>
                      <td style={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.78rem' }}>{row.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      </section>
    </div>
  );
}
