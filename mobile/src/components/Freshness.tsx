import { isStale, timeAgo } from '../lib/time';

interface FreshnessProps {
  ts: string;
  now: Date;
}

/** "Measured 2 min ago", or a warning badge when the sensor has gone quiet. */
export function Freshness({ ts, now }: FreshnessProps) {
  if (isStale(ts, now)) {
    return (
      <p>
        <span className="badge stale">
          <i className="ico i-clock" aria-hidden="true" />
          No reading for {timeAgo(ts, now)}
        </span>
      </p>
    );
  }
  return <p className="muted small">Measured {timeAgo(ts, now)} ago</p>;
}
