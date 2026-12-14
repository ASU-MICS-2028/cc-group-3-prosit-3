import { describe, expect, it } from 'vitest';
import type { Reading } from './api';
import { SDG11, airNow } from './sdg';

const now = Date.parse('2026-12-14T15:00:00Z');
const pm = (device_id: string, value: number, ts: string): Reading =>
  ({ device_id, domain: 'air_quality', metric: 'pm25', value, unit: 'ug/m3', ts, seq: 1 });

describe('airNow', () => {
  it('averages only the monitors reporting now', () => {
    const latest = [pm('a', 40, '2026-12-14T14:59:30Z'), pm('b', 50, '2026-12-14T14:59:50Z'), pm('madina', 10, '2026-12-06T18:00:00Z')];
    expect(airNow(latest, now)).toEqual({ mean: 45, monitors: 2 });
  });
  it('says nothing when no monitor is reporting', () => {
    expect(airNow([pm('madina', 10, '2026-12-06T18:00:00Z')], now)).toBeNull();
  });
});

describe('SDG11', () => {
  it('never claims full support, and says why for every indicator', () => {
    expect(SDG11.every((i) => i.support !== ('yes' as string) && i.why.length > 10)).toBe(true);
  });
});
