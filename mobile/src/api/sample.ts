/**
 * Sample data for when no API is set (VITE_API_URL empty). The screen says "Sample data" whenever it shows.
 * Devices are the simulator's fleet (sensors/simulator.py). Values are made up for the demo, not measurements.
 */
import { neighbourhoodOfDevice } from '../lib/neighbourhood';
import type { RawData } from './snapshot';
import type { Domain, Reading } from './types';

const UNITS: Record<Domain, Pick<Reading, 'metric' | 'unit'>> = {
  air_quality: { metric: 'pm25', unit: 'ug/m3' },
  waste: { metric: 'fill_pct', unit: '%' },
  flood: { metric: 'water_level_cm', unit: 'cm' },
};

const DEVICES: { id: string; domain: Domain; value: number }[] = [
  { id: 'aq-jamestown-001', domain: 'air_quality', value: 38 },
  { id: 'aq-makola-001', domain: 'air_quality', value: 42 },
  { id: 'aq-nima-001', domain: 'air_quality', value: 31 },
  { id: 'aq-east-legon-001', domain: 'air_quality', value: 19 },
  { id: 'aq-asylum-down-001', domain: 'air_quality', value: 27 },
  { id: 'wb-makola-001', domain: 'waste', value: 86 },
  { id: 'wb-makola-002', domain: 'waste', value: 54 },
  { id: 'wb-jamestown-001', domain: 'waste', value: 33 },
  { id: 'wb-nima-001', domain: 'waste', value: 61 },
  { id: 'fl-nima-001', domain: 'flood', value: 22 },
  { id: 'fl-asylum-down-001', domain: 'flood', value: 72 },
];

const MINUTE_MS = 60_000;

/** RFC 3339 without milliseconds, as the contract's examples are written. */
function utc(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function sampleData(neighbourhood: string, now: Date): RawData {
  const ts = utc(new Date(now.getTime() - MINUTE_MS));

  const readings: Reading[] = DEVICES.filter((d) => neighbourhoodOfDevice(d.id) === neighbourhood).map(
    (d, i) => ({
      device_id: d.id,
      domain: d.domain,
      ...UNITS[d.domain],
      value: d.value,
      ts,
      seq: 1000 + i,
      source: 'simulator',
    }),
  );

  const alerts = [
    {
      id: 'sample-1',
      kind: 'flood_warning',
      domain: 'flood',
      neighbourhood: 'asylum-down',
      device_id: 'fl-asylum-down-001',
      opened_at: utc(new Date(now.getTime() - 25 * MINUTE_MS)),
      status: 'open',
      reason: 'Drain level 72 cm, at or above the 60 cm warning line', // same wording as api/alerts.py
    },
  ];

  return { readings, alerts };
}
