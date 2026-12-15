// Operations / Resident flags page (#41): officials-only admin-token unlock with zero browser persistence,
// live citizen dispute cards from GET /alert-flags, and locked-state example layout preview.
import { useEffect, useMemo, useState } from 'react';
import {
  ACCRA_PLACES,
  PLACE_IDS,
  type AccraPlaceId,
  type SelectedLocation,
} from '../accraPlaces';
import { fetchFlags, type AlertFlag } from '../api';
import { whenSent } from '../FlagsPanel';
import {
  TIMEFRAMES,
  downloadJson,
  timeframeWindow,
  type Timeframe,
} from './pageHelpers';

export interface FlagsPageProps {
  selectedLocation: SelectedLocation;
  onSelectLocation: (loc: SelectedLocation) => void;
  onFocusLocation: (loc: AccraPlaceId) => void;
  onOpenAlerts: () => void;
}

const KIND_WORDS: Record<AlertFlag['alert_kind'], string> = {
  flood_warning: 'Flood warning',
  anomaly: 'Water rising fast',
  bin_due: 'Bin due',
};

function toPlaceId(neighbourhood: string): AccraPlaceId | null {
  const slug = neighbourhood.trim().toLowerCase().replace(/\s+/g, '-');
  return slug in ACCRA_PLACES ? (slug as AccraPlaceId) : null;
}

function FlagKindIcon({ kind }: { kind: AlertFlag['alert_kind'] | 'air' }) {
  if (kind === 'air') {
    return (
      <span className="fl-tile fl-tile-air" aria-hidden="true">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9.59 4.59A2 2 0 1111 8H2m10.59 11.41A2 2 0 1014 16H2m15.73-8.27A2.5 2.5 0 1119.5 12H2" />
        </svg>
      </span>
    );
  }
  if (kind === 'bin_due') {
    return (
      <span className="fl-tile fl-tile-bin" aria-hidden="true">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2m2 0l-1 14a2 2 0 01-2 2H7a2 2 0 01-2-2L4 6" />
        </svg>
      </span>
    );
  }
  return (
    <span className="fl-tile fl-tile-flood" aria-hidden="true">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2.69l5.66 5.66a8 8 0 11-11.31 0z" />
      </svg>
    </span>
  );
}

