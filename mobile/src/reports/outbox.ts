/**
 * Reports are saved on the phone first and sent from here, so a report made with no signal isn't lost.
 * Pure functions over a list; the hook (useOutbox) owns state and storage.
 */
import type { KeyValueStore } from '../api/cache';
import type { CitizenReport } from '../api/types';

export type OutboxItem =
  | { localId: string; report: CitizenReport; createdAt: string; status: 'waiting'; lastError?: string }
  // Once sent, only what the resident needs to ask AMA to delete it is kept: no text, no location.
  | {
      localId: string;
      category: CitizenReport['category'];
      createdAt: string;
      status: 'sent';
      id: string;
      sentAt: string;
    }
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
    return Array.isArray(parsed) ? parsed.filter(isOutboxItem).map(forgetSentDetails) : [];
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

/** Also cleans reports saved by an older version of the app, which kept the text and location of sent ones. */
function forgetSentDetails(item: OutboxItem): OutboxItem {
  if (item.status !== 'sent') return item;
  const old = item as { category?: CitizenReport['category']; report?: CitizenReport };
  const category = old.category ?? old.report?.category;
  return category
    ? {
        localId: item.localId,
        category,
        createdAt: item.createdAt,
        status: 'sent',
        id: item.id,
        sentAt: item.sentAt,
      }
    : item;
}

export function sentFrom(
  item: Extract<OutboxItem, { status: 'waiting' }>,
  id: string,
  sentAt: string,
): OutboxItem {
  return {
    localId: item.localId,
    category: item.report.category,
    createdAt: item.createdAt,
    status: 'sent',
    id,
    sentAt,
  };
}

function isOutboxItem(x: unknown): x is OutboxItem {
  if (typeof x !== 'object' || x === null) return false;
  const item = x as { localId?: unknown; createdAt?: unknown; status?: unknown; report?: unknown };
  return (
    typeof item.localId === 'string' &&
    typeof item.createdAt === 'string' &&
    (item.status === 'sent' ? true : typeof item.report === 'object' && item.report !== null) &&
    (item.status === 'waiting' || item.status === 'sent' || item.status === 'refused')
  );
}
