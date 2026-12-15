// Reports and SDG 11. Tab A: what residents reported (officials only). Tab B: what our data says about SDG 11, and the
// open data anyone may download (decisions 42 and 108).
import { useEffect, useRef, useState } from 'react';
import { OPEN_DATA_PAGE_URL, fetchLatest, fetchOpenData, fetchReports, openDataUrl, toCsv, type CitizenReport, type Domain, type HourlyAggregate } from '../api';
import { DOMAINS, TAB_ORDER } from '../domains';
import { SDG11, WHO_ANNUAL_PM25, airNow } from '../sdg';
import { TokenForm } from './TokenForm';
import { accraWhen, placeName } from './helpers';
import './pages.css';

type Tab = 'reports' | 'sdg';
const CATEGORY_WORDS: Record<CitizenReport['category'], string> = { flooding: 'Flooding', waste: 'Waste', air: 'Air', other: 'Other' };
const SUPPORT_WORDS = { partly: 'Partly', no: 'Can’t measure' } as const;

export function ReportsSdgPage({ onShowReports }: { onShowReports?: (reports: CitizenReport[] | null) => void }) {
  const [tab, setTab] = useState<Tab>('reports');
  return (
    <div className="page">
      <nav className="tabs" role="tablist" aria-label="Reports or SDG 11">
        <button type="button" role="tab" aria-selected={tab === 'reports'} onClick={() => setTab('reports')}>Citizen reports</button>
        <button type="button" role="tab" aria-selected={tab === 'sdg'} onClick={() => setTab('sdg')}>SDG 11 and open data</button>
      </nav>
      {tab === 'reports' ? <Reports onShowReports={onShowReports} /> : <><Sdg /><OpenData /></>}
    </div>
  );
}

