// Top floating header pills: left Accra neighbourhood selector, right live weather + MQTT status + theme toggle.
import { useRef, useState } from 'react';
import { ACCRA_PLACES, PLACE_IDS, locationLabel, type SelectedLocation } from '../accraPlaces';
import { accraTime } from '../domains';
import { SkyToggle } from '../SkyToggle';
import { useDismiss } from '../useDismiss';
import { POLL_MS, type Mode } from '../useLiveReadings';
import { SKY_WORDS, rainLikely, whenLabel, type Weather } from '../weather';
import type { MapLayer, NavView } from './nav';

export interface TopBarProps {
  sidebarExpanded: boolean;
  activeView: NavView;
  selectedLocation: SelectedLocation;
  onSelectLocation: (loc: SelectedLocation) => void;
  weather: Weather | null;
  mode: Mode;
  offline: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  activeLayers: Set<MapLayer>;
  onToggleLayer: (layer: MapLayer) => void;
  why?: string;
}

const LAYER_LABELS: { id: MapLayer; label: string }[] = [
  { id: 'air_quality', label: 'Air' },
  { id: 'flood', label: 'Flood' },
  { id: 'waste', label: 'Bins' },
  { id: 'route', label: 'Waste route' },
  { id: 'reports', label: 'Reports' },
];

export function TopBar({
  sidebarExpanded,
  activeView,
  selectedLocation,
  onSelectLocation,
  weather,
  mode,
  offline,
  theme,
  onToggleTheme,
  activeLayers,
  onToggleLayer,
  why,
}: TopBarProps) {
  const [open, setOpen] = useState(false);
  const locRef = useRef<HTMLDivElement>(null);
  useDismiss(locRef, open, () => setOpen(false));

  const timeStr = accraTime(new Date()).slice(0, 5);
  const statusLabel = offline
    ? 'Offline'
    : mode === 'push'
      ? 'Live, instant'
      : mode === 'polling'
        ? `Live, ${POLL_MS / 1000}s backup`
        : 'Connecting…';
  const statusClass = offline ? 'danger' : mode === 'push' ? 'live' : mode === 'polling' ? 'warn' : 'stale';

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

        {/* Map layer toggles on Live Map view */}
        {activeView === 'map' && (
          <div className="glass-pill layer-pills" role="group" aria-label="3D map layers">
            {LAYER_LABELS.map((l) => (
              <button
                key={l.id}
                type="button"
                className={`layer-chip${activeLayers.has(l.id) ? ' active' : ''}`}
                aria-pressed={activeLayers.has(l.id)}
                onClick={() => onToggleLayer(l.id)}
              >
                {l.label}
              </button>
            ))}
          </div>
        )}

        {activeView === 'overview' && why && (
          <span className="glass-pill why-pill" title="Opening selection reason">{why}</span>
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
