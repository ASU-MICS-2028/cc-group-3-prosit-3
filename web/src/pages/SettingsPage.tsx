// Thresholds & Settings page — Editorial AMA configuration view with real PUT /settings/season & read-only shared thresholds.
import { useEffect, useState } from 'react';
import { ACCRA_PLACES, PLACE_IDS, type SelectedLocation } from '../accraPlaces';
import { API_URL, saveSeason, type Season } from '../api';
import { DOMAINS, accraTime } from '../domains';
import { STALE_MS } from '../readings';
import { WHO_ANNUAL_PM25 } from '../sdg';
import { SEASON_NAMES, seasonOfMonth } from '../season';
import type { AllDomainsLive } from '../shell/nav';
import { downloadJson } from './pageHelpers';

export interface SettingsPageProps {
  season: Season;
  onSeasonSaved: (s: Season) => void;
  themePref: 'light' | 'dark' | 'system';
  onChangeThemePref: (t: 'light' | 'dark' | 'system') => void;
  selectedLocation: SelectedLocation;
  onSelectLocation: (loc: SelectedLocation) => void;
  live: AllDomainsLive;
}

const WHO_24H_PM25 = 15;
const STALE_MINUTES = Math.round(STALE_MS / 60000);

interface ThresholdField {
  label: string;
  value: string;
  unit: string;
  tone: 'amber' | 'orange' | 'red' | 'muted';
}

interface ThresholdRowSpec {
  id: string;
  title: string;
  fields: [ThresholdField, ThresholdField, ThresholdField];
}

const THRESHOLD_ROWS: ThresholdRowSpec[] = [
  {
    id: 'air',
    title: 'Air · PM2.5',
    fields: [
      { label: 'WHO 24 h guideline', value: String(WHO_24H_PM25), unit: 'µg/m³', tone: 'amber' },
      { label: 'Sensitive from', value: String(DOMAINS.air_quality.watchFrom), unit: 'µg/m³', tone: 'orange' },
      { label: 'Unhealthy from', value: String(DOMAINS.air_quality.dangerFrom), unit: 'µg/m³', tone: 'red' },
    ],
  },
  {
    id: 'flood',
    title: 'Drain level',
    fields: [
      { label: 'Watch from', value: String(DOMAINS.flood.watchFrom), unit: 'cm', tone: 'amber' },
      { label: 'Warning from', value: String(DOMAINS.flood.dangerFrom), unit: 'cm', tone: 'red' },
      { label: 'Silent after', value: String(STALE_MINUTES), unit: 'min', tone: 'muted' },
    ],
  },
  {
    id: 'waste',
    title: 'Bin fill',
    fields: [
      { label: 'Collect soon', value: String(DOMAINS.waste.watchFrom), unit: '%', tone: 'orange' },
      { label: 'Collect now', value: String(DOMAINS.waste.dangerFrom), unit: '%', tone: 'red' },
      { label: 'Silent after', value: String(STALE_MINUTES), unit: 'min', tone: 'muted' },
    ],
  },
];

const THEME_OPTIONS: { id: 'light' | 'dark' | 'system'; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'system', label: 'System' },
];

