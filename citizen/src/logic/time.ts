import { STALE_AFTER_MIN } from '../config';

export function minutesSince(ts: string, now: Date): number {
  return Math.max(0, Math.round((now.getTime() - Date.parse(ts)) / 60_000));
}

export const isStale = (ts: string, now: Date) => minutesSince(ts, now) > STALE_AFTER_MIN;

/** "just now", "4 min ago", "3 h ago", "4 days ago". */
export function ago(ts: string, now: Date): string {
  const m = minutesSince(ts, now);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / (24 * 60))} days ago`;
}

/** Clock time in the phone's own style: "14:05" or "2:05 PM". */
export const clock = (ts: string | Date) =>
  new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** "Today 14:00", "Tomorrow 06:00" or "Wed 09:00", relative to now. */
export function dayAndClock(ts: string | Date, now: Date): string {
  const d = new Date(ts);
  const days = Math.round((startOfDay(d) - startOfDay(now)) / 86_400_000);
  const day =
    days === 0
      ? 'Today'
      : days === 1
        ? 'Tomorrow'
        : days === -1
          ? 'Yesterday'
          : d.toLocaleDateString([], { weekday: 'short' });
  return `${day} ${clock(d)}`;
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** "Good morning" etc. by the phone's clock. */
export function greeting(now: Date): string {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
