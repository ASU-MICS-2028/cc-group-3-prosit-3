// SDG 11 (sustainable cities): which indicators our data can support, and which it can't (#39).
import type { Reading } from './api';
import { isStale } from './readings';

export type Support = 'partly' | 'no';

export interface Indicator {
  code: string;
  name: string; // the UN indicator, shortened
  support: Support;
  why: string;
}

export const SDG11: Indicator[] = [
  { code: '11.6.2', name: 'Yearly average of fine particles (PM2.5) in cities', support: 'partly',
    why: 'We measure PM2.5 in six places: five simulated monitors and one real station (Madina, with 13 months of history). It is not weighted by population, and only Madina has a full year.' },
  { code: '11.6.1', name: 'Share of city waste collected and managed', support: 'partly',
    why: 'We know when each bin is nearly full and which neighbourhoods need a pickup. We don’t know how much waste the city makes or where it ends up.' },
  { code: '11.5.1', name: 'People affected by disasters, per 100,000', support: 'no',
    why: 'We hold no data about people. Flood warnings aim to lower this number, but we can’t measure whether they do.' },
  { code: '11.2.1', name: 'Easy access to public transport', support: 'no',
    why: 'No transport data (decision 54).' },
  { code: '11.7.1', name: 'Open public space in built-up areas', support: 'no',
    why: 'No land-use data (decision 54).' },
];

// WHO 2021 air quality guideline for the yearly average of PM2.5.
export const WHO_ANNUAL_PM25 = 5;

// Average PM2.5 across the monitors reporting right now. A snapshot, not the yearly average 11.6.2 asks for.
export function airNow(latest: Reading[], now: number): { mean: number; monitors: number } | null {
  const fresh = latest.filter((r) => r.metric === 'pm25' && !isStale(r, now));
  if (fresh.length === 0) return null;
  const mean = fresh.reduce((sum, r) => sum + r.value, 0) / fresh.length;
  return { mean: Math.round(mean * 10) / 10, monitors: fresh.length };
}
