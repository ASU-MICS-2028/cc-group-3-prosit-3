import type { Alert } from '../api/types';
import { AlertCard } from '../components/AlertCard';
import type { FlagOutbox } from '../components/AlertWhy';

interface AlertsScreenProps {
  alerts: Alert[];
  /** The resident's neighbourhood: its alerts are listed first. */
  neighbourhood: string;
  now: Date;
  flags: FlagOutbox;
}

export function AlertsScreen({ alerts, neighbourhood, now, flags }: AlertsScreenProps) {
  const ordered = [...alerts].sort(
    (a, b) => Number(b.neighbourhood === neighbourhood) - Number(a.neighbourhood === neighbourhood),
  );

  return (
    <section aria-labelledby="h-alerts" className="stack">
      <h2 id="h-alerts">Open alerts in Accra</h2>
      {ordered.length > 0 ? (
        ordered.map((alert) => <AlertCard key={alert.id} alert={alert} now={now} flags={flags} />)
      ) : (
        <div className="alert ok">
          <i className="ico lg i-check" aria-hidden="true" />
          <div>
            <div className="title">No open alerts</div>
            <div>Nothing is over its line right now.</div>
          </div>
        </div>
      )}
    </section>
  );
}
