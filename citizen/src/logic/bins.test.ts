import { describe, expect, it } from 'vitest';
import bin1 from '../data/preview/hist-wb-makola-001.json';
import bin2 from '../data/preview/hist-wb-makola-002.json';
import type { HourlyPoint } from '../data/types';
import { binState, fillRatePerHour, fullBy, sinceEmptied } from './bins';

const now = new Date('2026-12-15T04:20:00Z');

describe('bins', () => {
  it('names the state in words', () => {
    expect(binState(30).label).toBe('Has room');
    expect(binState(75).label).toBe('Nearly full');
    expect(binState(92).label).toBe('Full');
  });

  it('counts only the hours since the bin was last emptied', () => {
    const since = sinceEmptied(bin2 as HourlyPoint[]);
    // wb-makola-002 was emptied during the 20:00 hour on 14 Dec
    expect(since[0].hour).toBe('2026-12-14T21:00:00Z');
    expect(since.every((p) => p.avg < 35)).toBe(true);
  });

  it('works out a fill rate and a full-by time from real history', () => {
    const rate = fillRatePerHour(bin2 as HourlyPoint[]);
    expect(rate).toBeGreaterThan(3.5);
    expect(rate).toBeLessThan(4.5);
    const by = fullBy(32.2, rate, now)!;
    const hours = (by.getTime() - now.getTime()) / 3_600_000;
    expect(hours).toBeGreaterThan(12);
    expect(hours).toBeLessThan(17);
  });

  it('says "now" for a full bin and nothing when it is not filling', () => {
    expect(fullBy(91, null, now)).toEqual(now);
    expect(fullBy(40, null, now)).toBeNull();
    const flat = [0, 1, 2, 3].map((i) => ({
      device_id: 'x',
      hour: `2026-12-15T0${i}:00:00Z`,
      avg: 40,
      min: 40,
      max: 40,
      count: 60,
    }));
    expect(fillRatePerHour(flat)).toBeNull();
  });

  it('finds the rate for a bin that is nearly full', () => {
    const rate = fillRatePerHour(bin1 as HourlyPoint[]);
    expect(rate).not.toBeNull();
    expect(fullBy(88.4, rate, now)!.getTime()).toBeGreaterThan(now.getTime());
  });
});
