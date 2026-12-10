import { describe, expect, it } from 'vitest';
import type { Reading } from './api';
import { ago, isStale, mergeReading, mergeReadings, newestOf, parseReading, smooth, trimAll } from './readings';

const reading = (ts: string, value = 20, device_id = 'fl-nima-001'): Reading => ({
  device_id, domain: 'flood', metric: 'water_level_cm', value, unit: 'cm', ts, seq: 1,
});
const now = Date.parse('2026-12-04T10:00:00Z');

describe('mergeReading', () => {
  it('adds a new live reading to its device', () => {
    const merged = mergeReading({}, reading('2026-12-04T09:59:50Z'), now);
    expect(merged['fl-nima-001']).toHaveLength(1);
  });
  it('ignores a repeat delivery of the same (device_id, ts)', () => {
    const once = mergeReading({}, reading('2026-12-04T09:59:50Z'), now);
    const twice = mergeReading(once, reading('2026-12-04T09:59:50Z'), now);
    expect(twice['fl-nima-001']).toHaveLength(1);
  });
  it('keeps readings in time order even if they arrive out of order', () => {
    let m = mergeReading({}, reading('2026-12-04T09:59:50Z', 30), now);
    m = mergeReading(m, reading('2026-12-04T09:59:40Z', 25), now);
    expect(m['fl-nima-001'].map((r) => r.value)).toEqual([25, 30]);
  });
  it('drops readings older than one hour', () => {
    let m = mergeReading({}, reading('2026-12-04T08:30:00Z'), now);
    m = mergeReading(m, reading('2026-12-04T09:59:50Z'), now);
    expect(m['fl-nima-001'].map((r) => r.ts)).toEqual(['2026-12-04T09:59:50Z']);
  });
});

describe('smooth', () => {
  it('averages each reading with the others from the 5 minutes before it', () => {
    const rs = [reading('2026-12-04T09:50:00Z', 10), reading('2026-12-04T09:52:00Z', 20), reading('2026-12-04T09:58:00Z', 30)];
    expect(smooth(rs).map((p) => p.value)).toEqual([10, 15, 30]); // 09:58 is more than 5 min after both earlier ones
  });
});

describe('parseReading', () => {
  it('accepts a contract-shaped reading for the current tab', () => {
    expect(parseReading(JSON.stringify(reading('2026-12-04T09:59:50Z')), 'flood')?.value).toBe(20);
  });
  it('rejects readings for another tab, broken JSON and missing fields', () => {
    expect(parseReading(JSON.stringify(reading('2026-12-04T09:59:50Z')), 'waste')).toBeNull();
    expect(parseReading('not json', 'flood')).toBeNull();
    expect(parseReading(JSON.stringify({ domain: 'flood', device_id: 'x' }), 'flood')).toBeNull();
  });
});

describe('stale readings', () => {
  it('marks a sensor stale after 3 minutes without a reading', () => {
    expect(isStale(reading('2026-12-04T09:58:00Z'), now)).toBe(false);
    expect(isStale(reading('2026-12-04T09:56:00Z'), now)).toBe(true);
  });
  it('says how long ago in plain words', () => {
    expect(ago('2026-12-04T09:56:00Z', now)).toBe('4 min');
    expect(ago('2026-12-03T15:00:00Z', now)).toBe('19 h');
    expect(ago('2026-12-01T10:00:00Z', now)).toBe('3 days');
  });
});

describe("Joseph's review of #75", () => {
  it('ages a silent sensor out of the chart, not only the one that just reported', () => {
    const quiet = reading('2026-12-04T08:50:00Z', 20, 'fl-asylum-down-001'); // over an hour ago
    const live = reading('2026-12-04T09:59:50Z');
    const before = { 'fl-asylum-down-001': [quiet], 'fl-nima-001': [] as typeof quiet[] };
    const after = mergeReading(before, live, now);
    expect(after['fl-asylum-down-001']).toEqual([]);
    expect(trimAll({ 'fl-asylum-down-001': [quiet] }, now)['fl-asylum-down-001']).toEqual([]);
  });
  it('merges an API reply instead of replacing, so newer live readings survive', () => {
    const pushed = { 'fl-nima-001': [reading('2026-12-04T09:59:50Z', 30)] }; // arrived while the API call was in flight
    const apiReply = [reading('2026-12-04T09:58:50Z', 28), reading('2026-12-04T09:59:50Z', 30)]; // older, plus an overlap
    expect(mergeReadings(pushed, apiReply, now)['fl-nima-001'].map((r) => r.value)).toEqual([28, 30]);
  });
  it('keeps the newest last-seen reading per device', () => {
    const newer = { 'fl-nima-001': reading('2026-12-04T09:59:50Z', 30) };
    const older = { 'fl-nima-001': reading('2026-12-04T09:00:00Z', 10) };
    expect(newestOf(newer, older)['fl-nima-001'].value).toBe(30);
  });
});