const SETTINGS_SCOPED_CSS = `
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
  padding: 0 16px;
  border-radius: 10px;
  border: 1px solid #18181b;
  background: #18181b;
  color: #ffffff;
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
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
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--border) 36%, transparent);
  background: #ffffff;
  color: var(--ink);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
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
:where(.ed-season-grid) {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
:where(.ed-split-42) {
  display: grid;
  grid-template-columns: minmax(0, 42%) minmax(0, 1fr);
  gap: 16px;
  align-items: stretch;
}
.st-thresh-row {
  display: grid;
  grid-template-columns: minmax(118px, 160px) repeat(3, minmax(0, 1fr));
  gap: 12px 14px;
  align-items: center;
  padding: 16px 0;
}
.st-thresh-row + .st-thresh-row {
  border-top: 1px solid color-mix(in srgb, var(--border) 24%, transparent);
}
.st-lbl-amber { color: #b45309; }
.st-lbl-orange { color: #c2410c; }
.st-lbl-red { color: #b91c1c; }
.st-lbl-muted { color: var(--ink-muted); }
[data-theme="dark"] .st-lbl-amber { color: var(--warn); }
[data-theme="dark"] .st-lbl-orange { color: #fb923c; }
[data-theme="dark"] .st-lbl-red { color: var(--danger); }
.st-season-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  border-radius: 12px;
  cursor: pointer;
  background: #ffffff;
  border: 1px solid color-mix(in srgb, var(--border) 28%, transparent);
  transition: border-color 140ms ease, background-color 140ms ease;
}
[data-theme="dark"] .st-season-card {
  background: var(--surface);
  border-color: color-mix(in srgb, var(--border) 42%, transparent);
}
.st-season-card.selected {
  border: 2px solid var(--ink);
  padding: 13px 15px;
}
.st-thresh-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid color-mix(in srgb, var(--border) 30%, transparent);
  font-variant-numeric: tabular-nums;
}
[data-theme="dark"] .st-thresh-box {
  background: color-mix(in srgb, var(--bg) 55%, var(--surface));
  border-color: color-mix(in srgb, var(--border) 42%, transparent);
}
@media (max-width: 960px) {
  :where(.ed-season-grid) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  :where(.ed-split-42) {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 720px) {
  :where(.ed-season-grid) {
    grid-template-columns: 1fr;
  }
  .st-thresh-row {
    grid-template-columns: 1fr;
  }
}
`;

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