function Reports({ onShowReports }: { onShowReports?: (reports: CitizenReport[] | null) => void }) {
  const [reports, setReports] = useState<CitizenReport[] | null>(null);
  const [onMap, setOnMap] = useState(false);

  // Reports are personal data (docs/privacy.md): take them off the map when this tab closes. A ref, so a new
  // callback from the shell on each render doesn't clear the map every time.
  const show = useRef(onShowReports);
  show.current = onShowReports;
  useEffect(() => () => show.current?.(null), []);

  function lock() {
    setReports(null);
    setOnMap(false);
    onShowReports?.(null);
  }

  return (
    <section className="glass page-card" aria-label="Citizen reports">
      <div className="card-head">
        <h2 className="card-title">What residents reported</h2>
        {reports && (
          <div className="page-controls">
            {onShowReports && (
              <label><input type="checkbox" checked={onMap} onChange={(e) => { setOnMap(e.target.checked); onShowReports(e.target.checked ? reports : null); }} /> Show on map</label>
            )}
            <button type="button" className="btn ghost small" onClick={lock}>Lock</button>
          </div>
        )}
      </div>
      {reports === null ? <TokenForm what="reports" onUnlock={async (t) => setReports(await fetchReports(t))} />
        : reports.length === 0 ? <p className="season-hint">No reports yet.</p>
        : (
          <table className="page-table">
            <thead><tr><th scope="col">Received (Accra)</th><th scope="col">Category</th><th scope="col">What they said</th><th scope="col">Where</th><th scope="col">Photo</th></tr></thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td>{accraWhen(r.received_at)}</td>
                  <td>{CATEGORY_WORDS[r.category]}</td>
                  <td>{r.description}</td>
                  <td>{r.lat.toFixed(4)}, {r.lon.toFixed(4)}</td>
                  <td>{r.photo_url?.startsWith('https://') ? <a href={r.photo_url} target="_blank" rel="noopener noreferrer">Open</a> : 'None'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      <p className="season-hint">A report's place and words can identify the person who sent it, so only AMA staff may read them (Data Protection Act, 2012).</p>
    </section>
  );
}

function Sdg() {
  const [air, setAir] = useState<ReturnType<typeof airNow> | 'error' | undefined>(undefined);
  useEffect(() => {
    fetchLatest('air_quality').then((r) => setAir(airNow(r, Date.now())), () => setAir('error'));
  }, []);
  return (
    <section className="glass page-card" aria-label="SDG 11">
      <h2 className="card-title">SDG 11: what our data can and can&rsquo;t show</h2>
      <p className="season-hint">
        {air === undefined ? 'Loading today’s air…'
          : air === 'error' ? 'Couldn’t load today’s air.'
          : air === null ? 'No air monitor is reporting right now.'
          : `Air right now: ${air.mean} µg/m³ on average across ${air.monitors} monitors, against the WHO yearly guideline of ${WHO_ANNUAL_PM25}. A snapshot, not the yearly average.`}
      </p>
      <ul className="page-list">
        {SDG11.map((i) => (
          <li key={i.code}>
            <div>
              <p><strong>{i.code}</strong> {i.name} · <span className={`sdg-${i.support}`}>{SUPPORT_WORDS[i.support]}</span></p>
              <p className="season-hint">{i.why}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OpenData() {
  const [domain, setDomain] = useState<Domain>('air_quality');
  const [rows, setRows] = useState<HourlyAggregate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [csvUrl, setCsvUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    fetchOpenData(domain).then((r) => !cancelled && setRows(r), (e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [domain]);

  // The CSV is made in the browser from the same rows; free the old file when the rows change.
  useEffect(() => {
    if (!rows) return setCsvUrl(null);
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }));
    setCsvUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [rows]);

  const unit = DOMAINS[domain].unit;
  return (
    <section className="glass page-card" aria-label="Open data">
      <div className="card-head">
        <h2 className="card-title">Open data</h2>
        <div className="page-controls">
          <label>Data{' '}
            <select value={domain} onChange={(e) => setDomain(e.target.value as Domain)}>
              {TAB_ORDER.map((d) => <option key={d} value={d}>{DOMAINS[d].title}</option>)}
            </select>
          </label>
          <a className="btn ghost small" href={openDataUrl(domain)} target="_blank" rel="noopener noreferrer">Download JSON</a>
          {csvUrl && <a className="btn ghost small" href={csvUrl} download={`smartcity-accra-${domain}.csv`}>Download CSV</a>}
        </div>
      </div>
      {error ? <p className="season-error" role="alert">Couldn't load open data: {error}</p>
        : rows === null ? <p className="muted">Loading…</p>
        : rows.length === 0 ? <p className="season-hint">No completed hours in the last 7 days.</p>
        : (
          <>
            <p className="season-hint">The first 10 of {rows.length} hours (last 7 days).</p>
            <table className="page-table">
              <thead><tr><th scope="col">Hour (Accra)</th><th scope="col">Neighbourhood</th><th scope="col">Average ({unit})</th><th scope="col">Min</th><th scope="col">Max</th><th scope="col">Readings</th><th scope="col">Source</th></tr></thead>
              <tbody>
                {rows.slice(0, 10).map((r) => (
                  <tr key={`${r.hour}-${r.neighbourhood}`}>
                    <td>{accraWhen(r.hour)}</td>
                    <td>{placeName(r.neighbourhood)}</td>
                    <td>{r.avg.toFixed(1)}</td>
                    <td>{r.min.toFixed(1)}</td>
                    <td>{r.max.toFixed(1)}</td>
                    <td>{r.count}</td>
                    <td>{(r.sources ?? []).join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      <p className="season-hint">
        Completed hours per neighbourhood, CC BY 4.0. Hours with too few readings are left out. Readings marked openaq come from OpenAQ: credit them to OpenAQ.{' '}
        <a href={OPEN_DATA_PAGE_URL} target="_blank" rel="noopener noreferrer">About the open data</a>
      </p>
    </section>
  );
}
