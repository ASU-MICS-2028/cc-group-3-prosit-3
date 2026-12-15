// Top header bar:
// - On Overview & Live map: floating frosted Location Pill + map layer chips + live status/weather/theme.
// - On Detail & Operations pages (#3–#10): clean editorial top bar matching the AMA redesign with working
//   ⌘K quick-search (districts, sensors, pages), live Open-Meteo weather + rain-likely pill, alert bell,
//   and theme toggle.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ACCRA_PLACES,
  PLACE_IDS,
  locationLabel,
  placeIdOf,
  type AccraPlaceId,
  type SelectedLocation,
} from '../accraPlaces';
import { accraTime, DOMAINS, placeOf } from '../domains';
import { SEASON_NAMES, seasonOfMonth } from '../season';
import { SkyToggle } from '../SkyToggle';
import { useDismiss } from '../useDismiss';
import { POLL_MS, type Mode } from '../useLiveReadings';
import { SKY_WORDS, rainLikely, whenLabel, type Weather } from '../weather';
import { NAV_ITEMS, type AllDomainsLive, type MapLayer, type NavView } from './nav';
import type { Season } from '../api';

export interface TopBarProps {
  sidebarExpanded: boolean;
  activeView: NavView;
  selectedLocation: SelectedLocation;
  onSelectLocation: (loc: SelectedLocation) => void;
  onSelectView: (view: NavView) => void;
  weather: Weather | null;
  season: Season;
  live: AllDomainsLive;
  alertCount: number;
  mode: Mode;
  offline: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  activeLayers: Set<MapLayer>;
  onToggleLayer: (layer: MapLayer) => void;
  why?: string;
}

const LAYER_LABELS: { id: MapLayer; label: string; dot: string }[] = [
  { id: 'air_quality', label: 'Air PM2.5', dot: '#ef4444' },
  { id: 'flood', label: 'Drains', dot: '#0ea5e9' },
  { id: 'waste', label: 'Bins', dot: '#22c55e' },
  { id: 'route', label: 'Route', dot: '#0d9488' },
  { id: 'districts', label: 'Districts', dot: '#8b5cf6' },
  { id: 'buildings', label: '3D', dot: '#64748b' },
  { id: 'reports', label: 'Reports', dot: '#e11d48' },
];

interface SearchEntry {
  key: string;
  kind: 'District' | 'Sensor' | 'Page';
  title: string;
  subtitle: string;
  searchText: string;
  action: () => void;
}