export function SettingsPage({
  season,
  onSeasonSaved,
  themePref,
  onChangeThemePref,
  selectedLocation,
  onSelectLocation,
  live,
}: SettingsPageProps) {
  const [choice, setChoice] = useState<Season>(season);
  const [token, setToken] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setChoice(season);
  }, [season]);

  // Zero-persistence security rule: clear admin token on unmount
  useEffect(() => {
    return () => {
      setToken('');
    };
  }, []);

  const monthSeasonKey = seasonOfMonth(new Date().getUTCMonth() + 1);
  const monthSeason = SEASON_NAMES[monthSeasonKey];

  const seasonCards: { id: Season; title: string; subtitle: string }[] = [
    { id: 'auto', title: 'Auto', subtitle: `By month · now ${monthSeason}` },
    { id: 'rainy', title: 'Rainy', subtitle: 'Opens on Flood' },
    { id: 'harmattan', title: 'Harmattan', subtitle: 'Opens on Air' },
    { id: 'dry', title: 'Dry', subtitle: 'Opens on Bins' },
  ];

  const offline = live.error !== null && live.mode !== 'push';
  const transportLabel = offline
    ? 'Offline (API unreachable)'
    : live.mode === 'push'
      ? 'Live, instant (wss://)'
      : live.mode === 'polling'
        ? 'Live, every 5 s (backup)'
        : 'Connecting…';

  const transportDotColor = offline
    ? '#ef4444'
    : live.mode === 'push'
      ? '#22c55e'
      : live.mode === 'polling'
        ? '#f59e0b'
        : '#94a3b8';

  async function handleSaveSeason(event: React.FormEvent) {
    event.preventDefault();
    if (!token.trim()) return;
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      await saveSeason(choice, token);
      onSeasonSaved(choice);
      setToken('');
      setSavedNotice(
        `Saved shared season: ${choice === 'auto' ? `Auto (${monthSeason})` : SEASON_NAMES[choice]}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  function handleCancel() {
    setChoice(season);
    setToken('');
    setError(null);
    setSavedNotice(null);
  }

  function handleExportSettings() {
    const payload = {
      exported_at: new Date().toISOString(),
      district: selectedLocation === 'all' ? 'All districts' : ACCRA_PLACES[selectedLocation].label,
      season: {
        active_setting: season,
        selected_in_form: choice,
        calendar_month_season: monthSeason,
        flood_override_rule: 'An open flood alert always opens Flood first.',
      },
      thresholds: {
        air_quality_pm25: {
          unit: DOMAINS.air_quality.unit,
          who_annual_guideline: WHO_ANNUAL_PM25,
          who_24h_guideline: WHO_24H_PM25,
          sensitive_from: DOMAINS.air_quality.watchFrom,
          unhealthy_from: DOMAINS.air_quality.dangerFrom,
        },
        flood_drain_level: {
          unit: DOMAINS.flood.unit,
          watch_from: DOMAINS.flood.watchFrom,
          warning_from: DOMAINS.flood.dangerFrom,
          silent_after_min: STALE_MINUTES,
        },
        waste_bin_fill: {
          unit: DOMAINS.waste.unit,
          collect_soon: DOMAINS.waste.watchFrom,
          collect_now: DOMAINS.waste.dangerFrom,
          silent_after_min: STALE_MINUTES,
        },
      },
      appearance: {
        theme_preference: themePref,
      },
      live_feed: {
        mode: transportLabel,
        api_url: API_URL,
        last_update: live.updatedAt ? live.updatedAt.toISOString() : null,
        known_sensors: live.allLatest.length,
      },
    };
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJson(`smartcity-accra-settings-${stamp}.json`, payload);
  }

  return (
    <div className="ed-page" aria-label="Thresholds and settings">
      <style>{SETTINGS_SCOPED_CSS}</style>

      {/* Header bar */}
      <header className="ed-page-head">
        <div>
          <p className="ed-crumb">Operations / Thresholds &amp; settings</p>
          <h1 className="ed-title">Thresholds &amp; settings</h1>
          <p className="ed-sub">Season, alert thresholds and appearance</p>
        </div>

        <div className="ed-head-controls">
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

          <button type="button" className="ed-btn-dark" onClick={handleExportSettings}>
            <DownloadIcon />
            <span>Export report</span>
          </button>
        </div>
      </header>

      {/* Card 1 — Season */}
      <section className="ed-card" aria-label="Season setting">
        <div style={{ marginBottom: '14px' }}>
          <h2 className="ed-card-title">Season</h2>
          <p className="ed-card-sub">
            Sets which screen the dashboard opens on. An open flood alert still opens Flood first.
          </p>
        </div>

        <div className="ed-season-grid" role="radiogroup" aria-label="Dashboard season priority">
          {seasonCards.map((item) => {
            const selected = choice === item.id;
            return (
              <label key={item.id} className={`st-season-card${selected ? ' selected' : ''}`}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="radio"
                    name="settings-season"
                    value={item.id}
                    checked={selected}
                    onChange={() => {
                      setChoice(item.id);
                      setSavedNotice(null);
                    }}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    style={{
                      width: '15px',
                      height: '15px',
                      borderRadius: '50%',
                      flexShrink: 0,
                      border: selected
                        ? '4.5px solid var(--ink)'
                        : '1.5px solid color-mix(in srgb, var(--border) 72%, transparent)',
                      background: 'var(--surface)',
                      boxSizing: 'border-box',
                    }}
                  />
                  <strong style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--ink)' }}>
                    {item.title}
                  </strong>
                </div>
                <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>{item.subtitle}</span>
              </label>
            );
          })}
        </div>
      </section>

      {/* Card 2 — Thresholds (Read-only reference from domains.ts & api/alerts.py) */}
      <section className="ed-card" aria-label="Alert and chart thresholds">
        <div style={{ marginBottom: '8px' }}>
          <h2 className="ed-card-title">Thresholds</h2>
          <p className="ed-card-sub">
            Shared by charts, map colours and alert rules — read-only reference from{' '}
            <code>domains.ts</code> &amp; <code>api/alerts.py</code>
          </p>
        </div>

        <div>
          {THRESHOLD_ROWS.map((row) => (
            <div key={row.id} className="st-thresh-row">
              <strong style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--ink)' }}>
                {row.title}
              </strong>

              {row.fields.map((field) => (
                <div
                  key={`${row.id}-${field.label}`}
                  style={{ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: 0 }}
                >
                  <span
                    className={`st-lbl-${field.tone}`}
                    style={{ fontSize: '0.74rem', fontWeight: 600 }}
                  >
                    {field.label}
                  </span>
                  <div
                    role="textbox"
                    aria-readonly="true"
                    aria-label={`${row.title} ${field.label}: ${field.value} ${field.unit}`}
                    className="st-thresh-box"
                  >
                    <span
                      style={{
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                        fontSize: '0.84rem',
                        fontWeight: 600,
                        color: 'var(--ink)',
                      }}
                    >
                      {field.value}
                    </span>
                    <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                      {field.unit}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* Row 3 — Appearance & live feed (42%) + Save changes (58%) */}
      <section className="ed-split-42" aria-label="Appearance and save controls">
        {/* Left card: Appearance & live feed */}
        <article className="ed-card">
          <div style={{ marginBottom: '12px' }}>
            <h2 className="ed-card-title">Appearance &amp; live feed</h2>
            <p className="ed-card-sub">Applies to this device</p>
          </div>

          <div
            role="group"
            aria-label="Theme preference"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: '4px',
              padding: '4px',
              borderRadius: '10px',
              background: 'color-mix(in srgb, var(--ink) 7%, transparent)',
            }}
          >
            {THEME_OPTIONS.map((opt) => {
              const active = themePref === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeThemePref(opt.id)}
                  style={{
                    border: 0,
                    borderRadius: '8px',
                    padding: '8px 10px',
                    font: 'inherit',
                    fontSize: '0.8rem',
                    fontWeight: active ? 700 : 500,
                    cursor: 'pointer',
                    background: active ? 'var(--surface)' : 'transparent',
                    color: active ? 'var(--ink)' : 'var(--ink-muted)',
                    boxShadow: active ? '0 1px 4px rgba(15, 23, 42, 0.12)' : 'none',
                    transition: 'background-color 140ms ease, color 140ms ease',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <dl
            style={{
              display: 'grid',
              gridTemplateColumns: 'auto minmax(0, 1fr)',
              gap: '7px 14px',
              margin: '16px 0 0',
              paddingTop: '14px',
              borderTop: '1px solid color-mix(in srgb, var(--border) 24%, transparent)',
              fontSize: '0.78rem',
            }}
          >
            <dt style={{ color: 'var(--ink-muted)' }}>Mode</dt>
            <dd
              style={{
                margin: 0,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontWeight: 600,
                color: 'var(--ink)',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  background: transportDotColor,
                  flexShrink: 0,
                }}
              />
              {transportLabel}
            </dd>

            <dt style={{ color: 'var(--ink-muted)' }}>API</dt>
            <dd style={{ margin: 0, overflowWrap: 'anywhere', color: 'var(--ink-muted)' }}>
              <code style={{ fontSize: '0.74rem' }}>{API_URL}</code>
            </dd>

            <dt style={{ color: 'var(--ink-muted)' }}>Last update</dt>
            <dd style={{ margin: 0, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
              {live.updatedAt ? `${accraTime(live.updatedAt)} GMT` : 'Waiting for readings…'}
            </dd>

            {live.error && (
              <>
                <dt style={{ color: 'var(--ink-muted)' }}>Status note</dt>
                <dd style={{ margin: 0, color: 'var(--danger)' }}>{live.error}</dd>
              </>
            )}
          </dl>
        </article>

        {/* Right card: Save changes */}
        <article className="ed-card">
          <div style={{ marginBottom: '12px' }}>
            <h2 className="ed-card-title">Save changes</h2>
            <p className="ed-card-sub">
              Changes apply to every official&rsquo;s dashboard via <code>PUT /settings/season</code>
            </p>
          </div>

          <form
            onSubmit={handleSaveSeason}
            style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
          >
            <label
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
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
                placeholder="Paste AMA admin token (kept in AWS Secrets Manager)"
                style={{
                  font: 'inherit',
                  fontSize: '0.84rem',
                  fontWeight: 400,
                  padding: '10px 12px',
                  borderRadius: '10px',
                  color: 'var(--ink)',
                  background: 'var(--bg)',
                  border: '1px solid color-mix(in srgb, var(--border) 42%, transparent)',
                }}
              />
            </label>

            {error && (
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
                {error}
              </p>
            )}

            {savedNotice && (
              <p
                role="status"
                style={{
                  margin: 0,
                  fontSize: '0.8rem',
                  fontWeight: 500,
                  color: 'var(--ok)',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  background: 'var(--ok-bg)',
                }}
              >
                {savedNotice}
              </p>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="submit"
                className="ed-btn-dark"
                disabled={saving || token.trim() === ''}
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button
                type="button"
                className="ed-btn-outline"
                disabled={saving}
                onClick={handleCancel}
              >
                Cancel
              </button>
            </div>
          </form>
        </article>
      </section>
    </div>
  );
}
