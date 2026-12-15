import { describe, expect, it } from 'vitest';
import type { Alert, Reading } from '../api';
import { alertPlace, sensorRows } from './helpers';  // time-to-full words are tested in cards/cardData.test.ts

describe('page helpers', () => {
  it('finds the place an alert is in, from its device first', () => {
    const a = { device_id: 'fl-asylum-down-001', neighbourhood: 'asylum-down' } as Alert;
    expect(alertPlace(a)).toBe('asylum-down');
    expect(alertPlace({ neighbourhood: 'nima' } as Alert)).toBe('nima');
    expect(alertPlace({ neighbourhood: 'kumasi' } as Alert)).toBeNull();
  });

  it('lists every device and marks the silent ones', () => {
    const now = Date.parse('2026-12-15T10:00:00Z');
    const r = (device_id: string, ts: string) => ({ device_id, ts, value: 1 }) as Reading;
    const rows = sensorRows({
      air_quality: { 'aq-madina-001': r('aq-madina-001', '2026-12-15T09:59:00Z') },
      flood: {},
      waste: { 'wb-makola-002': r('wb-makola-002', '2026-12-15T09:00:00Z'), 'wb-makola-001': r('wb-makola-001', '2026-12-15T09:59:30Z') },
    }, now);
    expect(rows.map((x) => [x.label, x.stale])).toEqual([['Madina', false], ['Makola · bin 1', false], ['Makola · bin 2', true]]);
  });
});
