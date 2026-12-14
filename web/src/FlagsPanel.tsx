// Lists the "this looks wrong" flags residents send from the citizen app (#41, decision 41-alert-flags).
// Reading them needs the admin token. Like the season panel, it is typed in each time and forgotten on close.
import { useEffect, useId, useRef, useState } from 'react';
import { fetchFlags, type AlertFlag } from './api';

const KIND_WORDS: Record<AlertFlag['alert_kind'], string> = {
  flood_warning: 'Flood warning',
  anomaly: 'Water rising fast',
  bin_due: 'Bin due',
};

// "14 Dec, 15:02" in Accra time.
export function whenSent(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', { timeZone: 'Africa/Accra', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function FlagsPanel() {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState('');
  const [flags, setFlags] = useState<AlertFlag[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);

  function close() {
    setOpen(false);
    setToken(''); // forget the token and the flags as soon as the panel closes
    setFlags(null);
    setError(null);
    buttonRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      setFlags(await fetchFlags(token));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="season">
      <button ref={buttonRef} type="button" className="season-button" aria-expanded={open} aria-controls={panelId}
        onClick={() => (open ? close() : setOpen(true))}>
        <strong>Resident flags</strong>
      </button>

      {open && (
        <div id={panelId} className="season-panel glass flags-panel">
          <p className="season-title">Alerts residents say look wrong</p>
          {flags === null ? (
            <form className="flags-form" onSubmit={submit} aria-label="Show resident flags">
              <p className="season-hint">Sent from the citizen app. Only officials can read them.</p>
              <label className="season-token">
                Admin token
                <input type="password" autoComplete="off" required value={token} onChange={(e) => setToken(e.target.value)} />
              </label>
              {error && <p className="season-error" role="alert">{error}</p>}
              <div className="season-actions">
                <button type="button" className="btn ghost small" onClick={close}>Cancel</button>
                <button type="submit" className="btn small" disabled={loading || token === ''}>{loading ? 'Loading…' : 'Show flags'}</button>
              </div>
            </form>
          ) : (
            <>
              {flags.length === 0 ? (
                <p className="season-hint">No flags yet.</p>
              ) : (
                <ul className="flags-list">
                  {flags.map((f) => (
                    <li key={f.id}>
                      <p><strong>{KIND_WORDS[f.alert_kind]}</strong> · {f.neighbourhood} · {whenSent(f.created_at)}</p>
                      <p className="season-hint">{f.comment ? `“${f.comment}”` : 'No comment'}</p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="season-actions">
                <button type="button" className="btn ghost small" onClick={close}>Close</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
