// If a flood alert opens while an official is on another tab, say so at the top instead of switching tabs under them.
// Open alerts are checked every 30 s, the same rhythm as the alert checker (api/alerts.py).
import { useEffect, useState } from 'react';
import { fetchOpenAlerts, type Alert } from './api';
import { placeOf } from './domains';

const CHECK_MS = 30000;

export function useOpenFloodAlerts(): Alert[] {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  useEffect(() => {
    let cancelled = false;
    const check = () =>
      fetchOpenAlerts()
        .then((all) => !cancelled && setAlerts(all.filter((a) => a.domain === 'flood' && a.status === 'open')))
        .catch(() => undefined); // the panel's own banner already reports an unreachable API
    check();
    const timer = setInterval(check, CHECK_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);
  return alerts;
}

interface Props {
  alerts: Alert[];
  onView: () => void;
}

export function FloodAlertBanner({ alerts, onView }: Props) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const showing = alerts.filter((a) => !dismissed.includes(a.id));
  if (showing.length === 0) return null;

  const first = showing[0];
  const where = placeOf(first.device_id ?? `x-${first.neighbourhood}-0`); // "Asylum Down" from the device, or from the neighbourhood
  const more = showing.length > 1 ? ` (+${showing.length - 1} more)` : '';

  return (
    <div className="flood-banner" role="alert">
      <i className="ico i-alert" aria-hidden="true" />
      <p>
        <strong>{first.kind === 'anomaly' ? 'Drain rising fast' : 'Flood alert'}: {where}.</strong> {first.reason}{more}
      </p>
      <button type="button" className="btn small" onClick={onView}>View Flood</button>
      <button type="button" className="icon-btn small-x" aria-label="Dismiss" onClick={() => setDismissed([...dismissed, ...showing.map((a) => a.id)])}>
        ✕
      </button>
    </div>
  );
}
