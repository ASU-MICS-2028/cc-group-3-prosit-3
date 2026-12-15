import { useMemo, useState } from 'react';
import { API_URL, AREAS, PREVIEW } from './config';
import { postFlag, postReport } from './data/api';
import { readStore, writeStore } from './data/store';
import type { CitizenReport } from './data/types';
import { useAreaDetail, useCity, useNow } from './data/useCity';
import { useOutbox } from './data/useOutbox';
import { airBand } from './logic/air';
import { readingsIn } from './logic/devices';
import { summarise } from './logic/summary';
import { ago, greeting, isStale } from './logic/time';
import { AboutScreen } from './screens/About';
import { AlertsScreen } from './screens/Alerts';
import { ExploreScreen, type ExploreTab } from './screens/Explore';
import { ReportScreen } from './screens/Report';
import { TodayScreen } from './screens/Today';
import { Chip } from './ui/bits';
import { Icon, type IconName } from './ui/Icon';
import { Sheet } from './ui/Sheet';

export type Tab = 'today' | 'explore' | 'alerts' | 'report';

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'today', label: 'Today', icon: 'home' },
  { id: 'explore', label: 'Explore', icon: 'compass' },
  { id: 'alerts', label: 'Alerts', icon: 'bell' },
  { id: 'report', label: 'Report', icon: 'megaphone' },
];

export interface FlagPayload {
  alertId: string;
  comment: string;
}

const sendFlag = (f: FlagPayload) => postFlag(f.alertId, f.comment);

export default function App() {
  const [area, setAreaState] = useState(() => {
    const saved = readStore<string>('area');
    return AREAS.some((a) => a.id === saved) ? (saved as string) : 'asylum-down';
  });
  const [tab, setTab] = useState<Tab>('today');
  const [exploreTab, setExploreTab] = useState<ExploreTab>('air');
  const [picking, setPicking] = useState(false);
  const [about, setAbout] = useState(false);
  const now = useNow();
  const { city, loading, refresh } = useCity();
  const detail = useAreaDetail(area, city, now);
  const reports = useOutbox<CitizenReport>('reports', postReport);
  const flags = useOutbox<FlagPayload>('flags', sendFlag);

  const summary = useMemo(() => (city ? summarise(area, city, now) : null), [area, city, now]);
  const alertCount = summary ? summary.alerts.length + summary.advisories.length : 0;

  function setArea(id: string) {
    setAreaState(id);
    writeStore('area', id);
    setPicking(false);
  }

  function go(next: Tab, explore?: ExploreTab) {
    if (explore) setExploreTab(explore);
    setTab(next);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="app">
      <header className="top">
        <div className="top-row">
          <div>
            <p className="top-hello">{greeting(now)}</p>
            <button
              type="button"
              className="area-btn"
              onClick={() => setPicking(true)}
              aria-haspopup="dialog"
            >
              <Icon name="pin" size={18} />
              <span>{summary?.name ?? 'Choose your area'}</span>
              <Icon name="down" size={18} />
            </button>
          </div>
          <div className="top-actions">
            {!PREVIEW && (
              <button
                type="button"
                className="icon-btn"
                onClick={refresh}
                disabled={loading}
                aria-label={loading ? 'Loading' : 'Refresh'}
              >
                <span className={loading ? 'spin' : ''}>
                  <Icon name="refresh" />
                </span>
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={() => setAbout(true)}
              aria-label="About this app"
            >
              <Icon name="info" />
            </button>
          </div>
        </div>
        {PREVIEW && (
          <p className="banner">
            Preview with real readings captured on 15 Dec at 04:19 GMT. Nothing you send here leaves this
            page.
          </p>
        )}
        {city?.source === 'saved' && (
          <p className="banner banner-warn" role="status">
            {city.error} {city.fetchedAt ? `Showing readings from ${ago(city.fetchedAt, now)}.` : ''}
          </p>
        )}
      </header>

      <main className="main" id="main">
        {!city || !summary ? (
          <p className="loading" role="status">
            Loading your area…
          </p>
        ) : tab === 'today' ? (
          <TodayScreen summary={summary} detail={detail} now={now} go={go} />
        ) : tab === 'explore' ? (
          <ExploreScreen
            tab={exploreTab}
            onTab={setExploreTab}
            summary={summary}
            city={city}
            detail={detail}
            now={now}
            onPickArea={setArea}
          />
        ) : tab === 'alerts' ? (
          <AlertsScreen summary={summary} city={city} now={now} flags={flags} />
        ) : (
          <ReportScreen area={area} areaName={summary.name} now={now} outbox={reports} />
        )}
      </main>

      <nav className="nav" aria-label="Main">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tab === t.id ? 'nav-item is-on' : 'nav-item'}
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => go(t.id)}
          >
            <span className="nav-icon">
              <Icon name={t.icon} />
              {t.id === 'alerts' && alertCount > 0 && (
                <span className="nav-badge" aria-label={`${alertCount} for your area`}>
                  {alertCount}
                </span>
              )}
            </span>
            <span className="nav-label">{t.label}</span>
          </button>
        ))}
      </nav>

      <Sheet title="Your area" open={picking} onClose={() => setPicking(false)}>
        <p className="muted">Readings and alerts follow the area you pick. It's kept on this phone only.</p>
        <ul className="area-list">
          {AREAS.map((a) => {
            const air = city ? readingsIn(city.readings, a.id, 'air_quality')[0] : undefined;
            return (
              <li key={a.id}>
                <button
                  type="button"
                  className={a.id === area ? 'area-row is-on' : 'area-row'}
                  aria-pressed={a.id === area}
                  onClick={() => setArea(a.id)}
                >
                  <span>
                    <strong>{a.name}</strong>
                    <span className="muted small">{a.about}</span>
                  </span>
                  {air && (
                    <Chip tone={isStale(air.ts, now) ? 'muted' : airBand(air.value).tone}>
                      Air {Math.round(air.value)}
                      {isStale(air.ts, now) ? ', old' : ''}
                    </Chip>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </Sheet>

      <Sheet title="About this app" open={about} onClose={() => setAbout(false)}>
        <AboutScreen city={city} now={now} apiUrl={API_URL} />
      </Sheet>
    </div>
  );
}
