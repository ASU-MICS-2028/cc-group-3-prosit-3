/**
 * Things the resident sends (reports, alert flags) are saved on the phone first and sent from here, so one made
 * with no signal isn't lost. Pure functions over a list; the hook (useOutbox) owns state and storage.
 */
import type { KeyValueStore } from '../api/cache';
import type { CitizenReport } from '../api/types';

/** One queued item. `P` is what gets sent: a CitizenReport by default, or an AlertFlag payload. */
export type OutboxItem<P = CitizenReport> = { localId: string; createdAt: string } & (
  | { status: 'waiting'; payload: P; lastError?: string }
  // Once sent, only what the resident needs to ask AMA to delete it is kept (see KeepWhenSent).
  | { status: 'sent'; payload: Partial<P>; id: string; sentAt: string }
  | { status: 'refused'; payload: P; reason: string }
);

/** What a sent item may keep on the phone: its id and category, never the text or the location. */
export type KeepWhenSent<P> = (payload: P) => Partial<P>;

export type WaitingItem<P = CitizenReport> = Extract<OutboxItem<P>, { status: 'waiting' }>;

export const REPORTS_KEY = 'smartcity:outbox';
export const FLAGS_KEY = 'smartcity:flags';

export function newItem<P>(payload: P, now: Date): WaitingItem<P> {
  return {
    localId: `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    payload,
    createdAt: now.toISOString(),
    status: 'waiting',
  };
}

export function readOutbox<P>(
  store: KeyValueStore | null,
  key: string,
  keepWhenSent?: KeepWhenSent<P>,
): OutboxItem<P>[] {
  try {
    const parsed: unknown = JSON.parse(store?.getItem(key) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    const items = parsed.filter(isOutboxItem) as OutboxItem<P>[];
    // Also cleans items saved by an older version, which kept the text and location of sent ones.
    return keepWhenSent ? items.map((item) => forget(item, keepWhenSent)) : items;
  } catch {
    return [];
  }
}

/** Returns false when the phone couldn't save (storage full or blocked), so the screen can warn. */
export function writeOutbox<P>(store: KeyValueStore | null, key: string, items: OutboxItem<P>[]): boolean {
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function replaceItem<P>(items: OutboxItem<P>[], updated: OutboxItem<P>): OutboxItem<P>[] {
  return items.map((item) => (item.localId === updated.localId ? updated : item));
}

export const waiting = <P>(items: OutboxItem<P>[]) =>
  items.filter((item): item is WaitingItem<P> => item.status === 'waiting');

function forget<P>(item: OutboxItem<P>, keep: KeepWhenSent<P>): OutboxItem<P> {
  return item.status === 'sent' ? { ...item, payload: keep(item.payload as P) } : item;
}

function isOutboxItem(x: unknown): x is OutboxItem<unknown> {
  if (typeof x !== 'object' || x === null) return false;
  const item = x as Partial<OutboxItem<unknown>>;
  return (
    typeof item.localId === 'string' &&
    typeof item.createdAt === 'string' &&
    typeof item.payload === 'object' &&
    item.payload !== null &&
    (item.status === 'waiting' || item.status === 'sent' || item.status === 'refused')
  );
}
