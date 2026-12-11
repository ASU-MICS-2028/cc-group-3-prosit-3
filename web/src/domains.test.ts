import { describe, expect, it } from 'vitest';
import type { Reading } from './api';
import { DOMAINS, accraTime, levelOf, placeOf, sensorLabels, summarise, trendOf } from './domains';

const flood = DOMAINS.flood;
const r = (ts: string, value: number, device_id = 'fl-nima-001'): Reading => ({
  device_id, domain: 'flood', metric: 'water_level_cm', value, unit: 'cm', ts, seq: 1,
});

describe('sensorLabels', () => {
  it('uses just the place when it has one sensor, and numbers them when it has several', () => {
    expect(sensorLabels(DOMAINS.waste, ['wb-makola-001', 'wb-makola-002', 'wb-nima-001'])).toEqual({
      'wb-makola-001': 'Makola · bin 1', 'wb-makola-002': 'Makola · bin 2', 'wb-nima-001': 'Nima',
    });
    expect(placeOf('fl-asylum-down-001')).toBe('Asylum Down');
  });
});

describe('accraTime', () => {
  it('shows Accra time (GMT), whatever the computer clock is set to', () => {
    expect(accraTime(new Date('2026-12-04T09:05:07Z'))).toBe('09:05:07');
  });
});

describe('levelOf', () => {
  it('uses the same lines as the flood alerts: watch from 50 cm, warning from 60 cm', () => {
    expect([49.9, 50, 59.9, 60].map((v) => levelOf(flood, v))).toEqual(['normal', 'watch', 'watch', 'danger']);
  });
  it('uses the EPA PM2.5 categories for air', () => {
    expect([35.4, 35.5, 55.5].map((v) => levelOf(DOMAINS.air_quality, v))).toEqual(['normal', 'watch', 'danger']);
  });
});

describe('trendOf', () => {
  it('compares the newest reading with the one about 15 minutes earlier', () => {
    const rising = [r('2026-12-04T09:40:00Z', 20), r('2026-12-04T09:45:00Z', 22), r('2026-12-04T10:00:00Z', 30)];
    expect(trendOf(flood, rising)).toBe('rising');
    const steady = [r('2026-12-04T09:45:00Z', 20), r('2026-12-04T10:00:00Z', 21)];
    expect(trendOf(flood, steady)).toBe('steady');
  });
  it('says nothing until there are two readings', () => {
    expect(trendOf(flood, [r('2026-12-04T10:00:00Z', 20)])).toBeNull();
  });
});

describe('summarise', () => {
  it('says all is normal', () => {
    const s = summarise(flood, { 'fl-nima-001': [r('2026-12-04T10:00:00Z', 18)], 'fl-asylum-down-001': [r('2026-12-04T10:00:00Z', 25, 'fl-asylum-down-001')] });
    expect(s).toEqual({ level: 'normal', text: 'All 2 drains are normal.' });
  });
  it('leads with danger when any drain is over the warning line', () => {
    const s = summarise(flood, { 'fl-nima-001': [r('2026-12-04T10:00:00Z', 64)], 'fl-asylum-down-001': [r('2026-12-04T10:00:00Z', 55, 'fl-asylum-down-001')] });
    expect(s).toEqual({ level: 'danger', text: '1 drain is over the warning line. See the list.' });
  });
  it('keeps "OK" in capitals for bins', () => {
    const bin = (v: number): Reading => ({ ...r('2026-12-04T10:00:00Z', v, 'wb-nima-001'), domain: 'waste' });
    expect(summarise(DOMAINS.waste, { 'wb-nima-001': [bin(30)] })?.text).toBe('The bin is OK.');
  });
  it('returns nothing when there is no data yet', () => {
    expect(summarise(flood, {})).toBeNull();
  });
});
