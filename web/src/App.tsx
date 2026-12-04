// The AMA dashboard: theme toggle, Flood | Air | Bins tabs, the live chart, and an honest status line.
import { useEffect, useState, type CSSProperties } from 'react';
import { fetchOpenAlerts, type Domain, type Reading } from './api';
import { LiveChart, lineColour } from './LiveChart';
import { SkyToggle } from './SkyToggle';
import { DOMAINS, TAB_ORDER, accraTime, deviceLabel, type DomainInfo } from './domains';
import { defaultTab } from './season';
import { POLL_MS, useLiveReadings, type Mode } from './useLiveReadings';

type Theme = 'light' | 'dark';

function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem('theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // storage blocked (private window): fall through to the system setting
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function App() {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [tab, setTab] = useState<Domain | null>(null); // null until the default is chosen
  const [why, setWhy] = useState('');

  // Theme on <html>, so the whole page (not just one card) follows it.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('theme', theme);
    } catch {
      // not saved; the toggle still works for this visit
    }
  }, [theme]);

  // Choose the opening tab once: an open flood alert wins, otherwise the season (decision 23-live-chart-seasonal-default).
  useEffect(() => {
    const now = new Date();
    fetchOpenAlerts()
      .then((alerts) => {
        const chosen = defaultTab(now, alerts);
        const floodAlert = alerts.some((a) => a.domain === 'flood' && a.status === 'open');
        setTab(chosen);
        setWhy(floodAlert ? 'Opened on Flood because a flood alert is open.' : `Opened on ${DOMAINS[chosen].tab} for this time of year.`);
      })
      .catch(() => {
        const chosen = defaultTab(now, []);
        setTab(chosen);
        setWhy(`Opened on ${DOMAINS[chosen].tab} for this time of year (alerts could not be checked).`);
      });
  }, []);

  return (
    <main className="dashboard">
      <header className="row between">
        <div>
          <h1 className="page-title">Accra live readings</h1>
          <p className="page-sub">AMA officials · Makola pilot</p>
        </div>
        <SkyToggle dark={theme === 'dark'} onToggle={() => setTheme(theme === 'light' ? 'dark' : 'light')} />
      </header>

      <nav className="tabs" role="tablist" aria-label="Sensor type">
        {TAB_ORDER.map((domain) => (
          <button
            key={domain}
            type="button"
            role="tab"
            aria-selected={tab === domain}
            onClick={() => {
              setTab(domain);
              setWhy('');
            }}
          >
            {DOMAINS[domain].tab}
          </button>
        ))}
      </nav>

      {tab ? <DomainPanel domain={tab} why={why} /> : <p className="muted">Loading…</p>}
    </main>
  );
}

// The newest value from each sensor, large, so officials can read the situation before the chart.
function LatestValues({ info, byDevice }: { info: DomainInfo; byDevice: Record<string, Reading[]> }) {
  const devices = Object.keys(byDevice).sort().filter((id) => byDevice[id].length > 0);
  if (devices.length === 0) return null;
  return (
    <div className="latest">
      {devices.map((id, i) => {
        const newest = byDevice[id][byDevice[id].length - 1];
        const over = info.warningLine !== undefined && newest.value >= info.warningLine.value;
        return (
          <div key={id} className={`latest-item${over ? ' over' : ''}`} style={{ '--line': lineColour(i) } as CSSProperties}>
            <div className="latest-name">{deviceLabel(id)}</div>
            <div>
              <span className="latest-value">{newest.value}</span>
              <span className="latest-unit">{info.unit}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DomainPanel({ domain, why }: { domain: Domain; why: string }) {
  const info = DOMAINS[domain];
  const { byDevice, updatedAt, mode, error } = useLiveReadings(domain);
  const offline = error !== null && mode !== 'push'; // nothing new can reach the page

  return (
    <section className="glass chart" aria-live="polite">
      <div className="card-head">
        <h2 className="card-title">{info.title}</h2>
        <StatusBadge mode={mode} offline={offline} />
      </div>

      {error && mode === 'push' && (
        <div className="alert warn" role="status">
          <span aria-hidden="true">!</span>
          <div>
            <p className="title">Live readings are arriving, but the API is unreachable</p>
            <p className="when">Readings from before this page opened may be missing. Reason: {error}</p>
          </div>
        </div>
      )}

      {offline && (
        <div className="alert danger" role="alert">
          <span aria-hidden="true">!</span>
          <div>
            <p className="title">API unreachable, retrying every {POLL_MS / 1000} s</p>
            <p className="when">
              {updatedAt ? `Showing data from ${accraTime(updatedAt)} (Accra).` : 'No data loaded yet.'} Reason: {error}
            </p>
          </div>
        </div>
      )}

      <LatestValues info={info} byDevice={byDevice} />
      <LiveChart info={info} byDevice={byDevice} />

      <p className="summary">
        {why && `${why} `}
        {updatedAt && !offline && `Updated ${accraTime(updatedAt)} (Accra).`}
      </p>
    </section>
  );
}

// How new readings are reaching the page, in words, so officials know how fresh the chart is.
function StatusBadge({ mode, offline }: { mode: Mode; offline: boolean }) {
  if (offline) return <span className="badge danger">Offline</span>;
  if (mode === 'push') return <span className="badge live" title="Readings appear the moment sensors send them">Live, instant</span>;
  if (mode === 'polling') return <span className="badge warn" title="The live connection is down; checking the API instead">Live, every {POLL_MS / 1000} s (backup)</span>;
  return <span className="badge stale">Connecting…</span>;
}
