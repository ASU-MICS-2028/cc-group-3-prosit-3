/**
 * Reports are saved on the phone first and sent from here, so a report made with no signal isn't lost.
 * Pure functions over a list; the hook (useOutbox) owns state and storage.
 */
import type { KeyValueStore } from '../api/cache';
import type { CitizenReport } from '../api/types';

export type OutboxItem =
  | { localId: string; report: CitizenReport; createdAt: string; status: 'waiting'; lastError?: string }
  | { localId: string; report: CitizenReport; createdAt: string; status: 'sent'; id: string; sentAt: string }
  | { localId: string; report: CitizenReport; createdAt: string; status: 'refused'; reason: string };

const KEY = 'smartcity:outbox';

export function newItem(report: CitizenReport, now: Date): OutboxItem {
  return {
    localId: `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    report,
    createdAt: now.toISOString(),
    status: 'waiting',
  };
}

export function readOutbox(store: KeyValueStore | null): OutboxItem[] {
  try {
    const parsed: unknown = JSON.parse(store?.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isOutboxItem) : [];
  } catch {
    return [];
  }
}

/** Returns false when the phone couldn't save (storage full or blocked), so the screen can warn. */
export function writeOutbox(store: KeyValueStore | null, items: OutboxItem[]): boolean {
  if (!store) return false;
  try {
    store.setItem(KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function replaceItem(items: OutboxItem[], updated: OutboxItem): OutboxItem[] {
  return items.map((item) => (item.localId === updated.localId ? updated : item));
}

export const waiting = (items: OutboxItem[]) => items.filter((item) => item.status === 'waiting');

function isOutboxItem(x: unknown): x is OutboxItem {
  if (typeof x !== 'object' || x === null) return false;
  const item = x as Partial<OutboxItem>;
  return (
    typeof item.localId === 'string' &&
    typeof item.createdAt === 'string' &&
    typeof item.report === 'object' &&
    item.report !== null &&
    (item.status === 'waiting' || item.status === 'sent' || item.status === 'refused')
  );
}
