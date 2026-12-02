import { STALE_AFTER_MIN } from '../config';

const MINUTE_MS = 60_000;

export function minutesSince(ts: string, now: Date): number {
  return Math.max(0, Math.round((now.getTime() - Date.parse(ts)) / MINUTE_MS));
}

/** True when a sensor has gone quiet for longer than expected. */
export function isStale(ts: string, now: Date): boolean {
  return minutesSince(ts, now) > STALE_AFTER_MIN;
}

/** How long ago, in plain words: "4 min", "3 h", "2 days". */
export function timeAgo(ts: string, now: Date): string {
  const minutes = minutesSince(ts, now);
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)} h`;
  return `${Math.round(minutes / (24 * 60))} days`;
}

/** Clock time in the phone's own format: "14:05" or "2:05 PM". */
export function clockTime(ts: string): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
