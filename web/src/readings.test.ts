import { describe, expect, it } from 'vitest';
import type { Reading } from './api';
import { mergeReading, parseReading } from './readings';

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
