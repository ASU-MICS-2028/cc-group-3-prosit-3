import { describe, expect, it } from 'vitest';
import forecast from '../data/preview/pred-aq-makola-001.json';
import { airBand, isAirAdvisory, summariseForecast } from './air';

describe('airBand', () => {
  it('puts readings on the EPA PM2.5 breakpoints', () => {
    expect(airBand(5).label).toBe('Good');
    expect(airBand(9).label).toBe('Good');
    expect(airBand(9.1).label).toBe('Moderate');
    expect(airBand(35.4).label).toBe('Moderate');
    expect(airBand(52.8).label).toBe('Unhealthy for sensitive groups');
    expect(airBand(60).label).toBe('Unhealthy');
    expect(airBand(200).label).toBe('Very unhealthy');
    expect(airBand(400).label).toBe('Hazardous');
  });

  it('gives every band something to do', () => {
    for (const v of [1, 20, 40, 80, 150, 300]) expect(airBand(v).advice.length).toBeGreaterThan(0);
  });

  it('raises an advisory from "sensitive groups" up', () => {
    expect(isAirAdvisory(35)).toBe(false);
    expect(isAirAdvisory(36)).toBe(true);
  });
});

describe('summariseForecast', () => {
  it('finds the cleanest 3 hours and the worst hour in a real forecast', () => {
    const s = summariseForecast(forecast.points);
    expect(s).not.toBeNull();
    const pm = forecast.points.map((p) => p.pm25);
    expect(s!.worst.pm25).toBe(Math.max(...pm));
    // the cleanest window really is the lowest 3-hour average
    const avgs = pm.slice(0, -2).map((_, i) => (pm[i] + pm[i + 1] + pm[i + 2]) / 3);
    expect(s!.best.avg).toBeCloseTo(Math.min(...avgs));
    expect(Date.parse(s!.best.to) - Date.parse(s!.best.from)).toBe(3 * 3_600_000);
  });

  it('says whether the next hours get worse than now', () => {
    const pts = [60, 62, 64, 20].map((pm25, i) => ({ ts: `2026-12-15T0${i}:00:00Z`, pm25 }));
    expect(summariseForecast(pts, 40)!.trend).toBe('worse');
    expect(summariseForecast(pts, 90)!.trend).toBe('better');
    expect(summariseForecast(pts, 62)!.trend).toBe('steady');
  });

  it('needs at least 3 points', () => {
    expect(summariseForecast([{ ts: '2026-12-15T00:00:00Z', pm25: 3 }])).toBeNull();
  });
});
