import { describe, expect, it } from 'vitest';
import {
  aReading,
  anAlert,
  fakeFetch,
  memoryStore,
  networkDown,
  neverAnswers,
  NOW,
  respondJson,
} from '../test/fixtures';
import { sampleData } from './sample';
import { loadSnapshot, type LoadOptions } from './snapshot';
import type { Snapshot } from './types';

const live = (change: Partial<LoadOptions>): LoadOptions => ({
  apiUrl: 'http://api.test',
  timeoutMs: 1000,
  sample: sampleData,
  now: () => NOW,
  store: null,
  ...change,
});

describe('loadSnapshot without an API', () => {
  it('shows sample data and says so', async () => {
    const snapshot = await loadSnapshot('asylum-down', live({ apiUrl: '' }));

    expect(snapshot.source).toBe('sample');
    expect(snapshot.readings.map((r) => r.device_id).sort()).toEqual([
      'aq-asylum-down-001',
      'fl-asylum-down-001',
    ]);
    expect(snapshot.alerts).toHaveLength(1);
    expect(snapshot.skipped).toBe(0);
  });
});

describe('loadSnapshot with the API up', () => {
  it('keeps only this neighbourhood and saves the result', async () => {
    const store = memoryStore();
    const fetchFn = fakeFetch({
      '/readings/latest': respondJson([aReading(), aReading({ device_id: 'aq-makola-001' })]),
      '/alerts': respondJson([anAlert()]),
    });

    const snapshot = await loadSnapshot('nima', live({ fetchFn, store }));

    expect(snapshot.source).toBe('live');
    expect(snapshot.readings.map((r) => r.device_id)).toEqual(['aq-nima-001']);
    expect(snapshot.alerts).toHaveLength(1);
    expect(store.getItem('smartcity:last:nima')).not.toBeNull();
  });

  it('leaves out and counts items that break the contract', async () => {
    const fetchFn = fakeFetch({
      '/readings/latest': respondJson([aReading(), aReading({ value: 'high' })]),
      '/alerts': respondJson([anAlert({ reason: '' })]),
    });

    const snapshot = await loadSnapshot('nima', live({ fetchFn }));

    expect(snapshot.readings).toHaveLength(1);
    expect(snapshot.alerts).toHaveLength(0);
    expect(snapshot.skipped).toBe(2);
  });

  it('counts a body that is not a list as one bad item', async () => {
    const fetchFn = fakeFetch({
      '/readings/latest': respondJson({ error: 'oops' }),
      '/alerts': respondJson([]),
    });

    const snapshot = await loadSnapshot('nima', live({ fetchFn }));

    expect(snapshot.source).toBe('live');
    expect(snapshot.skipped).toBe(1);
  });
});

describe('loadSnapshot with the API down', () => {
  const saved: Snapshot = {
    neighbourhood: 'nima',
    readings: [aReading() as never],
    alerts: [],
    fetchedAt: '2026-12-01T09:00:00Z',
    source: 'live',
    skipped: 0,
  };

  it('shows the saved readings with their original time', async () => {
    const store = memoryStore();
    store.setItem('smartcity:last:nima', JSON.stringify(saved));
    const fetchFn = fakeFetch({ '/readings/latest': networkDown, '/alerts': networkDown });

    const snapshot = await loadSnapshot('nima', live({ fetchFn, store }));

    expect(snapshot.source).toBe('saved');
    expect(snapshot.fetchedAt).toBe('2026-12-01T09:00:00Z');
    expect(snapshot.readings).toHaveLength(1);
    expect(snapshot.error).toMatch(/Can't reach/);
  });

  it('explains a 503 and has nothing to show when nothing was saved', async () => {
    const fetchFn = fakeFetch({
      '/readings/latest': respondJson({ error: 'database unavailable' }, 503),
      '/alerts': respondJson([]),
    });

    const snapshot = await loadSnapshot('nima', live({ fetchFn, store: memoryStore() }));

    expect(snapshot.source).toBe('none');
    expect(snapshot.error).toMatch(/database is down/);
  });

  it('ignores a saved copy that is corrupted', async () => {
    const store = memoryStore();
    store.setItem('smartcity:last:nima', '{not json');
    const fetchFn = fakeFetch({ '/readings/latest': networkDown, '/alerts': networkDown });

    const snapshot = await loadSnapshot('nima', live({ fetchFn, store }));

    expect(snapshot.source).toBe('none');
  });

  it('gives up on a server that never answers', async () => {
    const snapshot = await loadSnapshot('nima', live({ fetchFn: neverAnswers, timeoutMs: 20 }));

    expect(snapshot.source).toBe('none');
    expect(snapshot.error).toMatch(/too long/);
  });
});