export function FlagsPage({
  selectedLocation,
  onSelectLocation,
  onFocusLocation,
  onOpenAlerts,
}: FlagsPageProps) {
  // Admin token and flags live strictly in React component state (never localStorage/sessionStorage).
  const [token, setToken] = useState('');
  const [flags, setFlags] = useState<AlertFlag[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timeframe, setTimeframe] = useState<Timeframe>('live');

  // Guarantee zero persistence on unmount.
  useEffect(() => {
    return () => {
      setToken('');
      setFlags(null);
    };
  }, []);

  async function loadWithToken(rawToken: string) {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchFlags(rawToken);
      setFlags(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!token.trim()) return;
    void loadWithToken(token);
  }

  function handleLock() {
    setToken('');
    setFlags(null);
    setError(null);
  }

  const filteredFlags = useMemo(() => {
    if (flags === null) return [];
    const win = timeframeWindow(timeframe);
    const fromMs = win.from.getTime();
    return flags.filter((f) => {
      if (selectedLocation !== 'all' && toPlaceId(f.neighbourhood) !== selectedLocation) {
        return false;
      }
      if (timeframe !== 'live' && Date.parse(f.created_at) < fromMs) {
        return false;
      }
      return true;
    });
  }, [flags, selectedLocation, timeframe]);

  function handleExport() {
    if (flags === null) return;
    downloadJson(`accra-resident-flags-${timeframe}.json`, {
      exported_at: new Date().toISOString(),
      timeframe,
      district: selectedLocation,
      total_loaded: flags.length,
      filtered_count: filteredFlags.length,
      flags: filteredFlags,
    });
  }

  const isUnlocked = flags !== null;

  return (
    <div className="ed-page" aria-label="Resident alert flags">
      <style>{FLAGS_SCOPED_CSS}</style>

      {/* Header bar */}
      <header className="ed-page-head">
        <div>
          <p className="ed-crumb">Operations / Resident flags</p>
          <h1 className="ed-title">Resident flags</h1>
          <p className="ed-sub">Disputes from the citizen app · officials only</p>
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
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
              <path d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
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
            <svg className="ed-select-caret" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </label>

          {isUnlocked && (
            <button type="button" className="ed-btn-dark" onClick={handleExport}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Export report
            </button>
          )}
        </div>
      </header>

      {/* Card 1: Centered Hero Gate (locked) OR Real Loaded Flags (unlocked) */}
      <section className="ed-card" aria-label={isUnlocked ? 'Loaded resident flags' : 'Officials-only unlock'}>
        {!isUnlocked ? (
          <div className="fl-hero">
            <div className="fl-hero-badge" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                <line x1="4" y1="22" x2="4" y2="15" />
              </svg>
            </div>

            <h2 className="fl-hero-title">Alerts residents say look wrong</h2>
            <p className="fl-hero-desc">
              Residents can dispute an alert from the citizen app. Only officials can read these
              using the admin token held in AWS Secrets Manager (never stored in the browser).
            </p>

            <form
              className="fl-unlock-form"
              onSubmit={handleSubmit}
              aria-label="Unlock resident flags with admin token"
            >
              <input
                type="password"
                className="fl-token-input"
                autoComplete="off"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste admin token (ADMIN_TOKEN)"
                aria-label="Admin token"
              />
              <button
                type="submit"
                className="ed-btn-dark fl-unlock-btn"
                disabled={loading || token.trim() === ''}
              >
                {loading ? 'Unlocking…' : 'Unlock flags'}
              </button>
            </form>

            {error && (
              <p className="fl-error" role="alert">
                {error}
              </p>
            )}
          </div>
        ) : (
          <div className="fl-unlocked">
            <div className="fl-unlocked-head">
              <div>
                <h2 className="ed-card-title">
                  {filteredFlags.length} resident {filteredFlags.length === 1 ? 'flag' : 'flags'} loaded
                  {filteredFlags.length !== flags.length ? ` (of ${flags.length})` : ''}
                </h2>
                <p className="ed-card-sub">
                  Admin session active (forgotten on leave) · flags never auto-close alerts
                </p>
              </div>

              <div className="fl-unlocked-actions">
                <button
                  type="button"
                  className="ed-btn-outline"
                  disabled={loading || !token}
                  onClick={() => void loadWithToken(token)}
                >
                  {loading ? 'Refreshing…' : 'Refresh'}
                </button>
                <button type="button" className="ed-btn-dark" onClick={handleLock}>
                  Lock &amp; forget token
                </button>
              </div>
            </div>

            {error && (
              <p className="fl-error" role="alert">
                {error}
              </p>
            )}

            {filteredFlags.length === 0 ? (
              <div className="fl-empty">
                <strong>
                  {flags.length === 0
                    ? 'No resident flags submitted yet'
                    : 'No resident flags match this filter'}
                </strong>
                <p>
                  {flags.length === 0
                    ? 'When citizens dispute an alert from the mobile app, each dispute appears here for AMA review.'
                    : 'Try switching back to All districts or Live timeframe to view every loaded flag.'}
                </p>
                {(selectedLocation !== 'all' || timeframe !== 'live') && (
                  <button
                    type="button"
                    className="ed-btn-outline"
                    onClick={() => {
                      onSelectLocation('all');
                      setTimeframe('live');
                    }}
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              <ul className="fl-card-list">
                {filteredFlags.map((flag) => {
                  const place = toPlaceId(flag.neighbourhood);
                  const kindLabel = KIND_WORDS[flag.alert_kind];
                  return (
                    <li key={flag.id} className="fl-flag-card">
                      <FlagKindIcon kind={flag.alert_kind} />

                      <div className="fl-flag-body">
                        <div className="fl-flag-quote">
                          {flag.comment ? (
                            <>“{flag.comment}”</>
                          ) : (
                            <span className="fl-no-comment">No comment</span>
                          )}
                        </div>
                        <div className="fl-flag-meta">
                          {kindLabel} · {flag.neighbourhood}
                        </div>
                        <div className="fl-flag-actions">
                          <span className="fl-meta-chip">{kindLabel}</span>
                          <button
                            type="button"
                            className="fl-link-teal"
                            onClick={onOpenAlerts}
                          >
                            Review alert →
                          </button>
                          {place && (
                            <button
                              type="button"
                              className="fl-link-muted"
                              onClick={() => onFocusLocation(place)}
                            >
                              Focus on 3D map
                            </button>
                          )}
                        </div>
                      </div>

                      <time className="fl-flag-time" dateTime={flag.created_at}>
                        {whenSent(flag.created_at)}
                      </time>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Card 2: Example Layout Preview — shown ONLY while locked */}
      {!isUnlocked && (
        <section className="ed-card" aria-label="Example layout of unlocked resident flags">
          <div className="fl-preview-head">
            <div>
              <h2 className="ed-card-title">Unlocked view</h2>
              <p className="ed-card-sub">
                Layout only · real flags require the admin token above
              </p>
            </div>
            <span className="fl-example-badge">Example layout</span>
          </div>

          <div className="fl-card-list" aria-hidden="true">
            <div className="fl-flag-card fl-flag-example">
              <FlagKindIcon kind="air" />
              <div className="fl-flag-body">
                <div className="fl-flag-quote">“Air is fine here” on Nima Unhealthy</div>
                <div className="fl-flag-meta">
                  Resident near Kanda Highway says no haze or smoke.
                </div>
                <div className="fl-flag-actions">
                  <span className="fl-meta-chip">[N] residents agree</span>
                  <span className="fl-link-teal fl-static">Review alert →</span>
                </div>
              </div>
              <span className="fl-flag-time">[TIME]</span>
            </div>

            <div className="fl-flag-card fl-flag-example">
              <FlagKindIcon kind="flood_warning" />
              <div className="fl-flag-body">
                <div className="fl-flag-quote">“Drain is blocked” while gauge says Normal</div>
                <div className="fl-flag-meta">
                  Resident reports a blocked drain on the Asylum Down gauge stretch.
                </div>
                <div className="fl-flag-actions">
                  <span className="fl-meta-chip">[N] residents agree</span>
                  <span className="fl-link-teal fl-static">Review alert →</span>
                </div>
              </div>
              <span className="fl-flag-time">[TIME]</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

const FLAGS_SCOPED_CSS = `
:where(.ed-page) {
  display: grid;
  gap: 18px;
  max-width: 1200px;
  margin: 0 auto;
  color: var(--ink);
}
:where(.ed-page-head) {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
:where(.ed-crumb) {
  margin: 0 0 2px;
  font-size: 0.76rem;
  font-weight: 500;
  color: var(--ink-muted);
}
:where(.ed-title) {
  margin: 0;
  font-size: 1.7rem;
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
  padding-right: 16px;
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
  height: 38px;
  padding: 0 16px;
  border-radius: 10px;
  border: 1px solid #18181b;
  background: #18181b;
  color: #ffffff;
  font: inherit;
  font-size: 0.81rem;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 140ms ease;
}
:where(.ed-btn-dark:hover:not(:disabled)) {
  opacity: 0.9;
}
:where(.ed-btn-dark:disabled) {
  opacity: 0.45;
  cursor: not-allowed;
}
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
}
:where(.ed-btn-outline:hover:not(:disabled)) {
  background: color-mix(in srgb, var(--ink) 4%, #ffffff);
}
[data-theme="dark"] :where(.ed-btn-outline) {
  background: transparent;
  border-color: color-mix(in srgb, var(--border) 50%, transparent);
}
:where(.ed-card) {
  background: #ffffff;
  border: 1px solid color-mix(in srgb, var(--border) 22%, transparent);
  border-radius: 16px;
  padding: 20px 22px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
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

/* Locked hero */
:where(.fl-hero) {
  max-width: 540px;
  margin: 0 auto;
  padding: 34px 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}
:where(.fl-hero-badge) {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--ink) 6%, transparent);
  color: var(--ink);
  display: grid;
  place-items: center;
  margin-bottom: 16px;
}
:where(.fl-hero-title) {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--ink);
}
:where(.fl-hero-desc) {
  margin: 10px 0 0;
  font-size: 0.85rem;
  line-height: 1.6;
  color: var(--ink-muted);
}
:where(.fl-unlock-form) {
  margin-top: 22px;
  width: 100%;
  max-width: 430px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
}
:where(.fl-token-input) {
  flex: 1 1 240px;
  height: 38px;
  padding: 0 13px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--border) 42%, transparent);
  background: #ffffff;
  color: var(--ink);
  font: inherit;
  font-size: 0.84rem;
}
[data-theme="dark"] :where(.fl-token-input) {
  background: var(--bg);
}
:where(.fl-unlock-btn) {
  flex-shrink: 0;
}
:where(.fl-error) {
  margin: 12px 0 0;
  padding: 8px 12px;
  border-radius: 10px;
  background: #fdecec;
  color: #c8372d;
  font-size: 0.81rem;
  font-weight: 500;
}
[data-theme="dark"] :where(.fl-error) {
  background: var(--danger-bg);
  color: var(--danger);
}

/* Unlocked state */
:where(.fl-unlocked) {
  display: grid;
  gap: 16px;
}
:where(.fl-unlocked-head) {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
:where(.fl-unlocked-actions) {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
:where(.fl-empty) {
  padding: 28px 12px;
  text-align: center;
  display: grid;
  justify-items: center;
  gap: 6px;
}
:where(.fl-empty p) {
  margin: 0;
  max-width: 440px;
  font-size: 0.83rem;
  color: var(--ink-muted);
}

/* Preview header */
:where(.fl-preview-head) {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
:where(.fl-example-badge) {
  display: inline-flex;
  align-items: center;
  padding: 4px 11px;
  border-radius: 999px;
  background: #f8f0d8;
  color: #8a6116;
  font-size: 0.74rem;
  font-weight: 600;
  white-space: nowrap;
}
[data-theme="dark"] :where(.fl-example-badge) {
  background: var(--warn-bg);
  color: var(--warn);
}

/* Flag cards list (shared by real unlocked flags and locked preview) */
:where(.fl-card-list) {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 12px;
}
:where(.fl-flag-card) {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 14px;
  align-items: start;
  padding: 15px 16px;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--border) 24%, transparent);
  background: color-mix(in srgb, var(--surface) 22%, #ffffff);
}
[data-theme="dark"] :where(.fl-flag-card) {
  background: color-mix(in srgb, var(--bg) 55%, var(--surface));
}
:where(.fl-tile) {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
:where(.fl-tile-air) {
  background: #fdecec;
  color: #d94848;
}
:where(.fl-tile-flood) {
  background: #eaf2ff;
  color: #2563eb;
}
:where(.fl-tile-bin) {
  background: #fef3e2;
  color: #b45309;
}
[data-theme="dark"] :where(.fl-tile-air) {
  background: var(--danger-bg);
  color: var(--danger);
}
[data-theme="dark"] :where(.fl-tile-flood) {
  background: rgba(59, 130, 246, 0.2);
  color: #93c5fd;
}
[data-theme="dark"] :where(.fl-tile-bin) {
  background: var(--warn-bg);
  color: var(--warn);
}
:where(.fl-flag-body) {
  min-width: 0;
}
:where(.fl-flag-quote) {
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.35;
}
:where(.fl-no-comment) {
  font-weight: 500;
  font-style: italic;
  color: var(--ink-muted);
}
:where(.fl-flag-meta) {
  margin-top: 3px;
  font-size: 0.8rem;
  color: var(--ink-muted);
  line-height: 1.45;
}
:where(.fl-flag-actions) {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
:where(.fl-meta-chip) {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--ink) 6%, transparent);
  color: var(--ink-muted);
  font-size: 0.73rem;
  font-weight: 600;
}
:where(.fl-link-teal) {
  border: 0;
  background: transparent;
  padding: 0;
  font: inherit;
  font-size: 0.78rem;
  font-weight: 600;
  color: #0f766e;
  cursor: pointer;
}
:where(.fl-link-teal:hover:not(.fl-static)) {
  text-decoration: underline;
  text-underline-offset: 2px;
}
:where(.fl-link-teal.fl-static) {
  cursor: default;
}
[data-theme="dark"] :where(.fl-link-teal) {
  color: #5eead4;
}
:where(.fl-link-muted) {
  border: 0;
  background: transparent;
  padding: 0;
  font: inherit;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--ink-muted);
  cursor: pointer;
}
:where(.fl-link-muted:hover) {
  color: var(--ink);
  text-decoration: underline;
  text-underline-offset: 2px;
}
:where(.fl-flag-time) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.75rem;
  color: var(--ink-muted);
  white-space: nowrap;
  padding-top: 2px;
}
`;
