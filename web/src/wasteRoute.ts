// Pure TypeScript port of ml/waste.py: bin fill-rate estimation and optimal round-trip collection route from Makola depot.
import type { Reading } from './api';
import { ACCRA_PLACES, placeIdOf, type AccraPlaceId } from './accraPlaces';

export const FULL_PCT = 90;
export const WATCH_PCT = 70;
export const SHIFT_H = 12;
export const EMPTIED_DROP = 20;
export const MAX_GAP_MS = 30 * 60 * 1000;
export const MAX_RISE = 5;
export const MIN_POINTS = 4;
export const DEPOT: AccraPlaceId = 'makola';

const MIN_RATE_PCT_PER_HOUR = 0.1;

export interface BinPrediction {
  deviceId: string;
  placeId: AccraPlaceId;
  latestPct: number;
  fillRatePctPerHour: number | null;
  hoursToFull: number | null;
  due: boolean;
  status: 'collect_now' | 'due_soon' | 'ok';
}

export interface WasteRoutePlan {
  depot: AccraPlaceId;
  stops: AccraPlaceId[]; // e.g. ['makola', 'nima', 'jamestown', 'makola'], or [] if none due
  roundTripKm: number;
  predictions: BinPrediction[];
  dueCount: number;
}

function breaks(prev: Reading, cur: Reading): boolean {
  const dt = Date.parse(cur.ts) - Date.parse(prev.ts);
  return prev.value - cur.value >= EMPTIED_DROP || dt > MAX_GAP_MS || cur.value - prev.value > MAX_RISE;
}

/** Return the continuous readings of the current fill (since the last emptying, gap > 30 min, or restart jump > 5 %). */
export function currentFill(readings: Reading[]): Reading[] {
  if (readings.length === 0) return [];
  const sorted = [...readings].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  let start = 0;
  for (let i = 1; i < sorted.length; i++) {
    if (breaks(sorted[i - 1], sorted[i])) {
      start = i;
    }
  }
  return sorted.slice(start);
}

/** Ordinary least-squares fill slope in %/hour over a single continuous fill segment, or null if too few points. */
export function computeFillRate(segment: Reading[]): number | null {
  if (segment.length < MIN_POINTS) return null;
  const t0 = Date.parse(segment[0].ts);
  const xs = segment.map((r) => (Date.parse(r.ts) - t0) / 3_600_000);
  const ys = segment.map((r) => r.value);
  const n = xs.length;
  const mx = xs.reduce((sum, x) => sum + x, 0) / n;
  const my = ys.reduce((sum, y) => sum + y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    sxx += dx * dx;
    sxy += dx * (ys[i] - my);
  }
  if (sxx === 0) return null;
  return sxy / sxx;
}

/** Great-circle (haversine) distance in km between two canonical Accra neighbourhoods. */
export function haversineKm(a: AccraPlaceId, b: AccraPlaceId): number {
  const p1 = ACCRA_PLACES[a];
  const p2 = ACCRA_PLACES[b];
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(p2.lat - p1.lat);
  const dLon = toRad(p2.lon - p1.lon);
  const lat1 = toRad(p1.lat);
  const lat2 = toRad(p2.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function tourKm(order: AccraPlaceId[], depot: AccraPlaceId = DEPOT): number {
  const path: AccraPlaceId[] = [depot, ...order, depot];
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    total += haversineKm(path[i], path[i + 1]);
  }
  return total;
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  const result: T[][] = [];
  for (let i = 0; i < items.length; i++) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const perm of permutations(rest)) {
      result.push([items[i], ...perm]);
    }
  }
  return result;
}

function bestRouteOrder(nonDepotStops: AccraPlaceId[], depot: AccraPlaceId = DEPOT): { order: AccraPlaceId[]; km: number } {
  if (nonDepotStops.length === 0) return { order: [], km: 0 };
  if (nonDepotStops.length <= 7) {
    let bestOrder = nonDepotStops;
    let bestKm = Infinity;
    for (const perm of permutations(nonDepotStops)) {
      const dist = tourKm(perm, depot);
      if (dist < bestKm) {
        bestKm = dist;
        bestOrder = perm;
      }
    }
    return { order: bestOrder, km: bestKm };
  }
  // Nearest-next fallback if the pilot grows beyond 7 neighbourhoods.
  const remaining = new Set(nonDepotStops);
  const order: AccraPlaceId[] = [];
  let here: AccraPlaceId = depot;
  while (remaining.size > 0) {
    let nearest: AccraPlaceId | null = null;
    let nearestKm = Infinity;
    for (const candidate of remaining) {
      const d = haversineKm(here, candidate);
      if (d < nearestKm) {
        nearestKm = d;
        nearest = candidate;
      }
    }
    if (!nearest) break;
    order.push(nearest);
    remaining.delete(nearest);
    here = nearest;
  }
  return { order, km: tourKm(order, depot) };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function planWasteRoute(
  byDevice: Record<string, Reading[]>,
  lastSeen: Record<string, Reading>,
): WasteRoutePlan {
  const deviceIds = [...new Set([...Object.keys(byDevice), ...Object.keys(lastSeen)])].sort();
  const predictions: BinPrediction[] = [];

  for (const deviceId of deviceIds) {
    const placeId = placeIdOf(deviceId);
    if (!placeId) continue;

    const history = byDevice[deviceId] ?? [];
    const newest = lastSeen[deviceId];
    let combined: Reading[];
    if (history.length === 0) {
      if (!newest) continue;
      combined = [newest];
    } else {
      combined = [...history].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
      if (newest && Date.parse(newest.ts) > Date.parse(combined[combined.length - 1].ts)) {
        combined.push(newest);
      }
    }

    const segment = currentFill(combined);
    const latestPct = segment[segment.length - 1].value;
    const rawRate = computeFillRate(segment);

    let rawHoursToFull: number | null;
    if (latestPct >= FULL_PCT) {
      rawHoursToFull = 0;
    } else if (rawRate === null || rawRate <= MIN_RATE_PCT_PER_HOUR) {
      rawHoursToFull = null;
    } else {
      rawHoursToFull = (FULL_PCT - latestPct) / rawRate;
    }

    const due = latestPct >= FULL_PCT || (rawHoursToFull !== null && rawHoursToFull <= SHIFT_H);
    const status: BinPrediction['status'] =
      latestPct >= FULL_PCT ? 'collect_now' : due || latestPct >= WATCH_PCT ? 'due_soon' : 'ok';

    predictions.push({
      deviceId,
      placeId,
      latestPct,
      fillRatePctPerHour: rawRate === null ? null : round2(rawRate),
      hoursToFull: rawHoursToFull === null ? null : round2(rawHoursToFull),
      due,
      status,
    });
  }

  const dueCount = predictions.filter((p) => p.due).length;
  const nonDepotDue = [...new Set(predictions.filter((p) => p.due && p.placeId !== DEPOT).map((p) => p.placeId))];
  const { order, km } = bestRouteOrder(nonDepotDue, DEPOT);
  const stops: AccraPlaceId[] = order.length > 0 ? [DEPOT, ...order, DEPOT] : [];

  return {
    depot: DEPOT,
    stops,
    roundTripKm: round2(km),
    predictions,
    dueCount,
  };
}
