/** The resident's own reports, kept on this phone: waiting to send, sent (with the id AMA needs), or not accepted. */
import type { OutboxItem } from '../reports/outbox';
import { CATEGORIES } from '../reports/checkReport';
import { clockTime, timeAgo } from '../lib/time';

interface ReportListProps {
  items: OutboxItem[];
  sending: boolean;
  now: Date;
  onSendNow: () => void;
}

export function ReportList({ items, sending, now, onSendNow }: ReportListProps) {
  if (items.length === 0) return null;
  const waitingCount = items.filter((item) => item.status === 'waiting').length;

  return (
    <section className="glass card" aria-labelledby="h-my-reports">
      <div className="topbar-s">
        <h2 id="h-my-reports">My reports</h2>
        {waitingCount > 0 && (
          <button type="button" className="btn ghost" onClick={onSendNow} disabled={sending}>
            {sending ? 'Sending…' : 'Send now'}
          </button>
        )}
      </div>
      <ul className="reports">
        {items.map((item) => (
          <li key={item.localId}>
            <div className="report-head">
              <strong>{categoryLabel(item)}</strong>
              <StatusBadge item={item} />
            </div>
            {item.status !== 'sent' && <p className="report-text">{item.payload.description}</p>}
            <ReportDetail item={item} now={now} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function StatusBadge({ item }: { item: OutboxItem }) {
  if (item.status === 'sent') {
    return (
      <span className="badge ok">
        <i className="ico i-check" aria-hidden="true" />
        Sent
      </span>
    );
  }
  if (item.status === 'refused') {
    return (
      <span className="badge danger">
        <i className="ico i-alert" aria-hidden="true" />
        Not accepted
      </span>
    );
  }
  return (
    <span className="badge warn">
      <i className="ico i-clock" aria-hidden="true" />
      Waiting to send
    </span>
  );
}

function ReportDetail({ item, now }: { item: OutboxItem; now: Date }) {
  if (item.status === 'sent') {
    return (
      <p className="muted small">
        Sent at {clockTime(item.sentAt)}. Report number: <code>{item.id}</code>. Give AMA this number if you
        want the report deleted. This phone no longer keeps what you wrote or where you were. This phone no
        longer keeps what you wrote or where you were.
      </p>
    );
  }
  if (item.status === 'refused') {
    return <p className="muted small">{item.reason} It won&apos;t be sent again.</p>;
  }
  return (
    <p className="muted small">
      Made {timeAgo(item.createdAt, now)} ago. It will be sent when the phone is back online.
      {item.lastError && ` Last try: ${item.lastError}`}
    </p>
  );
}

function categoryLabel(item: OutboxItem): string {
  const category = item.payload.category ?? 'other';
  return CATEGORIES.find((c) => c.id === category)?.label ?? category;
}