export function TopBar({
  sidebarExpanded,
  activeView,
  selectedLocation,
  onSelectLocation,
  onSelectView,
  weather,
  season,
  live,
  alertCount,
  mode,
  offline,
  theme,
  onToggleTheme,
  activeLayers,
  onToggleLayer,
  why,
}: TopBarProps) {
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const locRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useDismiss(locRef, open, () => setOpen(false));
  useDismiss(searchRef, searchOpen, () => setSearchOpen(false));

  const isEditorial = activeView !== 'overview' && activeView !== 'map';

  // Global ⌘K / Ctrl+K shortcut focuses the editorial search input
  useEffect(() => {
    if (!isEditorial) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isEditorial]);

  const timeStr = accraTime(new Date()).slice(0, 5);
  const effectiveSeason =
    season === 'auto' ? seasonOfMonth(new Date().getUTCMonth() + 1) : season;
  const seasonLabel = SEASON_NAMES[effectiveSeason];

  const statusLabel = offline
    ? 'Offline'
    : mode === 'push'
      ? 'Live, instant'
      : mode === 'polling'
        ? `Live, ${POLL_MS / 1000}s backup`
        : 'Connecting…';
  const statusClass = offline ? 'danger' : mode === 'push' ? 'live' : mode === 'polling' ? 'warn' : 'stale';

  const searchEntries = useMemo<SearchEntry[]>(() => {
    const entries: SearchEntry[] = [];

    // 1. Districts
    entries.push({
      key: 'loc-all',
      kind: 'District',
      title: 'All Accra districts',
      subtitle: 'Show all 12 sensors across 6 neighbourhoods',
      searchText: 'all accra districts overview reset filter',
      action: () => onSelectLocation('all'),
    });
    for (const id of PLACE_IDS) {
      const p = ACCRA_PLACES[id];
      entries.push({
        key: `loc-${id}`,
        kind: 'District',
        title: p.label,
        subtitle: p.note,
        searchText: `${p.label} ${p.note} ${id}`,
        action: () => onSelectLocation(id),
      });
    }

    // 2. Live sensors across all 3 domains
    for (const domain of ['air_quality', 'flood', 'waste'] as const) {
      const domainSpec = DOMAINS[domain];
      const readings = Object.values(live.lastSeenByDomain[domain]);
      for (const r of readings) {
        const placeId = placeIdOf(r.device_id);
        const label = placeOf(r.device_id);
        const targetView: NavView =
          domain === 'air_quality' ? 'air_quality' : domain === 'flood' ? 'flood' : 'waste';
        entries.push({
          key: `dev-${r.device_id}`,
          kind: 'Sensor',
          title: `${label} (${r.device_id})`,
          subtitle: `${domainSpec.tab} · ${r.value.toFixed(1)} ${domainSpec.unit}`,
          searchText: `${label} ${r.device_id} ${domainSpec.tab} ${domain} ${placeId ?? ''}`,
          action: () => {
            if (placeId) onSelectLocation(placeId as AccraPlaceId);
            onSelectView(targetView);
          },
        });
      }
    }

    // 3. Views / Pages
    for (const item of NAV_ITEMS) {
      entries.push({
        key: `view-${item.id}`,
        kind: 'Page',
        title: item.label,
        subtitle: item.section === 'monitor' ? 'Monitor workspace' : 'Operations workspace',
        searchText: `${item.label} ${item.id} ${item.section}`,
        action: () => onSelectView(item.id),
      });
    }

    return entries;
  }, [live.lastSeenByDomain, onSelectLocation, onSelectView]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return searchEntries.slice(0, 8);
    return searchEntries
      .filter((entry) => entry.searchText.toLowerCase().includes(q))
      .slice(0, 10);
  }, [query, searchEntries]);

  if (isEditorial) {
    const rainDue = weather && rainLikely(weather) && weather.rainFrom;
    const rainText = rainDue
      ? `Rain likely ${whenLabel(weather.rainFrom!, new Date())} · ${weather.rainChance}%`
      : null;

    return (
      <header className={`ed-topbar${sidebarExpanded ? ' shifted' : ''}`}>
        <div className="ed-topbar-inner">
          {/* Left: working quick-jump search */}
          <div className="ed-search-wrap" ref={searchRef}>
            <div className="ed-search-box">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                ref={searchInputRef}
                type="search"
                className="ed-search-input"
                placeholder="Search districts, sensors, drains, bins…"
                aria-label="Search districts, sensors, drains, bins"
                value={query}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearchOpen(false);
                    searchInputRef.current?.blur();
                  } else if (e.key === 'Enter' && filteredEntries.length > 0) {
                    filteredEntries[0].action();
                    setQuery('');
                    setSearchOpen(false);
                  }
                }}
              />
              <kbd className="ed-kbd">⌘K</kbd>
            </div>

            {searchOpen && (
              <div className="ed-search-dropdown" role="listbox" aria-label="Quick navigation results">
                {filteredEntries.length === 0 ? (
                  <p className="ed-search-empty">No matching districts, sensors, or pages.</p>
                ) : (
                  filteredEntries.map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      role="option"
                      className="ed-search-item"
                      onClick={() => {
                        entry.action();
                        setQuery('');
                        setSearchOpen(false);
                      }}
                    >
                      <span className="ed-search-kind">{entry.kind}</span>
                      <span className="ed-search-text">
                        <strong>{entry.title}</strong>
                        <small>{entry.subtitle}</small>
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Right: weather pill, rain-likely pill, live dot, notification bell, theme toggle */}
          <div className="ed-topbar-right">
            {weather && (
              <div
                className="ed-top-pill ed-weather-pill"
                title={`Accra weather (Open-Meteo, CC BY 4.0) · ${timeStr} GMT`}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="4.2" fill="#f59e0b" />
                  <g stroke="#f59e0b" strokeWidth="1.8" strokeLinecap="round">
                    <line x1="12" y1="2.5" x2="12" y2="5" />
                    <line x1="12" y1="19" x2="12" y2="21.5" />
                    <line x1="2.5" y1="12" x2="5" y2="12" />
                    <line x1="19" y1="12" x2="21.5" y2="12" />
                    <line x1="5.3" y1="5.3" x2="7.1" y2="7.1" />
                    <line x1="16.9" y1="16.9" x2="18.7" y2="18.7" />
                    <line x1="18.7" y1="5.3" x2="16.9" y2="7.1" />
                    <line x1="7.1" y1="16.9" x2="5.3" y2="18.7" />
                  </g>
                </svg>
                <strong>{weather.tempC}°</strong>
                <span className="ed-weather-meta">
                  {SKY_WORDS[weather.sky]} · {seasonLabel}
                </span>
              </div>
            )}

            {rainText ? (
              <button
                type="button"
                className="ed-top-pill ed-rain-pill"
                onClick={() => onSelectView('flood')}
                title="Open Flood & drains forecast"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M16 13v8" />
                  <path d="M8 13v8" />
                  <path d="M12 15v8" />
                  <path d="M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25" />
                </svg>
                <span>{rainText}</span>
              </button>
            ) : (
              <span className={`ed-top-pill ed-status-pill status-${statusClass}`} title="Live data connection status">
                <span className="status-dot" aria-hidden="true" />
                {statusLabel}
              </span>
            )}

            <button
              type="button"
              className="ed-icon-btn"
              onClick={() => onSelectView('alerts')}
              aria-label={alertCount > 0 ? `Alerts (${alertCount} active)` : 'Alerts'}
              title={alertCount > 0 ? `${alertCount} open alerts` : 'Alerts'}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {alertCount > 0 && <span className="ed-bell-dot" aria-hidden="true" />}
            </button>

            <div className="ed-theme-wrap">
              <SkyToggle dark={theme === 'dark'} onToggle={onToggleTheme} />
            </div>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className={`topbar-wrap${sidebarExpanded ? ' shifted' : ''}`}>
      <div className="topbar-left">
        {/* Location selector pill */}
        <div className="loc-wrap" ref={locRef}>
          <button
            type="button"
            className="glass-pill loc-btn"
            aria-expanded={open}
            aria-haspopup="listbox"
            onClick={() => setOpen((o) => !o)}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            <span className="loc-label">{locationLabel(selectedLocation)}</span>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`loc-chevron${open ? ' open' : ''}`}
              aria-hidden="true"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {open && (
            <div className="glass-pill loc-dropdown" role="listbox" aria-label="Accra monitoring location">
              <button
                type="button"
                role="option"
                aria-selected={selectedLocation === 'all'}
                className={`loc-option${selectedLocation === 'all' ? ' selected' : ''}`}
                onClick={() => {
                  onSelectLocation('all');
                  setOpen(false);
                }}
              >
                <strong>All Accra</strong>
                <small>All 12 sensors · 6 neighbourhoods</small>
              </button>
              {PLACE_IDS.map((id) => {
                const p = ACCRA_PLACES[id];
                return (
                  <button
                    key={id}
                    type="button"
                    role="option"
                    aria-selected={selectedLocation === id}
                    className={`loc-option${selectedLocation === id ? ' selected' : ''}`}
                    onClick={() => {
                      onSelectLocation(id);
                      setOpen(false);
                    }}
                  >
                    <strong>{p.label}</strong>
                    <small>{p.note}</small>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Interactive Map Layer Toggles on BOTH Overview and Live Map */}
        {(activeView === 'overview' || activeView === 'map') && (
          <div className="glass-pill layer-pills" role="group" aria-label="3D map layers">
            {LAYER_LABELS.map((l) => {
              const on = activeLayers.has(l.id);
              return (
                <button
                  key={l.id}
                  type="button"
                  className={`layer-chip${on ? ' active' : ''}`}
                  aria-pressed={on}
                  onClick={() => onToggleLayer(l.id)}
                >
                  <span
                    className="layer-dot"
                    style={{ background: l.dot, opacity: on ? 1 : 0.35 }}
                    aria-hidden="true"
                  />
                  {l.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right pill: live status + real Accra weather + theme toggle */}
      <div className="topbar-right">
        <span className={`glass-pill status-pill status-${statusClass}`} title="Live data connection status">
          <span className="status-dot" aria-hidden="true" />
          {statusLabel}
        </span>

        {weather && (
          <div
            className="glass-pill weather-pill"
            title={`Accra weather (Open-Meteo, CC BY 4.0): ${SKY_WORDS[weather.sky]}${weather.rainFrom && rainLikely(weather) ? `, rain from ${whenLabel(weather.rainFrom, new Date())}` : ''}`}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="9.5" cy="9.5" r="3.5" fill="#fbbf24" />
              <path d="M17.5 18H8a4 4 0 0 1-.4-7.98A5 5 0 0 1 17.2 11a3.5 3.5 0 0 1 .3 7z" fill="#38bdf8" />
            </svg>
            <span>{weather.tempC}°C · {timeStr} GMT</span>
          </div>
        )}

        <div className="glass-pill theme-pill-wrap">
          <SkyToggle dark={theme === 'dark'} onToggle={onToggleTheme} />
        </div>
      </div>
    </header>
  );
}
