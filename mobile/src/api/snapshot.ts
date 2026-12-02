/**
 * Loads what the app shows for one neighbourhood:
 *   GET /readings/latest?neighbourhood=…  and  GET /alerts?status=open
 * Falls back to the last saved snapshot when the server can't be reached. Never throws.
 */
import { neighbourhoodOfDevice } from '../lib/neighbourhood';
import { browserStore, readSnapshot, saveSnapshot, type KeyValueStore } from './cache';
import { ApiError, getJson } from './http';
import type { Snapshot } from './types';
import { isOpenAlert, isReading } from './validate';

export interface RawData {
  readings: unknown;
  alerts: unknown;
}

export interface LoadOptions {
  /** Base URL of the API. Empty: use `sample` instead. */
  apiUrl: string;
  timeoutMs: number;
  sample: (neighbourhood: string, now: Date) => RawData;
  fetchFn?: typeof fetch;
  store?: KeyValueStore | null;
  now?: () => Date;
}

export async function loadSnapshot(neighbourhood: string, options: LoadOptions): Promise<Snapshot> {
  const now = options.now?.() ?? new Date();
  const store = options.store === undefined ? browserStore() : options.store;

  if (!options.apiUrl) {
    const raw = options.sample(neighbourhood, now);
    return { ...build(neighbourhood, raw), fetchedAt: now.toISOString(), source: 'sample' };
  }

  try {
    const raw = await fetchRaw(neighbourhood, options);
    const snapshot: Snapshot = { ...build(neighbourhood, raw), fetchedAt: now.toISOString(), source: 'live' };
    saveSnapshot(store, snapshot);
    return snapshot;
  } catch (error) {
    const message = error instanceof ApiError ? error.message : 'Something went wrong loading readings.';
    return fallback(neighbourhood, store, now, message);
  }
}

async function fetchRaw(neighbourhood: string, options: LoadOptions): Promise<RawData> {
  const base = options.apiUrl.replace(/\/$/, '');
  const fetchFn = options.fetchFn ?? globalThis.fetch.bind(globalThis);
  const query = encodeURIComponent(neighbourhood);

  const [readings, alerts] = await Promise.all([
    getJson(fetchFn, `${base}/readings/latest?neighbourhood=${query}`, options.timeoutMs),
    getJson(fetchFn, `${base}/alerts?status=open`, options.timeoutMs),
  ]);
  return { readings, alerts };
}

function fallback(neighbourhood: string, store: KeyValueStore | null, now: Date, error: string): Snapshot {
  const saved = readSnapshot(store, neighbourhood);
  if (saved) {
    return { ...saved, ...build(neighbourhood, saved), source: 'saved', error };
  }
  return {
    neighbourhood,
    readings: [],
    alerts: [],
    skipped: 0,
    fetchedAt: now.toISOString(),
    source: 'none',
    error,
  };
}

/** Keeps the valid items for this neighbourhood and counts the rest. */
function build(
  neighbourhood: string,
  raw: RawData,
): Pick<Snapshot, 'neighbourhood' | 'readings' | 'alerts' | 'skipped'> {
  const readings = keepValid(raw.readings, isReading);
  const alerts = keepValid(raw.alerts, isOpenAlert);

  return {
    neighbourhood,
    readings: readings.valid.filter((r) => neighbourhoodOfDevice(r.device_id) === neighbourhood),
    alerts: alerts.valid,
    skipped: readings.skipped + alerts.skipped,
  };
}

/** Splits a server body into the items that pass `check` and a count of the rest. A non-list counts as one. */
function keepValid<T>(body: unknown, check: (x: unknown) => x is T): { valid: T[]; skipped: number } {
  if (!Array.isArray(body)) return { valid: [], skipped: 1 };
  const valid = body.filter(check);
  return { valid, skipped: body.length - valid.length };
}
