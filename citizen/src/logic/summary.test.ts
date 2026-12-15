import { describe, expect, it } from 'vitest';
import { previewCity } from '../data/preview';
import type { CityData } from '../data/types';
import { weekCounts } from './drains';
import { rankByAir, summarise } from './summary';

const now = new Date('2026-12-15T04:20:00Z');

describe('summarise', () => {
  it('leads with the flood warning when one is open', () => {
    const s = summarise('asylum-down', previewCity, now);
    expect(s.headline.title).toBe('Flood warning in Asylum Down');
    expect(s.headline.tone).toBe('bad');
    expect(s.todo[0]).toMatch(/moving water/);
    expect(s.drain?.state.id).toBe('warning');
    expect(s.drain?.rising).toBe(true);
  });

  it('leads with the air when nothing else is wrong', () => {
    const s = summarise('east-legon', previewCity, now);
    expect(s.headline.title).toBe('Air is unhealthy for sensitive groups');
    expect(s.alerts).toHaveLength(0);
    expect(s.advisories.map((a) => a.id)).toEqual(['air:aq-east-legon-001']);
  });

  it('lists bins fullest first, with place names', () => {
    const s = summarise('makola', previewCity, now);
    expect(s.bins.map((b) => b.name)).toEqual(['Makola bin 1', 'Makola bin 2']);
  });

  it('does not act on a reading that is days old', () => {
    const s = summarise('madina', previewCity, now);
    expect(s.air?.stale).toBe(true);
    expect(s.advisories).toHaveLength(0);
    expect(s.headline.tone).toBe('good');
  });

  it('says all is calm with nothing to report', () => {
    const calm: CityData = { ...previewCity, openAlerts: [], readings: [] };
    expect(summarise('nima', calm, now).headline.title).toBe('All calm in Nima');
  });
});

describe('weekCounts', () => {
  it('counts the last 7 days of alerts per kind', () => {
    const c = weekCounts([...previewCity.openAlerts, ...previewCity.closedAlerts], 'asylum-down', now);
    expect(c.flood_warning).toBe(11); // 10 closed + 1 open in the captured data
    expect(c.anomaly).toBe(14);
    expect(c.bin_due).toBe(0);
  });
});

describe('rankByAir', () => {
  it('puts fresh readings first, cleanest first, and old ones last', () => {
    const r = rankByAir(previewCity, now);
    expect(r[0].name).toBe('East Legon');
    expect(r[r.length - 1].name).toBe('Madina');
    expect(r[r.length - 1].stale).toBe(true);
  });
});
