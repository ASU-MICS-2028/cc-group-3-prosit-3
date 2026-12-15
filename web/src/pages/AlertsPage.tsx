// Every alert, all domains: Open and Closed tabs, each with its rule's reason and a way to see it on the map.
import { useEffect, useState } from 'react';
import { fetchAllAlerts, type Alert } from '../api';
import type { SelectedLocation } from '../cards/places';
import { FocusButton } from './TokenForm';
import { KIND_WORDS, accraWhen, alertPlace, placeName } from './helpers';
import './pages.css';

export function AlertsPage({ onFocus }: { onFocus: (place: SelectedLocation) => void }) {
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Alert['status']>('open');

  useEffect(() => {
    const load = () => fetchAllAlerts().then((a) => { setAlerts(a); setError(null); }, (e) => setError(e.message));
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []);

  const shown = (alerts ?? []).filter((a) => a.status === status);
  const count = (s: Alert['status']) => (alerts ?? []).filter((a) => a.status === s).length;

  return (
    <section className="glass page-card page" aria-label="Alerts">
      <div className="card-head">
        <h2 className="card-title">Alerts</h2>
        <nav className="tabs" role="tablist" aria-label="Alert status">
          {(['open', 'closed'] as const).map((s) => (
            <button key={s} type="button" role="tab" aria-selected={status === s} onClick={() => setStatus(s)}>
              {s === 'open' ? 'Open' : 'Closed'}{alerts ? ` (${count(s)})` : ''}
            </button>
          ))}
        </nav>
      </div>
      {error && <p className="season-error" role="alert">Couldn't load alerts: {error}. Retrying every 30 s.</p>}
      {alerts === null ? (!error && <p className="muted">Loading…</p>)
        : <AlertList alerts={shown} onFocus={onFocus} empty={status === 'open' ? 'No open alerts.' : 'No closed alerts.'} />}
    </section>
  );
}

export function AlertList({ alerts, onFocus, empty }: { alerts: Alert[]; onFocus: (place: SelectedLocation) => void; empty: string }) {
  if (alerts.length === 0) return <p className="season-hint">{empty}</p>;
  return (
    <ul className="page-list">
      {alerts.map((a) => {
        const place = alertPlace(a);
        return (
          <li key={a.id} className={a.status === 'open' ? 'is-open' : ''}>
            <div>
              <p><strong>{KIND_WORDS[a.kind]}</strong> · {placeName(a.neighbourhood)} · {accraWhen(a.opened_at)} · {a.status === 'open' ? 'Open' : 'Closed'}</p>
              <p className="season-hint">{a.reason}</p>
            </div>
            {place && <FocusButton onClick={() => onFocus(place)} label={placeName(place)} />}
          </li>
        );
      })}
    </ul>
  );
}
