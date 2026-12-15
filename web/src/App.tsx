// The AMA dashboard: theme toggle, Flood | Air | Bins tabs, the live chart, and an honest status line.
import { useEffect, useState } from 'react';
import { fetchOpenAlerts, fetchSeason, type Domain, type Season } from './api';
import { SkyToggle } from './SkyToggle';
import { DOMAINS, TAB_ORDER } from './domains';
import { SEASON_NAMES, chooseTab } from './season';
import { SeasonControl } from './SeasonControl';
import { FlagsPanel } from './FlagsPanel';
import { SdgPanel } from './SdgPanel';
import { FloodAlertBanner, useOpenFloodAlerts } from './FloodAlertBanner';
import { WeatherCorner, useWeather } from './WeatherCorner';
import { fetchWeather, rainExpected } from './weather';
import { DomainPanel } from './pages/DomainPanel';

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
