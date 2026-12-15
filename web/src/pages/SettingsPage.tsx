// Thresholds & Settings page: shared Season override (#81), theme & transport diagnostics, and domain thresholds table.
import { useEffect, useState } from 'react';
import { API_URL, saveSeason, type Season } from '../api';
import { DOMAINS, TAB_ORDER, accraTime } from '../domains';
import { SEASON_NAMES, seasonOfMonth } from '../season';
import type { AllDomainsLive } from '../shell/nav';
import { SkyToggle } from '../SkyToggle';

export interface SettingsPageProps {
  season: Season;
  onSeasonSaved: (s: Season) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  live: AllDomainsLive;
}

const CHOICES: Season[] = ['auto', 'rainy', 'harmattan', 'dry'];

export function SettingsPage({
  season,
  onSeasonSaved,
  theme,
  onToggleTheme,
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

  // Ensure admin token is never retained after leaving the page
  useEffect(() => {
    return () => {
      setToken('');
    };
  }, []);

  const monthSeason = SEASON_NAMES[seasonOfMonth(new Date().getUTCMonth() + 1)];
  const currentSeasonSummary =
    season === 'auto'
      ? `${monthSeason} (automatic by month)`
      : `${SEASON_NAMES[season]} (overridden by admin)`;

  const offline = live.error !== null && live.mode !== 'push';
  const transportLabel = offline
    ? 'Offline (API unreachable)'
    : live.mode === 'push'
      ? 'Live, instant (wss://)'
      : live.mode === 'polling'
        ? 'Live, every 5 s (backup)'
        : 'Connecting…';

  async function handleSaveSeason(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      await saveSeason(choice, token);
      onSeasonSaved(choice);
      setToken(''); // clear admin token immediately after saving
      setSavedNotice(`Saved shared season: ${SEASON_NAMES[choice]}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-shell" aria-label="Thresholds and settings">
      <header className="page-head">
        <div>
          <h1 className="page-title">Thresholds &amp; settings</h1>
          <p className="page-sub">
            Shared AMA seasonal priority, display appearance, live connection diagnostics, and alert thresholds
          </p>
        </div>
        <span className="chip">Active season: <strong>{currentSeasonSummary}</strong></span>
      </header>

      <div className="page-grid">
        {/* Card 1: Shared Season Override (#81) */}
        <section className="page-card glass" aria-label="Shared season override">
          <div className="card-head">
            <h2 className="card-title">Shared season override</h2>
            <span className="chip">Decision #81</span>
          </div>
          <p className="season-hint">
            Sets the default domain priority for every AMA dashboard. Open flood alerts always take precedence over the
            season setting.
          </p>

          <form className="flags-form" onSubmit={handleSaveSeason}>
            <div className="season-choices" role="radiogroup" aria-label="Season">
              {CHOICES.map((s) => (
                <label key={s} className={`season-choice${choice === s ? ' picked' : ''}`}>
                  <input
                    type="radio"
                    name="settings-season"
                    value={s}
                    checked={choice === s}
                    onChange={() => {
                      setChoice(s);
                      setSavedNotice(null);
                    }}
                  />
                  <span>{s === 'auto' ? `Auto (now ${monthSeason})` : SEASON_NAMES[s]}</span>
                </label>
              ))}
            </div>

            <p className="season-hint">
              Saving requires the shared <code>ADMIN_TOKEN</code> (kept in AWS Secrets Manager). It is sent once and
              immediately cleared — never saved in browser storage.
            </p>

            <label className="season-token">
              Admin token
              <input
                type="password"
                autoComplete="off"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste ADMIN_TOKEN"
              />
            </label>

            {error && (
              <p className="season-error" role="alert">
                {error}
              </p>
            )}
            {savedNotice && (
              <p style={{ color: 'var(--ok)', fontSize: '0.84rem', fontWeight: 500 }} role="status">
                {savedNotice}
              </p>
            )}

            <div className="season-actions" style={{ justifyContent: 'flex-start' }}>
              <button type="submit" className="btn small" disabled={saving || token.trim() === ''}>
                {saving ? 'Saving…' : 'Save shared season'}
              </button>
            </div>
          </form>
        </section>

        {/* Card 2: Appearance & Connection Diagnostics */}
        <section className="page-card glass" aria-label="Appearance and connection diagnostics">
          <div className="card-head">
            <h2 className="card-title">Appearance &amp; connection</h2>
            <span
              className={`badge ${
                offline ? 'danger' : live.mode === 'push' ? 'live' : live.mode === 'polling' ? 'warn' : 'stale'
              }`}
            >
              {offline ? 'Offline' : live.mode === 'push' ? 'Live' : live.mode === 'polling' ? 'Polling' : 'Connecting'}
            </span>
          </div>

          <div
            className="row between"
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid color-mix(in srgb, var(--border) 40%, transparent)',
            }}
          >
            <div>
              <strong>Display theme</strong>
              <p className="season-hint">
                Currently {theme === 'dark' ? 'Dark (Night Accra)' : 'Light (Daylight Stone)'}
              </p>
            </div>
            <SkyToggle dark={theme === 'dark'} onToggle={onToggleTheme} />
          </div>

          <dl
            style={{
              display: 'grid',
              gridTemplateColumns: 'auto minmax(0, 1fr)',
              gap: '10px 16px',
              margin: '6px 0 0',
              fontSize: '0.875rem',
            }}
          >
            <dt className="muted">Transport</dt>
            <dd style={{ margin: 0 }}><strong>{transportLabel}</strong></dd>

            <dt className="muted">API endpoint</dt>
            <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>
              <code>{API_URL}</code>
            </dd>

            <dt className="muted">Last update</dt>
            <dd style={{ margin: 0 }}>
              {live.updatedAt
                ? `${accraTime(live.updatedAt)} GMT (Accra)`
                : 'No readings received yet'}
            </dd>

            <dt className="muted">Active devices</dt>
            <dd style={{ margin: 0 }}>{live.allLatest.length} known sensors</dd>

            {live.error && (
              <>
                <dt className="muted">Last error</dt>
                <dd style={{ margin: 0, color: 'var(--danger)' }}>{live.error}</dd>
              </>
            )}
          </dl>
        </section>
      </div>

      {/* Card 3: Alert & Status Thresholds Reference */}
      <section className="page-card glass" aria-label="Alert and status thresholds reference">
        <div className="card-head">
          <div>
            <h2 className="card-title">Alert &amp; status thresholds reference</h2>
            <p className="page-sub">
              Pulled directly from shared domain configuration (aligned with <code>api/alerts.py</code> and US EPA PM2.5 bands)
            </p>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Domain</th>
                <th>Metric</th>
                <th>Normal</th>
                <th>Watch / Amber</th>
                <th>Danger / Red</th>
                <th>Rule notes</th>
              </tr>
            </thead>
            <tbody>
              {TAB_ORDER.map((domain) => {
                const info = DOMAINS[domain];
                return (
                  <tr key={domain}>
                    <td><strong>{info.tab}</strong></td>
                    <td>{info.title}</td>
                    <td>
                      <span className="badge ok">
                        {info.levelWords.normal} (&lt; {info.watchFrom} {info.unit})
                      </span>
                    </td>
                    <td>
                      <span className="badge warn">
                        {info.levelWords.watch} (&ge; {info.watchFrom} {info.unit})
                      </span>
                    </td>
                    <td>
                      <span className="badge danger">
                        {info.levelWords.danger} (&ge; {info.dangerFrom} {info.unit})
                      </span>
                    </td>
                    <td style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>{info.howToRead}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
