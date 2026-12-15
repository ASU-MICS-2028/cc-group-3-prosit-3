// The overview cards follow the picked place and never borrow another place's numbers.
import { describe, expect, it } from 'vitest';
import type { Alert, Reading } from '../api';
import type { LiveReadings } from '../useLiveReadings';
import { planBins, type Point } from '../wasteRoute';
import { airStation, binsAt, etaWords, floodAlertsAt, sensorsAt } from './cardData';

const NOW = Date.UTC(2026, 11, 15, 9, 0);
const MIN = 60_000;

function reading(device_id: string, value: number, minutesAgo: number): Reading {
  return { device_id, value, domain: 'flood', metric: 'water_level_cm', unit: 'cm', ts: new Date(NOW - minutesAgo * MIN).toISOString(), seq: 1 };
}

function live(readings: Reading[]): LiveReadings {
  const byDevice: Record<string, Reading[]> = {};
  for (const r of readings) (byDevice[r.device_id] ??= []).push(r);
  const lastSeen = Object.fromEntries(Object.entries(byDevice).map(([id, rs]) => [id, rs.at(-1)!]));
  return { byDevice, lastSeen, updatedAt: null, mode: 'push', error: null };
}

const drains = live([
  reading('fl-nima-001', 40, 14), reading('fl-nima-001', 62, 1),
  reading('fl-asylum-down-001', 30, 1),
]);

describe('sensorsAt', () => {
  it('shows a place its own gauge with level and trend', () => {
    const s = sensorsAt('flood', 'nima', drains, NOW);
    expect(s.kind).toBe('sensors');
    if (s.kind !== 'sensors') return;
    expect(s.sensors.map((x) => x.id)).toEqual(['fl-nima-001']);
    expect(s.sensors[0].level).toBe('danger'); // 62 cm: over the 60 cm warning line
    expect(s.sensors[0].trend).toBe('rising');
  });

  it('says Makola has no drain gauge and points to Asylum Down', () => {
    expect(sensorsAt('flood', 'makola', drains, NOW)).toEqual({ kind: 'empty', nearest: 'asylum-down' });
  });

  it('waits, instead of saying "no sensor", before anything has loaded', () => {
    expect(sensorsAt('flood', 'makola', live([]), NOW)).toEqual({ kind: 'waiting' });
  });

  it('puts the worst first on All Accra and a silent gauge last', () => {
    const withSilent = live([reading('fl-nima-001', 70, 10), reading('fl-asylum-down-001', 30, 1)]);
    const s = sensorsAt('flood', 'all', withSilent, NOW);
    if (s.kind !== 'sensors') throw new Error(s.kind);
    expect(s.sensors.map((x) => [x.id, x.stale])).toEqual([['fl-asylum-down-001', false], ['fl-nima-001', true]]);
    expect(airStation(s)).toBe('fl-asylum-down-001');
  });
});

describe('floodAlertsAt', () => {
  const alerts = [
    { id: 'a', domain: 'flood', status: 'open', neighbourhood: 'nima' },
    { id: 'b', domain: 'flood', status: 'closed', neighbourhood: 'nima' },
    { id: 'c', domain: 'waste', status: 'open', neighbourhood: 'nima' },
    { id: 'd', domain: 'flood', status: 'open', neighbourhood: 'asylum-down' },
  ] as Alert[];

  it('counts open flood alerts at the place, or everywhere', () => {
    expect(floodAlertsAt('nima', alerts).map((a) => a.id)).toEqual(['a']);
    expect(floodAlertsAt('all', alerts).map((a) => a.id)).toEqual(['a', 'd']);
    expect(floodAlertsAt('makola', alerts)).toEqual([]);
  });
});

describe('bins', () => {
  const series = (start: number, rateH: number): Point[] =>
    Array.from({ length: 18 }, (_, i): Point => [NOW - (17 - i) * 10 * MIN, start + (rateH * i * 10) / 60]);
  const plan = planBins({ 'wb-makola-001': series(80, 6), 'wb-makola-002': series(20, 4), 'wb-nima-001': series(30, 0) }, NOW);

  it('lists the place’s bins fullest first, none where there are none', () => {
    expect(binsAt('makola', plan).map((b) => b.id)).toEqual(['wb-makola-001', 'wb-makola-002']);
    expect(binsAt('asylum-down', plan)).toEqual([]);
    expect(binsAt('all', null)).toEqual([]);
  });

  it('says when a bin will be full in plain words', () => {
    expect(etaWords({ etaH: 0, rate: 6 })).toBe('full now');
    expect(etaWords({ etaH: 0.4, rate: 6 })).toBe('full within the hour');
    expect(etaWords({ etaH: 3.25, rate: 6 })).toBe('full in 3.3 h');
    expect(etaWords({ etaH: null, rate: 0 })).toBe('not filling');
    expect(etaWords({ etaH: null, rate: null })).toBe('?');
    expect(etaWords(binsAt('nima', plan)[0])).toBe('not filling');
  });
});
