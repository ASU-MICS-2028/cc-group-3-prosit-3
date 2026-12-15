import { describe, expect, it } from 'vitest';
import type { Domain, Reading } from '../api';
import type { AllDomainsLive } from '../shell/nav';
import type { Weather } from '../weather';
import {
  buildOverviewBubbles,
  filterByDeviceByLocation,
  filterReadingsByLocation,
  latestReadingsForLocation,
} from './overviewFilter';

const NOW = Date.parse('2026-12-15T10:00:00Z');
const FRESH_TS = '2026-12-15T09:59:00Z';
const STALE_TS = '2026-12-15T09:40:00Z';

function makeReading(
  device_id: string,
  domain: Domain,
  value: number,
  ts = FRESH_TS,
): Reading {
  const metric = domain === 'air_quality' ? 'pm25' : domain === 'flood' ? 'water_level_cm' : 'fill_pct';
  const unit = domain === 'air_quality' ? 'µg/m³' : domain === 'flood' ? 'cm' : '%';
  return { device_id, domain, metric, value, unit, ts, seq: 1 };
}

function makeLiveFixture(): AllDomainsLive {
  const aqMakola = makeReading('aq-makola-001', 'air_quality', 41.2);
  const aqNima = makeReading('aq-nima-001', 'air_quality', 62.5);
  const aqAsylum = makeReading('aq-asylum-down-001', 'air_quality', 22.0);
  const aqMadina = makeReading('aq-madina-001', 'air_quality', 19.4);
  const aqEastLegon = makeReading('aq-east-legon-001', 'air_quality', 15.0);
  const aqJamestown = makeReading('aq-jamestown-001', 'air_quality', 28.1);

  const flNima = makeReading('fl-nima-001', 'flood', 54.0);
  const flAsylum = makeReading('fl-asylum-down-001', 'flood', 64.2);

  const wbMakola1 = makeReading('wb-makola-001', 'waste', 93);
  const wbMakola2 = makeReading('wb-makola-002', 'waste', 68);
  const wbNima = makeReading('wb-nima-001', 'waste', 76);
  const wbJamestown = makeReading('wb-jamestown-001', 'waste', 42);

  const airLatest = {
    'aq-makola-001': aqMakola,
    'aq-nima-001': aqNima,
    'aq-asylum-down-001': aqAsylum,
    'aq-madina-001': aqMadina,
    'aq-east-legon-001': aqEastLegon,
    'aq-jamestown-001': aqJamestown,
  };
  const floodLatest = {
    'fl-nima-001': flNima,
    'fl-asylum-down-001': flAsylum,
  };
  const wasteLatest = {
    'wb-makola-001': wbMakola1,
    'wb-makola-002': wbMakola2,
    'wb-nima-001': wbNima,
    'wb-jamestown-001': wbJamestown,
  };

  return {
    byDomain: {
      air_quality: Object.fromEntries(Object.entries(airLatest).map(([id, r]) => [id, [r]])),
      flood: Object.fromEntries(Object.entries(floodLatest).map(([id, r]) => [id, [r]])),
      waste: Object.fromEntries(Object.entries(wasteLatest).map(([id, r]) => [id, [r]])),
    },
    lastSeenByDomain: {
      air_quality: airLatest,
      flood: floodLatest,
      waste: wasteLatest,
    },
    allLatest: [...Object.values(airLatest), ...Object.values(floodLatest), ...Object.values(wasteLatest)],
    updatedAt: new Date(NOW),
    mode: 'push',
    error: null,
  };
}

const DRY_WEATHER: Weather = {
  tempC: 30,
  sky: 'clear',
  isDay: true,
  rainChance: 10,
  rainMm: 0,
  rainFrom: null,
  peakAt: null,
};

const RAINY_WEATHER: Weather = {
  tempC: 26,
  sky: 'rain',
  isDay: true,
  rainChance: 80,
  rainMm: 9.4,
  rainFrom: '2026-12-15T14:00',
  peakAt: '2026-12-15T15:00',
};

describe('filterReadingsByLocation', () => {
  it('returns all devices sorted worst-first when selectedLocation is "all"', () => {
    const live = makeLiveFixture();
    const res = filterReadingsByLocation(live.lastSeenByDomain.waste, 'all');
    expect(res.map((r) => r.device_id)).toEqual([
      'wb-makola-001',
      'wb-nima-001',
      'wb-makola-002',
      'wb-jamestown-001',
    ]);
  });

  it('scopes to Makola (has air + 2 waste bins, no flood drain)', () => {
    const live = makeLiveFixture();
    expect(filterReadingsByLocation(live.lastSeenByDomain.air_quality, 'makola').map((r) => r.device_id)).toEqual([
      'aq-makola-001',
    ]);
    expect(filterReadingsByLocation(live.lastSeenByDomain.waste, 'makola').map((r) => r.device_id)).toEqual([
      'wb-makola-001',
      'wb-makola-002',
    ]);
    expect(filterReadingsByLocation(live.lastSeenByDomain.flood, 'makola')).toEqual([]);
  });

  it('scopes to Nima (all 3 domains present)', () => {
    const live = makeLiveFixture();
    expect(filterReadingsByLocation(live.lastSeenByDomain.air_quality, 'nima').map((r) => r.device_id)).toEqual([
      'aq-nima-001',
    ]);
    expect(filterReadingsByLocation(live.lastSeenByDomain.flood, 'nima').map((r) => r.device_id)).toEqual([
      'fl-nima-001',
    ]);
    expect(filterReadingsByLocation(live.lastSeenByDomain.waste, 'nima').map((r) => r.device_id)).toEqual([
      'wb-nima-001',
    ]);
  });

  it('scopes to Madina (air only; empty for flood and waste)', () => {
    const live = makeLiveFixture();
    expect(filterReadingsByLocation(live.lastSeenByDomain.air_quality, 'madina').map((r) => r.device_id)).toEqual([
      'aq-madina-001',
    ]);
    expect(filterReadingsByLocation(live.lastSeenByDomain.flood, 'madina')).toEqual([]);
    expect(filterReadingsByLocation(live.lastSeenByDomain.waste, 'madina')).toEqual([]);
  });

  it('scopes to Asylum Down (air + flood, no waste)', () => {
    const live = makeLiveFixture();
    expect(filterReadingsByLocation(live.lastSeenByDomain.air_quality, 'asylum-down').map((r) => r.device_id)).toEqual([
      'aq-asylum-down-001',
    ]);
    expect(filterReadingsByLocation(live.lastSeenByDomain.flood, 'asylum-down').map((r) => r.device_id)).toEqual([
      'fl-asylum-down-001',
    ]);
    expect(filterReadingsByLocation(live.lastSeenByDomain.waste, 'asylum-down')).toEqual([]);
  });
});

