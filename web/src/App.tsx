// The AMA dashboard: theme toggle, Flood | Air | Bins tabs, the live chart, and an honest status line.
import { useEffect, useState } from 'react';
import { fetchOpenAlerts, fetchSeason, type Domain, type Reading, type Season } from './api';
import { LiveChart } from './LiveChart';
import { SkyToggle } from './SkyToggle';
import { DOMAINS, TAB_ORDER, TREND_TONE, accraTime, levelOf, sensorLabels, summarise, trendOf, type DomainInfo, type Trend } from './domains';
import { SEASON_NAMES, chooseTab } from './season';
import { SeasonControl } from './SeasonControl';
import { FlagsPanel } from './FlagsPanel';
import { SdgPanel } from './SdgPanel';
import { FloodAlertBanner, useOpenFloodAlerts } from './FloodAlertBanner';
import { WeatherCorner, useWeather } from './WeatherCorner';
import { fetchWeather, rainExpected } from './weather';
import { POLL_MS, useLiveReadings, type Mode } from './useLiveReadings';
import { ago, isStale } from './readings';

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
  const floodAlerts = useOpenFloodAlerts();
  const weather = useWeather();
  const [why, setWhy] = useState('');
  const [season, setSeason] = useState<Season>('auto');

  // Theme on <html>, so the whole page (not just one card) follows it.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('theme', theme);
    } catch {
      // not saved; the toggle still works for this visit
    }
  }, [theme]);

  // Choose the opening tab: open flood alert → admin's season → month (see season.ts). Runs at start and after an admin saves.
  function chooseOpeningTab(season?: Season) {
    const now = new Date();
    Promise.allSettled([fetchOpenAlerts(), season ? Promise.resolve(season) : fetchSeason(), fetchWeather()]).then(([alerts, setting, forecast]) => {
      const openAlerts = alerts.status === 'fulfilled' ? alerts.value : [];
      const current = setting.status === 'fulfilled' ? setting.value : 'auto';
      const w = forecast.status === 'fulfilled' ? forecast.value : null;
      const { tab: chosen, reason } = chooseTab(now, openAlerts, current, w !== null && rainExpected(w));
      setSeason(current);
      setTab(chosen);
      setWhy(
        reason === 'flood-alert' ? 'Opened on Flood: a flood alert is open'
          : reason === 'admin' ? `Opened on ${DOMAINS[chosen].tab}: season set to ${SEASON_NAMES[current]}`
          : reason === 'rain' ? 'Opened on Flood: rain expected in the next 24 h'
            : `Opened on ${DOMAINS[chosen].tab} for the season`,
      );
    });
  }

  useEffect(() => chooseOpeningTab(), []);

  return (
    <main className="dashboard">
      <header className="row between">
        <div>
          <h1 className="page-title">Accra live readings</h1>
          <p className="page-sub">AMA officials · Makola pilot</p>
        </div>
        <div className="header-tools">
          <WeatherCorner weather={weather} />
          <FlagsPanel />
          <SdgPanel />
          <SeasonControl season={season} onSaved={(s) => chooseOpeningTab(s)} />
          <SkyToggle dark={theme === 'dark'} onToggle={() => setTheme(theme === 'light' ? 'dark' : 'light')} />
        </div>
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

      {tab && tab !== 'flood' && (
        <FloodAlertBanner
          alerts={floodAlerts}
          onView={() => {
            setTab('flood');
            setWhy('Opened on Flood: a flood alert is open');
          }}
        />
      )}

      {tab ? <DomainPanel key={tab} domain={tab} why={why} /> : <p className="muted">Loading…</p>}
    </main>
  );
}

// The sensors as a quiet list, worst first, one line each: place, latest value, level icon, trend arrow.
// The words for the icon and arrow are in the hover text and read out by screen readers.
// Clicking a row makes it the bold line in the chart.
interface Row {
  id: string;
  readings: Reading[]; // last hour
  newest: Reading; // newest reading, however old
  stale: boolean; // no reading for more than 3 minutes
}

// Every sensor we know about: reporting ones worst first, then the silent (stale) ones.
function buildRows(byDevice: Record<string, Reading[]>, lastSeen: Record<string, Reading>, now: number): Row[] {
  const ids = [...new Set([...Object.keys(lastSeen), ...Object.keys(byDevice)])];
  const rows: Row[] = [];
  for (const id of ids) {
    const readings = byDevice[id] ?? [];
    const newest = readings[readings.length - 1] ?? lastSeen[id];
    if (newest) rows.push({ id, readings, newest, stale: isStale(newest, now) });
  }
  const byValue = (a: Row, b: Row) => b.newest.value - a.newest.value;
  return [...rows.filter((r) => !r.stale).sort(byValue), ...rows.filter((r) => r.stale).sort(byValue)];
}

