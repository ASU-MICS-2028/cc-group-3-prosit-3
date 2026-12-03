/**
 * Things the resident sends (reports, alert flags) are saved on the phone first and sent from here, so one made
 * with no signal isn't lost. Pure functions over a list; the hook (useOutbox) owns state and storage.
 */
import type { KeyValueStore } from '../api/cache';
import type { CitizenReport } from '../api/types';

/** One queued item. `P` is what gets sent: a CitizenReport by default, or an AlertFlag payload. */
export type OutboxItem<P = CitizenReport> = { localId: string; payload: P; createdAt: string } & (
  | { status: 'waiting'; lastError?: string }
  | { status: 'sent'; id: string; sentAt: string }
  | { status: 'refused'; reason: string }
);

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

export function readOutbox<P>(store: KeyValueStore | null, key: string): OutboxItem<P>[] {
  try {
    const parsed: unknown = JSON.parse(store?.getItem(key) ?? '[]');
    return Array.isArray(parsed) ? (parsed.filter(isOutboxItem) as OutboxItem<P>[]) : [];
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
