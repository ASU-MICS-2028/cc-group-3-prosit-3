// Resident Flags operations page (#41): full-view upgrade of FlagsPanel with zero-persistence admin token unlock.
import { useEffect, useState } from 'react';
import { ACCRA_PLACES, type AccraPlaceId } from '../accraPlaces';
import { fetchFlags, type AlertFlag } from '../api';

export interface FlagsPageProps {
  onFocusLocation: (loc: AccraPlaceId) => void;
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

function formatAccraDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Africa/Accra',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function FlagsPage({ onFocusLocation }: FlagsPageProps) {
  // Token lives strictly in component state (never localStorage/sessionStorage) and clears on lock or unmount.
  const [token, setToken] = useState('');
  const [flags, setFlags] = useState<AlertFlag[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div className="page-shell" aria-label="Resident alert flags">
      <header className="page-head">
        <div>
          <h1 className="page-title">Resident flags</h1>
          <p className="page-sub">
            “This looks wrong” disputes sent from the citizen app · flags never auto-close alerts (decision 41)
          </p>
        </div>
        {flags !== null && (
          <div className="row">
            <button
              type="button"
              className="btn ghost small"
              disabled={loading || !token}
              onClick={() => void loadWithToken(token)}
            >
              {loading ? 'Refreshing…' : 'Refresh'}
            </button>
            <button type="button" className="btn small" onClick={handleLock}>
              Lock
            </button>
          </div>
        )}
      </header>

      <section className="page-card glass">
        {flags === null ? (
          <form
            className="flags-form"
            onSubmit={handleSubmit}
            aria-label="Unlock resident flags with admin token"
            style={{ maxWidth: '460px' }}
          >
            <h2 className="card-title">Officials-only access</h2>
            <p className="season-hint">
              Residents cannot read each other&rsquo;s flags. Enter the shared <code>ADMIN_TOKEN</code> from AMA&rsquo;s
              system administrator (AWS Secrets Manager). The token is kept only in memory and cleared when you lock or
              leave this page.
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
            <div className="season-actions" style={{ justifyContent: 'flex-start' }}>
              <button type="submit" className="btn small" disabled={loading || token.trim() === ''}>
                {loading ? 'Loading flags…' : 'Show resident flags'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="card-head">
              <h2 className="card-title">Disputed alerts ({flags.length})</h2>
              <span className="chip">Newest first · Accra GMT</span>
            </div>

            {error && (
              <p className="season-error" role="alert">
                {error}
              </p>
            )}

            {flags.length === 0 ? (
              <p className="muted">No resident flags have been submitted yet.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Alert kind</th>
                      <th>Neighbourhood</th>
                      <th>Flagged (Accra GMT)</th>
                      <th>Resident comment</th>
                      <th aria-label="Map action" />
                    </tr>
                  </thead>
                  <tbody>
                    {flags.map((f) => {
                      const place = toPlaceId(f.neighbourhood);
                      return (
                        <tr key={f.id}>
                          <td>
                            <span
                              className={`badge ${
                                f.alert_kind === 'flood_warning' ? 'danger' : 'warn'
                              }`}
                            >
                              {KIND_WORDS[f.alert_kind]}
                            </span>
                          </td>
                          <td><strong>{f.neighbourhood}</strong></td>
                          <td style={{ whiteSpace: 'nowrap' }}>{formatAccraDateTime(f.created_at)}</td>
                          <td>
                            {f.comment ? (
                              <span>&ldquo;{f.comment}&rdquo;</span>
                            ) : (
                              <span className="muted">No comment</span>
                            )}
                          </td>
                          <td>
                            {place ? (
                              <button
                                type="button"
                                className="btn ghost small"
                                onClick={() => onFocusLocation(place)}
                              >
                                Focus on map
                              </button>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