describe('filterByDeviceByLocation', () => {
  it('returns every device for "all" and narrows to matching slugs for a place', () => {
    const live = makeLiveFixture();
    expect(Object.keys(filterByDeviceByLocation(live.byDomain.waste, 'all'))).toHaveLength(4);
    expect(Object.keys(filterByDeviceByLocation(live.byDomain.waste, 'makola'))).toEqual([
      'wb-makola-001',
      'wb-makola-002',
    ]);
    expect(Object.keys(filterByDeviceByLocation(live.byDomain.flood, 'madina'))).toEqual([]);
    expect(Object.keys(filterByDeviceByLocation(live.byDomain.flood, 'asylum-down'))).toEqual([
      'fl-asylum-down-001',
    ]);
  });
});

describe('latestReadingsForLocation', () => {
  it('prefers newer pushed readings in byDevice over older lastSeen entries', () => {
    const oldReading = makeReading('fl-nima-001', 'flood', 30, '2026-12-15T09:50:00Z');
    const newerReading = makeReading('fl-nima-001', 'flood', 61.5, FRESH_TS);
    const out = latestReadingsForLocation(
      { 'fl-nima-001': [oldReading, newerReading] },
      { 'fl-nima-001': oldReading },
      'nima',
    );
    expect(out).toHaveLength(1);
    expect(out[0].value).toBe(61.5);
  });
});

describe('buildOverviewBubbles', () => {
  it('reports worst citywide values across all domains for "all" plus dry temp bubble', () => {
    const bubbles = buildOverviewBubbles(makeLiveFixture(), 'all', DRY_WEATHER, NOW);
    expect(bubbles).toHaveLength(4);
    expect(bubbles.map((b) => [b.id, b.value, b.unit, b.tone])).toEqual([
      ['air', '62.5', 'µg/m³', 'danger'],
      ['flood', '64.2', 'cm', 'danger'],
      ['waste', '93', '%', 'danger'],
      ['weather', '30', '°C', 'normal'],
    ]);
  });

  it('marks Drain Level as "—" for Makola (air + waste, no flood)', () => {
    const bubbles = buildOverviewBubbles(makeLiveFixture(), 'makola', RAINY_WEATHER, NOW);
    expect(bubbles.map((b) => [b.id, b.value, b.tone])).toEqual([
      ['air', '41.2', 'watch'],
      ['flood', '—', 'muted'],
      ['waste', '93', 'danger'],
      ['weather', '9.4', 'watch'],
    ]);
    expect(bubbles.find((b) => b.id === 'flood')?.hint).toContain('Makola');
    expect(bubbles.find((b) => b.id === 'weather')?.label).toBe('24h Rain');
  });

  it('populates all 3 sensor bubbles for Nima', () => {
    const bubbles = buildOverviewBubbles(makeLiveFixture(), 'nima', DRY_WEATHER, NOW);
    expect(bubbles.map((b) => [b.id, b.value, b.tone])).toEqual([
      ['air', '62.5', 'danger'],
      ['flood', '54', 'watch'],
      ['waste', '76', 'watch'],
      ['weather', '30', 'normal'],
    ]);
  });

  it('populates only Air PM2.5 for Madina and marks Drain Level & Waste Bins as "—"', () => {
    const bubbles = buildOverviewBubbles(makeLiveFixture(), 'madina', null, NOW);
    expect(bubbles).toHaveLength(3);
    expect(bubbles.map((b) => [b.id, b.value, b.tone])).toEqual([
      ['air', '19.4', 'normal'],
      ['flood', '—', 'muted'],
      ['waste', '—', 'muted'],
    ]);
  });

  it('populates Air + Flood for Asylum Down and marks Waste Bins as "—"', () => {
    const bubbles = buildOverviewBubbles(makeLiveFixture(), 'asylum-down', DRY_WEATHER, NOW);
    expect(bubbles.map((b) => [b.id, b.value, b.tone])).toEqual([
      ['air', '22', 'normal'],
      ['flood', '64.2', 'danger'],
      ['waste', '—', 'muted'],
      ['weather', '30', 'normal'],
    ]);
  });

  it('dims tone to muted when all matching readings are stale', () => {
    const live = makeLiveFixture();
    const staleMadina = makeReading('aq-madina-001', 'air_quality', 70, STALE_TS);
    live.byDomain.air_quality['aq-madina-001'] = [staleMadina];
    live.lastSeenByDomain.air_quality['aq-madina-001'] = staleMadina;

    const bubbles = buildOverviewBubbles(live, 'madina', null, NOW);
    expect(bubbles[0].value).toBe('70');
    expect(bubbles[0].tone).toBe('muted');
    expect(bubbles[0].hint).toContain('stale');
  });
});
