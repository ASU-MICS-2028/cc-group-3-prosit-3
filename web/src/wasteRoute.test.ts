import { describe, expect, it } from 'vitest';
import type { Reading } from './api';
import {
  DEPOT,
  FULL_PCT,
  SHIFT_H,
  computeFillRate,
  currentFill,
  haversineKm,
  planWasteRoute,
} from './wasteRoute';

function makeReadings(
  deviceId: string,
  values: number[],
  startIso = '2026-12-15T10:00:00Z',
  stepMinutes = 10,
): Reading[] {
  const t0 = Date.parse(startIso);
  return values.map((value, i) => ({
    device_id: deviceId,
    domain: 'waste',
    metric: 'fill_pct',
    value,
    unit: '%',
    ts: new Date(t0 + i * stepMinutes * 60_000).toISOString(),
    seq: i + 1,
  }));
}

describe('wasteRoute fill segmentation and rate', () => {
  it('segments the current fill after an emptying drop (>= 20%) and computes OLS slope', () => {
    // Bin reaches 92%, gets emptied down to 12%, then fills +2% every 10 min (= +12 %/h)
    const after = [12, 14, 16, 18, 20, 22, 24, 26, 28, 30];
    const readings = makeReadings('wb-nima-001', [86, 89, 92, ...after]);
    const seg = currentFill(readings);
    expect(seg.map((r) => r.value)).toEqual(after);

    const rate = computeFillRate(seg);
    expect(rate).not.toBeNull();
    expect(rate!).toBeCloseTo(12, 5);
  });

  it('rejects segments with fewer than 10 points (MIN_POINTS in ml/waste.py), flat slopes, or negative slopes', () => {
    const shortSeg = makeReadings('wb-makola-001', [40, 42, 44]);
    const flatSeg = makeReadings('wb-jamestown-001', [50, 50, 50, 50, 50]);
    const fallingSeg = makeReadings('wb-nima-001', [60, 58, 56, 54, 52]);

    const plan = planWasteRoute(
      {
        'wb-makola-001': shortSeg,
        'wb-jamestown-001': flatSeg,
        'wb-nima-001': fallingSeg,
      },
      {
        'wb-makola-001': shortSeg[shortSeg.length - 1],
        'wb-jamestown-001': flatSeg[flatSeg.length - 1],
        'wb-nima-001': fallingSeg[fallingSeg.length - 1],
      },
    );

    const byId = Object.fromEntries(plan.predictions.map((p) => [p.deviceId, p]));
    expect(byId['wb-makola-001'].fillRatePctPerHour).toBeNull();
    expect(byId['wb-makola-001'].hoursToFull).toBeNull();
    expect(byId['wb-makola-001'].due).toBe(false);

    expect(byId['wb-jamestown-001'].hoursToFull).toBeNull();
    expect(byId['wb-jamestown-001'].due).toBe(false);

    expect(byId['wb-nima-001'].hoursToFull).toBeNull();
    expect(byId['wb-nima-001'].due).toBe(false);
    expect(plan.dueCount).toBe(0);
    expect(plan.stops).toEqual([]);
    expect(plan.roundTripKm).toBe(0);
  });

  it('starts a new segment on a >30 min gap or >5% restart jump', () => {
    const t0 = Date.parse('2026-12-15T10:00:00Z');
    const withGap: Reading[] = [
      { device_id: 'wb-nima-001', domain: 'waste', metric: 'fill_pct', value: 40, unit: '%', ts: new Date(t0).toISOString(), seq: 1 },
      { device_id: 'wb-nima-001', domain: 'waste', metric: 'fill_pct', value: 42, unit: '%', ts: new Date(t0 + 40 * 60_000).toISOString(), seq: 2 },
      { device_id: 'wb-nima-001', domain: 'waste', metric: 'fill_pct', value: 44, unit: '%', ts: new Date(t0 + 50 * 60_000).toISOString(), seq: 3 },
    ];
    expect(currentFill(withGap).map((r) => r.value)).toEqual([42, 44]);

    const withJump = makeReadings('wb-nima-001', [30, 32, 42, 44]);
    expect(currentFill(withJump).map((r) => r.value)).toEqual([42, 44]);
  });
});

