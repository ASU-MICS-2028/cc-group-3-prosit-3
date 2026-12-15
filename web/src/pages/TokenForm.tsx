// The admin token form shared by the flags and reports pages. The token lives only in the page's state while it is
// open: never saved to the browser or built into the code (decision 81).
import { useState } from 'react';

interface Props {
  what: string; // "flags", "reports"
  onUnlock: (token: string) => Promise<void>; // throws with a message the official can act on
}

export function TokenForm({ what, onUnlock }: Props) {
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await onUnlock(token);
      setToken('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="page-form" onSubmit={submit} aria-label={`Show ${what}`}>
      <p className="season-hint">Only officials can read these, with the admin token from the AMA's system admin (kept in AWS Secrets Manager). It is forgotten when you lock this page or leave it.</p>
      <label className="season-token">
        Admin token
        <input type="password" autoComplete="off" required value={token} onChange={(e) => setToken(e.target.value)} />
      </label>
      {error && <p className="season-error" role="alert">{error}</p>}
      <div className="season-actions">
        <button type="submit" className="btn small" disabled={loading || token === ''}>{loading ? 'Loading…' : `Show ${what}`}</button>
      </div>
    </form>
  );
}

export function FocusButton({ onClick, label }: { onClick: () => void; label: string }) {
  return <button type="button" className="btn ghost small" onClick={onClick} aria-label={`Focus on ${label} on the map`}>Focus on map</button>;
}
