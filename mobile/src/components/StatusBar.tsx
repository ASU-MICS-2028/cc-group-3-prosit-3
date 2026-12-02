/** Says where the numbers come from (live, sample, saved) and any problem, in plain words. */
import type { Snapshot } from '../api/types';
import { clockTime, timeAgo } from '../lib/time';

interface StatusBarProps {
  snapshot: Snapshot;
  now: Date;
}

export function StatusBar({ snapshot, now }: StatusBarProps) {
  const { source, fetchedAt, error, skipped } = snapshot;

  return (
    <div className="status" role="status">
      <SourceBadge source={source} />
      <span className="muted">
        {source === 'saved'
          ? `Showing readings saved ${timeAgo(fetchedAt, now)} ago (${clockTime(fetchedAt)}).`
          : `Updated ${clockTime(fetchedAt)}`}
      </span>
      {error && (
        <p className="note">
          {error}
          {source === 'none' && ' No saved readings on this phone yet.'}
        </p>
      )}
      {skipped > 0 && (
        <p className="note">
          {skipped === 1
            ? "1 item from the server didn't look right and was left out."
            : `${skipped} items from the server didn't look right and were left out.`}
        </p>
      )}
    </div>
  );
}

function SourceBadge({ source }: { source: Snapshot['source'] }) {
  if (source === 'live') {
    return <span className="badge live">Live</span>;
  }
  if (source === 'sample') {
    return (
      <span className="badge stale">
        <i className="ico i-info" aria-hidden="true" />
        Sample data
      </span>
    );
  }
  return (
    <span className="badge stale">
      <i className="ico i-offline" aria-hidden="true" />
      Offline
    </span>
  );
}