describe('planWasteRoute predictions and routing', () => {
  it('marks a bin due when predicted to reach 90% within the 12 h shift', () => {
    // +1% every 10 min = +6 %/h. Latest is 66% -> (90 - 66) / 6 = 4 h <= 12 h -> due_soon
    const rising = makeReadings('wb-nima-001', [57, 58, 59, 60, 61, 62, 63, 64, 65, 66]);
    const last = rising[rising.length - 1];
    const plan = planWasteRoute({ 'wb-nima-001': rising }, { 'wb-nima-001': last }, Date.parse(last.ts));

    expect(plan.dueCount).toBe(1);
    const pred = plan.predictions[0];
    expect(pred.placeId).toBe('nima');
    expect(pred.latestPct).toBe(66);
    expect(pred.fillRatePctPerHour).toBeCloseTo(6, 2);
    expect(pred.hoursToFull).toBeCloseTo(4, 2);
    expect(pred.hoursToFull!).toBeLessThanOrEqual(SHIFT_H);
    expect(pred.due).toBe(true);
    expect(pred.status).toBe('due_soon');
    expect(plan.stops).toEqual([DEPOT, 'nima', DEPOT]);
    expect(plan.roundTripKm).toBeCloseTo(2 * haversineKm(DEPOT, 'nima'), 2);
  });

  it('marks a bin >= 90% as collect_now with hoursToFull = 0 even with only 1 reading', () => {
    const single = makeReadings('wb-jamestown-001', [FULL_PCT + 2]);
    const plan = planWasteRoute(
      { 'wb-jamestown-001': [] },
      { 'wb-jamestown-001': single[0] },
    );

    expect(plan.dueCount).toBe(1);
    const pred = plan.predictions[0];
    expect(pred.latestPct).toBe(92);
    expect(pred.fillRatePctPerHour).toBeNull();
    expect(pred.hoursToFull).toBe(0);
    expect(pred.due).toBe(true);
    expect(pred.status).toBe('collect_now');
    expect(plan.stops).toEqual(['makola', 'jamestown', 'makola']);
  });

  it('computes the optimal round-trip ordering from Makola depot across multiple due neighbourhoods', () => {
    // 4 due neighbourhoods: jamestown (south), asylum-down (north), nima (further north), east-legon (far northeast)
    // Optimal loop goes south->north->northeast->back (or exact reverse), never zig-zagging across Makola.
    const j = makeReadings('wb-jamestown-001', [91]);
    const e = makeReadings('wb-east-legon-001', [95]);
    const a = makeReadings('wb-asylum-down-001', [92]);
    const n = makeReadings('wb-nima-001', [93]);

    const plan = planWasteRoute(
      {
        'wb-east-legon-001': e,
        'wb-jamestown-001': j,
        'wb-asylum-down-001': a,
        'wb-nima-001': n,
      },
      {
        'wb-east-legon-001': e[0],
        'wb-jamestown-001': j[0],
        'wb-asylum-down-001': a[0],
        'wb-nima-001': n[0],
      },
    );

    expect(plan.depot).toBe('makola');
    expect(plan.dueCount).toBe(4);
    expect(plan.stops[0]).toBe('makola');
    expect(plan.stops[plan.stops.length - 1]).toBe('makola');
    expect(new Set(plan.stops.slice(1, -1))).toEqual(new Set(['jamestown', 'asylum-down', 'nima', 'east-legon']));

    // Verify the returned route is strictly shorter than a bad zig-zag ordering
    const zigZag =
      haversineKm('makola', 'east-legon') +
      haversineKm('east-legon', 'jamestown') +
      haversineKm('jamestown', 'nima') +
      haversineKm('nima', 'asylum-down') +
      haversineKm('asylum-down', 'makola');
    expect(plan.roundTripKm).toBeLessThan(zigZag);

    // Verify exact total distance matches sum of legs
    let exactKm = 0;
    for (let i = 0; i < plan.stops.length - 1; i++) {
      exactKm += haversineKm(plan.stops[i], plan.stops[i + 1]);
    }
    expect(plan.roundTripKm).toBeCloseTo(exactKm, 2);
  });

  it('returns an empty route and 0 km when no bins are due', () => {
    const slow = makeReadings('wb-nima-001', [20, 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 20.7, 20.8, 20.9]); // +0.6 %/h
    const last = slow[slow.length - 1];
    const plan = planWasteRoute({ 'wb-nima-001': slow }, { 'wb-nima-001': last }, Date.parse(last.ts));

    expect(plan.dueCount).toBe(0);
    expect(plan.stops).toEqual([]);
    expect(plan.roundTripKm).toBe(0);
    expect(plan.predictions[0].due).toBe(false);
    expect(plan.predictions[0].status).toBe('ok');
  });

  // The two rules from ml/waste.py assess() (review of #112).
  it('counts time to full from now, so a silent bin keeps filling', () => {
    const rising = makeReadings('wb-nima-001', [57, 58, 59, 60, 61, 62, 63, 64, 65, 66]); // +6 %/h, 4 h to full
    const last = rising[rising.length - 1];
    const silent3h = Date.parse(last.ts) + 3 * 3_600_000;
    const plan = planWasteRoute({ 'wb-nima-001': rising }, { 'wb-nima-001': last }, silent3h);
    expect(plan.predictions[0].hoursToFull).toBeCloseTo(1, 2);
    const silent6h = Date.parse(last.ts) + 6 * 3_600_000;
    expect(planWasteRoute({ 'wb-nima-001': rising }, { 'wb-nima-001': last }, silent6h).predictions[0].hoursToFull).toBe(0);
  });

  it('borrows the previous fill rate when a sensor restart leaves the current fill too short', () => {
    // 10 readings at +6 %/h up to 66 %, then a restart jump to 80 % with only 2 readings since.
    const readings = makeReadings('wb-nima-001', [57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 80, 81]);
    const last = readings[readings.length - 1];
    const plan = planWasteRoute({ 'wb-nima-001': readings }, { 'wb-nima-001': last }, Date.parse(last.ts));
    const pred = plan.predictions[0];
    expect(pred.fillRatePctPerHour).toBeCloseTo(6, 2);
    expect(pred.hoursToFull).toBeCloseTo(1.5, 2); // (90 - 81) / 6
    expect(pred.due).toBe(true);
  });
});
