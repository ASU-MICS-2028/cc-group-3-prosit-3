// Weather for the Makola pilot area from Open-Meteo (free for non-commercial use, no key; data CC BY 4.0,
// credited on screen). Fetched by the browser at most every 15 minutes (decision 23-weather-signal).
const MAKOLA = { latitude: 5.549, longitude: -0.207 };
const URL =
  `https://api.open-meteo.com/v1/forecast?latitude=${MAKOLA.latitude}&longitude=${MAKOLA.longitude}` +
  '&current=temperature_2m,weather_code,is_day,relative_humidity_2m,wind_speed_10m,wind_direction_10m' +
  '&hourly=precipitation_probability,precipitation&forecast_hours=24&timezone=GMT';

export type Sky = 'clear' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'storm';

export interface Weather {
  tempC: number;
  sky: Sky;
  isDay: boolean;
  rainChance: number; // highest hourly chance of rain in the next 24 h, %
  rainMm: number; // total rain expected in the next 24 h, mm
  rainFrom: string | null; // first hour (UTC = Accra time) with a 60 % chance or more, e.g. "2026-12-06T12:00"
  peakAt: string | null; // hour with the highest chance
  humidityPct?: number;
  windKmh?: number;
  windDeg?: number;
}

// WMO weather codes (used by Open-Meteo) → what the corner draws.
export function skyOf(code: number): Sky {
  if (code >= 95) return 'storm';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code >= 51 && code <= 57) return 'drizzle';
  if (code === 45 || code === 48) return 'fog';
  if (code === 0 || code === 1) return 'clear';
  return 'cloudy';
}

export const SKY_WORDS: Record<Sky, string> = {
  clear: 'Clear', cloudy: 'Cloudy', fog: 'Hazy', drizzle: 'Drizzle', rain: 'Raining', storm: 'Thunderstorm',
};

// Rule 3: rain that is both likely (an hour with a 60 % chance or more) and enough to matter for drains
// (5 mm or more in 24 h). A near-certain drizzle doesn't open the Flood tab.
export const LIKELY_PCT = 60;
export const ENOUGH_MM = 5;

export function rainExpected(w: Weather): boolean {
  return w.rainChance >= LIKELY_PCT && w.rainMm >= ENOUGH_MM;
}

// Rain likely at all (even light): used for the "Rain from 12:00" note, not for choosing the tab.
export function rainLikely(w: Weather): boolean {
  return w.rainChance >= LIKELY_PCT;
}

// "12:00" today, or "12:00 tomorrow".
export function whenLabel(hour: string, now: Date): string {
  const time = hour.slice(11, 16);
  return hour.slice(0, 10) === now.toISOString().slice(0, 10) ? time : `${time} tomorrow`;
}

interface OpenMeteo {
  current: {
    temperature_2m: number;
    weather_code: number;
    is_day: number;
    relative_humidity_2m?: number | null;
    wind_speed_10m?: number | null;
    wind_direction_10m?: number | null;
  };
  hourly: { time: string[]; precipitation_probability: (number | null)[]; precipitation: (number | null)[] };
}

export function toWeather(d: OpenMeteo): Weather {
  const chances = d.hourly.precipitation_probability.map((p) => p ?? 0);
  const firstLikely = chances.findIndex((p) => p >= LIKELY_PCT);
  const peak = chances.indexOf(Math.max(0, ...chances));
  const weather: Weather = {
    tempC: Math.round(d.current.temperature_2m),
    sky: skyOf(d.current.weather_code),
    isDay: d.current.is_day === 1,
    rainChance: Math.max(0, ...chances),
    rainMm: Math.round(d.hourly.precipitation.reduce<number>((sum, mm) => sum + (mm ?? 0), 0) * 10) / 10,
    rainFrom: firstLikely >= 0 ? d.hourly.time[firstLikely] : null,
    peakAt: peak >= 0 && chances[peak] > 0 ? d.hourly.time[peak] : null,
  };
  if (typeof d.current.relative_humidity_2m === 'number') {
    weather.humidityPct = Math.round(d.current.relative_humidity_2m);
  }
  if (typeof d.current.wind_speed_10m === 'number') {
    weather.windKmh = Math.round(d.current.wind_speed_10m);
  }
  if (typeof d.current.wind_direction_10m === 'number') {
    weather.windDeg = Math.round(d.current.wind_direction_10m);
  }
  return weather;
}

const CACHE_MS = 15 * 60 * 1000;
let cache: { at: number; weather: Weather } | null = null;

// null when the weather service can't be reached: the dashboard then skips rule 3 and hides the corner.
export async function fetchWeather(): Promise<Weather | null> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.weather;
  try {
    const response = await fetch(URL, { signal: AbortSignal.timeout(4000) });
    if (!response.ok) return null;
    const weather = toWeather(await response.json());
    cache = { at: Date.now(), weather };
    return weather;
  } catch {
    return null;
  }
}
