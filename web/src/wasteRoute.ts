// Bin fill prediction and collection route: a straight port of ml/waste.py (#33, decisions/33-waste-routes.md),
// so the dashboard shows the same answer the script prints. Change the rules there first, then here.
//   1. Fill rate: a straight line through the readings of the current fill. A fill ends when a truck empties the
//      bin (a drop of 20 points or more), at a gap of more than 30 minutes, or at a jump up of more than 5 points.
//   2. Due: already at 90 %, or predicted to reach 90 % within the next 12 hours.
//   3. Route: the shortest round trip from the depot through every neighbourhood with a due bin.
//      Straight lines between approximate neighbourhood centres: real roads are longer.

export const FULL = 90; // % : "collect now"
export const SHIFT_H = 12; // a bin is due if it will be full within one collection shift
const EMPTIED_DROP = 20;
const MAX_GAP_MS = 30 * 60 * 1000;
const MAX_RISE = 5;
const MIN_POINTS = 10; // readings needed since emptying before we trust a rate
export const DEPOT = 'makola'; // where the truck starts and ends; replace with AMA's real depot

// Approximate neighbourhood centres from ml/waste.py's PLACES (read off a map, not bin positions).
export const PLACES: Record<string, [number, number]> = {
  makola: [5.5486, -0.2068],
  jamestown: [5.5342, -0.2129],
  nima: [5.5843, -0.1964],
  'asylum-down': [5.5689, -0.2063],
  'east-legon': [5.6353, -0.1544],
};

export type Point = [t: number, fill: number]; // [ms since epoch, fill %]

function breaks([t0, f0]: Point, [t1, f1]: Point): boolean {
  return f0 - f1 >= EMPTIED_DROP || t1 - t0 > MAX_GAP_MS || f1 - f0 > MAX_RISE;
}

// readings oldest first → fills, each a run of readings that can share one line.
export function fills(readings: Point[]): Point[][] {
  if (readings.length === 0) return [];
  const out: Point[][] = [[readings[0]]];
  for (let i = 1; i < readings.length; i++) {
    if (breaks(readings[i - 1], readings[i])) out.push([]);
    out[out.length - 1].push(readings[i]);
  }
  return out;
}

// Least-squares line → [rate in %/h, fitted fill at the last reading], or null if too few readings.
export function fillRate(readings: Point[]): [number, number] | null {
  if (readings.length < MIN_POINTS) return null;
  const t0 = readings[0][0];
  const xs = readings.map(([t]) => (t - t0) / 3_600_000);
  const ys = readings.map(([, f]) => f);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  if (sxx === 0) return null;
  const rate = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / sxx;
  return [rate, my + rate * (xs[xs.length - 1] - mx)];
}

// Hours until FULL at this rate; 0 if already there, null if it isn't filling.
export function hoursToFull(fillNow: number, rate: number): number | null {
  if (fillNow >= FULL) return 0;
  if (rate <= 0.05) return null;
  return (FULL - fillNow) / rate;
}

export interface BinState {
  fill: number;
  rate: number | null; // %/h
  rateFrom: 'current fill' | 'previous fill' | null;
  silentH: number; // hours since the last reading
  etaH: number | null; // hours from now to FULL; null = not filling or unknown
  due: boolean;
}

// One bin's state at `now`. A silent bin keeps filling while we can't see it; too few readings in the current
// fill borrows the previous fill's rate (so a bin at 89 % just reset by a sensor restart still counts).
export function assess(readings: Point[], now: number, shiftH = SHIFT_H): BinState {
  const all = fills(readings);
  const current = all[all.length - 1];
  const [lastTs, lastFill] = current[current.length - 1];
  let fit = fillRate(current);
  let rateFrom: BinState['rateFrom'] = 'current fill';
  if (fit === null) {
    const previous = all.slice(0, -1).reverse().find((f) => fillRate(f) !== null);
    fit = previous ? fillRate(previous) : null;
    rateFrom = previous ? 'previous fill' : null;
  }
  const silentH = Math.max(0, (now - lastTs) / 3_600_000);
  if (fit === null) {
    const eta = lastFill >= FULL ? 0 : null;
    return { fill: lastFill, rate: null, rateFrom: null, silentH, etaH: eta, due: eta === 0 };
  }
  const fromLast = hoursToFull(lastFill, fit[0]);
  const eta = fromLast === null ? null : Math.max(0, fromLast - silentH);
  return { fill: lastFill, rate: fit[0], rateFrom, silentH, etaH: eta, due: eta !== null && eta <= shiftH };
}

// Straight-line (great-circle) distance in km.
export function km(a: [number, number], b: [number, number]): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const [la1, lo1, la2, lo2] = [rad(a[0]), rad(a[1]), rad(b[0]), rad(b[1])];
  const h = Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function tourKm(stops: string[], places = PLACES, depot = DEPOT): number {
  const path = [depot, ...stops, depot];
  return path.slice(1).reduce((sum, p, i) => sum + km(places[path[i]], places[p]), 0);
}

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest]));
}

// Shortest round trip from the depot through every stop: every order up to 7 stops, nearest-next beyond.
// A neighbourhood with no known position is left out, so one new place can't stop the plan.
export function bestRoute(stops: string[], places = PLACES, depot = DEPOT): string[] {
  const unique = [...new Set(stops)].filter((s) => s !== depot && s in places);
  if (unique.length <= 7) {
    let best: string[] = [];
    let bestKm = Infinity;
    for (const order of permutations(unique)) {
      const d = tourKm(order, places, depot);
      if (d < bestKm) [best, bestKm] = [order, d];
    }
    return best;
  }
  const route: string[] = [];
  const left = new Set(unique);
  let here = depot;
  while (left.size) {
    here = [...left].reduce((a, b) => (km(places[here], places[b]) < km(places[here], places[a]) ? b : a));
    route.push(here);
    left.delete(here);
  }
  return route;
}

export interface BinPlan {
  bins: Record<string, BinState & { place: string }>; // by device id
  route: string[]; // ordered stops, depot excluded
  path: [number, number][]; // depot → stops → depot, as (lat, lon), for the map's polyline
  totalKm: number;
  depotDue: boolean; // due bins at the depot itself: collected at the start, no trip needed for them
}

// "wb-asylum-down-001" → "asylum-down"
export function placeOfBin(deviceId: string): string {
  return deviceId.split('-').slice(1, -1).join('-');
}

// The whole plan from each bin's readings (oldest first).
export function planBins(readings: Record<string, Point[]>, now: number, shiftH = SHIFT_H): BinPlan {
  const bins: BinPlan['bins'] = {};
  for (const [id, points] of Object.entries(readings)) {
    if (points.length) bins[id] = { ...assess(points, now, shiftH), place: placeOfBin(id) };
  }
  const duePlaces = Object.values(bins).filter((b) => b.due).map((b) => b.place);
  const route = bestRoute(duePlaces);
  const path = route.length ? [DEPOT, ...route, DEPOT].map((p) => PLACES[p]) : [];
  return { bins, route, path, totalKm: route.length ? tourKm(route) : 0, depotDue: duePlaces.includes(DEPOT) };
}
