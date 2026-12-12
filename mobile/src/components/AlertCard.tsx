import type { Alert, AlertKind } from '../api/types';
import { neighbourhoodName } from '../lib/neighbourhood';
import { timeAgo } from '../lib/time';
import { AlertWhy, type FlagOutbox } from './AlertWhy';

const TITLES: Record<AlertKind, string> = {
  flood_warning: 'Flood warning',
  anomaly: 'Water rising fast',
  bin_due: 'Bin due',
};

interface AlertCardProps {
  alert: Alert;
  now: Date;
  flags: FlagOutbox;
}

export function AlertCard({ alert, now, flags }: AlertCardProps) {
  const urgent = alert.kind !== 'bin_due';

  return (
    <div className={urgent ? 'alert danger' : 'alert warn'} role={urgent ? 'alert' : undefined}>
      <i className="ico lg i-alert" aria-hidden="true" />
      <div>
        <div className="title">
          {TITLES[alert.kind]} · {neighbourhoodName(alert.neighbourhood)}
        </div>
        <div>{alert.reason}.</div>
        <div className="when">Opened {timeAgo(alert.opened_at, now)} ago. Raised by a computer rule.</div>
        <AlertWhy alert={alert} flags={flags} />
      </div>
    </div>
  );
}
