import { describe, expect, it } from 'vitest';
import { rainExpected, skyOf, toWeather, whenLabel, type Weather } from './weather';

describe('skyOf', () => {
  it('maps WMO weather codes to what the corner draws', () => {
    expect([0, 2, 45, 53, 63, 81, 95].map(skyOf)).toEqual(['clear', 'cloudy', 'fog', 'drizzle', 'rain', 'rain', 'storm']);
  });
});

describe('rainExpected (rule 3)', () => {
  const w = (rainChance: number, rainMm: number): Weather => ({ tempC: 27, sky: 'cloudy', isDay: true, rainChance, rainMm, rainFrom: null, peakAt: null });
  it('needs rain that is both likely (60 %) and enough for drains (5 mm)', () => {
    expect(rainExpected(w(60, 5))).toBe(true);
    expect(rainExpected(w(100, 2.8))).toBe(false); // near-certain drizzle, like 6 Dec 2026
    expect(rainExpected(w(40, 12))).toBe(false); // heavy but unlikely
  });
});

describe('toWeather', () => {
  it('takes the highest hourly chance and the total rain over 24 h, ignoring missing hours', () => {
    const w = toWeather({
      current: { temperature_2m: 27.4, weather_code: 3, is_day: 0 },
      hourly: { time: ['2026-12-06T11:00', '2026-12-06T12:00', '2026-12-06T13:00', '2026-12-06T14:00'],
        precipitation_probability: [10, null, 85, 40], precipitation: [0, 0.4, 2.1, null] },
    });
    expect(w).toEqual({ tempC: 27, sky: 'cloudy', isDay: false, rainChance: 85, rainMm: 2.5, rainFrom: '2026-12-06T13:00', peakAt: '2026-12-06T13:00' });
  });

  it('rounds and populates humidity, wind speed, and wind direction when present', () => {
    const w = toWeather({
      current: {
        temperature_2m: 29.6,
        weather_code: 0,
        is_day: 1,
        relative_humidity_2m: 78.6,
        wind_speed_10m: 14.3,
        wind_direction_10m: 214.7,
      },
      hourly: {
        time: ['2026-12-06T11:00'],
        precipitation_probability: [0],
        precipitation: [0],
      },
    });
    expect(w.humidityPct).toBe(79);
    expect(w.windKmh).toBe(14);
    expect(w.windDeg).toBe(215);
  });

  it('omits extended humidity and wind fields gracefully when absent or null', () => {
    const w = toWeather({
      current: {
        temperature_2m: 28,
        weather_code: 1,
        is_day: 1,
        relative_humidity_2m: null,
        wind_speed_10m: undefined,
      },
      hourly: {
        time: ['2026-12-06T11:00'],
        precipitation_probability: [0],
        precipitation: [0],
      },
    });
    expect(w.humidityPct).toBeUndefined();
    expect(w.windKmh).toBeUndefined();
    expect(w.windDeg).toBeUndefined();
    expect('humidityPct' in w).toBe(false);
    expect('windKmh' in w).toBe(false);
    expect('windDeg' in w).toBe(false);
  });
});

describe('whenLabel', () => {
  it('says the time today, or adds "tomorrow"', () => {
    const now = new Date('2026-12-05T22:15:00Z');
    expect(whenLabel('2026-12-05T23:00', now)).toBe('23:00');
    expect(whenLabel('2026-12-06T12:00', now)).toBe('12:00 tomorrow');
  });
});
