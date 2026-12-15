import { describe, expect, it } from 'vitest';
import type { Reading } from '../api';
import { devicesAt, nearestWith, placeOfDevice, worstFirst } from './places';

// The real fleet (sensors/simulator.py and sensors/openaq.py).
const AIR = ['aq-jamestown-001', 'aq-makola-001', 'aq-nima-001', 'aq-east-legon-001', 'aq-asylum-down-001', 'aq-madina-001'];
const BINS = ['wb-makola-001', 'wb-makola-002', 'wb-jamestown-001', 'wb-nima-001'];
const DRAINS = ['fl-nima-001', 'fl-asylum-down-001'];

describe('which sensors a place has', () => {
  it('reads the place from a device id, hyphens and all', () => {
    expect(placeOfDevice('fl-asylum-down-001')).toBe('asylum-down');
  });

  it('gives every sensor for All Accra and only local ones for a place', () => {
    expect(devicesAt('all', BINS)).toEqual(BINS);
    expect(devicesAt('makola', BINS)).toEqual(['wb-makola-001', 'wb-makola-002']);
    expect(devicesAt('madina', AIR)).toEqual(['aq-madina-001']);
  });

  it('is empty, not made up, where there is no sensor (the coverage table)', () => {
    expect(devicesAt('makola', DRAINS)).toEqual([]);
    expect(devicesAt('asylum-down', BINS)).toEqual([]);
    expect(devicesAt('east-legon', BINS)).toEqual([]);
    expect(devicesAt('madina', DRAINS)).toEqual([]);
  });

  it('points to the nearest place that has one', () => {
    expect(nearestWith('makola', DRAINS)).toBe('asylum-down');
    expect(nearestWith('east-legon', DRAINS)).toBe('nima');
    expect(nearestWith('all', DRAINS)).toBeNull();
    expect(nearestWith('nima', ['fl-nima-001'])).toBeNull(); // only itself
  });

  it('puts the worst reading first and skips devices with none', () => {
    const r = (device_id: string, value: number) => ({ device_id, value }) as Reading;
    const lastSeen = { 'wb-makola-001': r('wb-makola-001', 40), 'wb-nima-001': r('wb-nima-001', 95) };
    expect(worstFirst(lastSeen, BINS).map((x) => x.device_id)).toEqual(['wb-nima-001', 'wb-makola-001']);
  });
});
