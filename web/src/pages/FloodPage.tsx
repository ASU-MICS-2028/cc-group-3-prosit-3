// Flood and drains: the live panel, plus every flood alert, open and closed.
import { useEffect, useState } from 'react';
import { fetchAllAlerts, type Alert } from '../api';
import type { SelectedLocation } from '../cards/places';
import type { LiveReadings } from '../useLiveReadings';
import { DomainView } from './DomainPanel';
import { AlertList } from './AlertsPage';
import './pages.css';

export function FloodPage({ live, onFocus }: { live: LiveReadings; onFocus: (place: SelectedLocation) => void }) {
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = () => fetchAllAlerts().then((a) => { setAlerts(a.filter((x) => x.domain === 'flood')); setError(null); }, (e) => setError(e.message));
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="page">
      <DomainView domain="flood" why="" live={live} />
      <section className="glass page-card" aria-label="Flood alerts">
        <h2 className="card-title">Flood alerts</h2>
        {error && <p className="season-error" role="alert">Couldn't load alerts: {error}</p>}
        {alerts === null ? (!error && <p className="muted">Loading…</p>) : <AlertList alerts={alerts} onFocus={onFocus} empty="No flood alerts, open or closed." />}
      </section>
    </div>
  );
}
