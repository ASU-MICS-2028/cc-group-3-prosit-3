/** The last good snapshot per neighbourhood, kept on the phone for when the server can't be reached. */
import type { Snapshot } from './types';

export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>;

const keyFor = (neighbourhood: string) => `smartcity:last:${neighbourhood}`;

/** localStorage, or null where the browser blocks it (private mode, some webviews). */
export function browserStore(): KeyValueStore | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function saveSnapshot(store: KeyValueStore | null, snapshot: Snapshot): void {
  try {
    store?.setItem(keyFor(snapshot.neighbourhood), JSON.stringify(snapshot));
  } catch {
    // Storage full or blocked: the app still works, it just can't show old readings offline.
  }
}

export function readSnapshot(store: KeyValueStore | null, neighbourhood: string): Snapshot | null {
  try {
    const raw = store?.getItem(keyFor(neighbourhood));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isSnapshotLike(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function isSnapshotLike(x: unknown): x is Snapshot {
  if (typeof x !== 'object' || x === null) return false;
  const s = x as Partial<Snapshot>;
  return Array.isArray(s.readings) && Array.isArray(s.alerts) && typeof s.fetchedAt === 'string';
}
