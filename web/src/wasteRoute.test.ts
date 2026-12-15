// The same cases as ml/tests/test_waste.py, so the port can't drift from the script.
import { describe, expect, it } from 'vitest';
import { assess, bestRoute, fillRate, fills, hoursToFull, planBins, tourKm, type Point } from './wasteRoute';

const T0 = Date.UTC(2026, 11, 7);
const MIN = 60_000;
const H = 3_600_000;

function series(startFill: number, rateH: number, hours: number, stepMin = 10): Point[] {
  const out: Point[] = [];
  for (let m = 0; m < hours * 60; m += stepMin) out.push([T0 + m * MIN, startFill + (rateH * m) / 60]);
  return out;
}

describe('fill rate', () => {
  it('is the slope of the fill', () => {
    const [rate, fitted] = fillRate(series(10, 6, 3))!;
    expect(rate).toBeCloseTo(6, 6);
    expect(fitted).toBeCloseTo(10 + 6 * (170 / 60), 6);
  });

  it('starts a new fill after emptying, a gap or a restart', () => {
    const emptied = [...series(70, 6, 2), ...[0, 10, 20].map((m): Point => [T0 + 2 * H + m * MIN, 2 + m / 10])];
    expect(fills(emptied).at(-1)![0][1]).toBe(2);
    const before = series(20, 3, 2);
    const afterGap = series(26, 3, 2).map(([t, f]): Point => [t + 5 * H, f + 1]);
    expect(fills([...before, ...afterGap])).toHaveLength(2);
    const jump: Point = [before.at(-1)![0] + MIN, before.at(-1)![1] + 8];
    expect(fills([...before, jump])).toHaveLength(2);
  });

  it('needs ten readings before it trusts a rate', () => {
    expect(fillRate(series(10, 6, 1).slice(0, 5))).toBeNull();
  });

  it('is due now, or within one shift', () => {
    expect(hoursToFull(92, 3)).toBe(0);
    expect(hoursToFull(60, 3)).toBe(10);
    expect(hoursToFull(50, 0)).toBeNull();
  });
});

describe('the review cases from #112', () => {
  it('a silent bin keeps filling from now', () => {
    const readings = series(30, 3, 2);
    const last = readings.at(-1)![0];
    expect(assess(readings, last).due).toBe(false);
    const silent = assess(readings, last + 20 * H);
    expect(silent.due).toBe(true);
    expect(silent.etaH).toBe(0);
    expect(silent.silentH).toBeCloseTo(20, 6);
  });

  it('few readings borrow the previous fill’s rate', () => {
    const previous = series(10, 6, 3);
    const restart = previous.at(-1)![0];
    const current = [30, 31, 32].map((m): Point => [restart + m * MIN, 89 + m / 100]);
    const st = assess([...previous, ...current], current.at(-1)![0]);
    expect(st.rateFrom).toBe('previous fill');
    expect(st.due).toBe(true);
  });
});

describe('route', () => {
  const places: Record<string, [number, number]> = { depot: [0, 0], a: [0, 0.01], b: [0, 0.02], c: [0, 0.03] };

  it('takes the shortest order and beats the given one', () => {
    const route = bestRoute(['c', 'a', 'b'], places, 'depot');
    expect([['a', 'b', 'c'], ['c', 'b', 'a']]).toContainEqual(route);
    expect(tourKm(route, places, 'depot')).toBeLessThan(tourKm(['c', 'a', 'b'], places, 'depot'));
  });

  it('skips the depot, repeats and unknown places', () => {
    expect(bestRoute(['depot', 'a', 'a', 'new-place'], places, 'depot')).toEqual(['a']);
    expect(bestRoute([], places, 'depot')).toEqual([]);
  });

  it('plans the real Accra bins: due ones only, a round trip from Makola', () => {
    const now = T0 + 3 * H;
    const plan = planBins({
      'wb-makola-001': series(85, 6, 3), // already full
      'wb-nima-001': series(70, 3, 3), // ~4 h to full: due
      'wb-jamestown-001': series(5, 2.5, 3), // ~30 h: not due
    }, now);
    expect(plan.bins['wb-nima-001'].due).toBe(true);
    expect(plan.bins['wb-jamestown-001'].due).toBe(false);
    expect(plan.route).toEqual(['nima']);
    expect(plan.depotDue).toBe(true);
    expect(plan.path).toHaveLength(3); // Makola → Nima → Makola
    expect(plan.totalKm).toBeCloseTo(8.2663, 3); // ml/waste.py: tour_km(['nima'])
  });

  it('gives the same four-stop route and distance as ml/waste.py', () => {
    const route = bestRoute(['nima', 'jamestown', 'east-legon', 'asylum-down']);
    expect(route).toEqual(['jamestown', 'asylum-down', 'nima', 'east-legon']);
    expect(tourKm(route)).toBeCloseTo(26.2801, 3);
  });
});
