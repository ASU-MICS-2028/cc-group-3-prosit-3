// What each overview card shows for the picked place, worked out without React so it can be tested.
// A place with no sensor for a domain gets an empty state that says so, never a number from somewhere else.
import type { Alert, Domain, Reading } from '../api';
import { DOMAINS, levelOf, trendOf, type Level, type Trend } from '../domains';
import { isStale } from '../readings';
import type { LiveReadings } from '../useLiveReadings';
import type { BinPlan } from '../wasteRoute';
import { devicesAt, nearestWith, placeOfDevice, worstFirst, type AccraPlaceId, type SelectedLocation } from './places';

export type AllLive = Record<Domain, LiveReadings>;

export interface SensorNow {
  id: string;
  place: string;
  reading: Reading;
  level: Level;
  trend: Trend | null; // null when stale or not enough history
  stale: boolean;
}

export type CardState =
  | { kind: 'empty'; nearest: AccraPlaceId | null } // this place has no sensor for the domain
  | { kind: 'waiting' } // it has sensors, but nothing has arrived yet
  | { kind: 'sensors'; sensors: SensorNow[] }; // worst first, silent ones last

// The sensors this card covers at this place, worst first, each with its level and trend.
export function sensorsAt(domain: Domain, location: SelectedLocation, live: LiveReadings, now: number): CardState {
  const info = DOMAINS[domain];
  const known = [...new Set([...Object.keys(live.lastSeen), ...Object.keys(live.byDevice)])];
  const ids = devicesAt(location, known);
  if (ids.length === 0) {
    // Nothing loaded at all yet looks the same as "no sensor here": wait rather than claim there is none.
    return known.length === 0 ? { kind: 'waiting' } : { kind: 'empty', nearest: nearestWith(location, known) };
  }
  const newest: Record<string, Reading> = {};
  for (const id of ids) {
    const r = live.byDevice[id]?.at(-1) ?? live.lastSeen[id];
    if (r) newest[id] = r;
  }
  const rows = worstFirst(newest, ids).map((reading): SensorNow => {
    const stale = isStale(reading, now);
    return {
      id: reading.device_id,
      place: placeOfDevice(reading.device_id),
      reading,
      level: levelOf(info, reading.value),
      trend: stale ? null : trendOf(info, live.byDevice[reading.device_id] ?? []),
      stale,
    };
  });
  if (rows.length === 0) return { kind: 'waiting' };
  return { kind: 'sensors', sensors: [...rows.filter((r) => !r.stale), ...rows.filter((r) => r.stale)] };
}

// The air monitor the chart follows: the place's own, or on All Accra the worst one reporting.
export function airStation(state: CardState): string | null {
  return state.kind === 'sensors' ? state.sensors[0].id : null;
}

// Open flood alerts at this place (all of them on All Accra).
export function floodAlertsAt(location: SelectedLocation, alerts: Alert[]): Alert[] {
  return alerts.filter((a) => a.domain === 'flood' && a.status === 'open' && (location === 'all' || a.neighbourhood === location));
}

export interface BinNow {
  id: string;
  fill: number;
  etaH: number | null;
  rate: number | null; // %/h; null = too few readings to fit a line
  due: boolean;
}

// The bins at this place with their predicted time to full, fullest first.
export function binsAt(location: SelectedLocation, plan: BinPlan | null): BinNow[] {
  if (!plan) return [];
  return devicesAt(location, Object.keys(plan.bins))
    .map((id) => ({ id, fill: plan.bins[id].fill, etaH: plan.bins[id].etaH, rate: plan.bins[id].rate, due: plan.bins[id].due }))
    .sort((a, b) => b.fill - a.fill);
}

// "full now", "full in 3.5 h", "not filling", or "?" when there are too few readings to say.
export function etaWords(bin: { etaH: number | null; rate: number | null }): string {
  if (bin.etaH === 0) return 'full now';
  if (bin.etaH === null) return bin.rate === null ? '?' : 'not filling';
  return bin.etaH < 1 ? 'full within the hour' : `full in ${bin.etaH.toFixed(1)} h`;
}