function SensorList({ info, rows, selected, onSelect, now }: {
  info: DomainInfo; rows: Row[]; selected: string | null; onSelect: (id: string) => void; now: number;
}) {
  if (rows.length === 0) return null;
  const labels = sensorLabels(info, rows.map((r) => r.id));
  return (
    <div className="sensor-box">
    <p className="list-head" aria-hidden="true"><span>Latest</span><span>{info.unit}</span></p>
    <p className="legend" aria-hidden="true">
      <span className="level-normal">{info.levelWords.normal}</span> · <span className="level-watch">{info.levelWords.watch}</span> · <span className="level-danger">{info.levelWords.danger}</span>
      <span className="legend-trend">↑ worse · → steady · ↓ better</span>
    </p>
    <ul className="sensor-list" aria-label={`${info.sensor[1]}, worst first, in ${info.unit}. Pick one to show it in the chart.`}>
      {rows.map(({ id, readings, newest, stale }) => {
        const level = levelOf(info, newest.value);
        const trend = stale ? null : trendOf(info, readings);
        const words = stale
          ? `Last reading ${ago(newest.ts, now)} ago: ${newest.value} ${info.unit}. No new data: the sensor or its connection may be down.`
          : `${newest.value} ${info.unit}, ${info.levelWords[level]}${trend ? `, ${info.trendWords[trend].toLowerCase()}` : ''}`;
        return (
          <li key={id}>
            <button type="button" className={`sensor-row${id === selected ? ' selected' : ''}${stale ? ' stale' : ''}`} aria-pressed={id === selected}
              onClick={() => onSelect(id)} title={words}>
              <span className="sensor-name">
                {labels[id]}
                {stale && <span className="stale-note">{ago(newest.ts, now)} ago</span>}
              </span>
              <span className={`sensor-value level-${stale ? 'stale' : level}`}>{newest.value}</span>
              <i className={`ico ${stale ? 'i-clock level-stale' : `level-${level} ${level === 'normal' ? 'i-check' : 'i-alert'}`}`} aria-hidden="true" />
              <span className={`trend tone-${trend ? TREND_TONE[trend] : 'neutral'}`} aria-hidden="true">{trend ? TREND_ARROW[trend] : ''}</span>
              <span className="sr-only">{words}</span>
            </button>
          </li>
        );
      })}
    </ul>
    </div>
  );
}

const TREND_ARROW: Record<Trend, string> = { rising: '↑', steady: '→', falling: '↓' };

// The plain-words answer to "is everything OK?". Silent sensors are said out loud, never hidden.
function Summary({ info, rows, now }: { info: DomainInfo; rows: Row[]; now: number }) {
  if (rows.length === 0) return null;
  const fresh = rows.filter((r) => !r.stale);
  const silent = rows.length - fresh.length;
  if (fresh.length === 0) {
    const newest = rows.reduce((a, b) => (Date.parse(b.newest.ts) > Date.parse(a.newest.ts) ? b : a)).newest;
    return (
      <p className="headline level-watch">
        <i className="ico i-clock" aria-hidden="true" />
        <span>No new readings for {ago(newest.ts, now)}. The values below are the last ones received; the {info.sensor[1]} or their connection may be down.</span>
      </p>
    );
  }
  const summary = summarise(info, Object.fromEntries(fresh.map((r) => [r.id, [r.newest]])));
  if (!summary) return null;
  const silentNote = silent > 0 ? ` ${silent} ${silent === 1 ? `${info.sensor[0]} is` : `${info.sensor[1]} are`} not reporting.` : '';
  return (
    <p className={`headline level-${summary.level}`}>
      <i className={`ico ${summary.level === 'normal' ? 'i-check' : 'i-alert'}`} aria-hidden="true" />
      <span>{summary.text}{silentNote}</span>
    </p>
  );
}

// Re-render every 30 s so "stale" and "4 min ago" stay true even when no new data arrives.
function useNow(everyMs = 30000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

function DomainPanel({ domain, why }: { domain: Domain; why: string }) {
  const info = DOMAINS[domain];
  const { byDevice, lastSeen, updatedAt, mode, error } = useLiveReadings(domain);
  const now = useNow();
  const rows = buildRows(byDevice, lastSeen, now);
  const [picked, setPicked] = useState<string | null>(null);
  // Until someone picks a sensor, show the worst one that has data in the last hour.
  const selected = picked && byDevice[picked]?.length ? picked : (rows.find((r) => r.readings.length > 0)?.id ?? null);
  const nothingRecent = rows.length > 0 && rows.every((r) => r.readings.length === 0);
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

      <Summary info={info} rows={rows} now={now} />
      <div className="panel-body">
        <SensorList info={info} rows={rows} selected={selected} onSelect={setPicked} now={now} />
        {nothingRecent ? <StalePlot rows={rows} now={now} /> : <LiveChart info={info} byDevice={byDevice} selected={selected} />}
      </div>

      <footer className="panel-foot">
        <span>{[updatedAt && !offline ? `Updated ${accraTime(updatedAt).slice(0, 5)}` : '', why].filter(Boolean).join(' · ')}</span>
        <details className="how">
          <summary>How to read</summary>
          <p>
            The list shows each {info.sensor[0]}, worst first; click one to show it as the bold line. Grey lines are the
            other {info.sensor[1]}. Lines are 5-minute averages. ↑ getting worse, ↓ getting better. {info.howToRead}
          </p>
        </details>
      </footer>
    </section>
  );
}

// When no sensor has reported for an hour: say so, and when the last reading was, instead of an empty chart.
function StalePlot({ rows, now }: { rows: Row[]; now: number }) {
  const newest = rows.reduce((a, b) => (Date.parse(b.newest.ts) > Date.parse(a.newest.ts) ? b : a)).newest;
  const when = new Date(newest.ts).toLocaleString('en-GB', { timeZone: 'Africa/Accra', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <div className="plot empty-plot stale-plot">
      <i className="ico lg i-clock" aria-hidden="true" />
      <p><strong>No readings in the last hour.</strong></p>
      <p>Last reading {when} (Accra), {ago(newest.ts, now)} ago.</p>
    </div>
  );
}

// How new readings are reaching the page, in words, so officials know how fresh the chart is.
function StatusBadge({ mode, offline }: { mode: Mode; offline: boolean }) {
  if (offline) return <span className="badge danger">Offline</span>;
  if (mode === 'push') return <span className="badge live" title="Readings appear the moment sensors send them">Live, instant</span>;
  if (mode === 'polling') return <span className="badge warn" title="The live connection is down; checking the API instead">Live, every {POLL_MS / 1000} s (backup)</span>;
  return <span className="badge stale">Connecting…</span>;
}
