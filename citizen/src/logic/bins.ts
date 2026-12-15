/**
 * When a bin will be full, from its own last day. The API has no bin rule (api/alerts.py), so the app works it
 * out: hourly averages since the bin was last emptied, a straight-line fill rate, and the time it reaches full.
 */
import { BIN_EMPTIED_DROP, BIN_FULL_PCT, BIN_PLACES, BIN_WATCH_PCT } from '../config';
import type { HourlyPoint } from '../data/types';
import type { Tone } from './air';

export interface BinState {
  id: 'room' | 'filling' | 'full';
  label: string;
  tone: Tone;
}

export function binState(fillPct: number): BinState {
  if (fillPct >= BIN_FULL_PCT) return { id: 'full', label: 'Full', tone: 'bad' };
  if (fillPct >= BIN_WATCH_PCT) return { id: 'filling', label: 'Nearly full', tone: 'poor' };
  return { id: 'room', label: 'Has room', tone: 'good' };
}

/** The part of the history after the bin was last emptied (a drop of BIN_EMPTIED_DROP or more). */
export function sinceEmptied(points: HourlyPoint[]): HourlyPoint[] {
  const sorted = [...points].sort((a, b) => Date.parse(a.hour) - Date.parse(b.hour));
  let start = 0;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i - 1].min - sorted[i].min >= BIN_EMPTIED_DROP) {
      // Emptied during hour i. If that hour also holds readings from before, its average is mixed: skip it.
      start = sorted[i].max - sorted[i].min >= BIN_EMPTIED_DROP ? i + 1 : i;
    }
  }
  return sorted.slice(start);
}

/** Percentage points per hour, by least squares over hours since emptying. Null if under 3 hours or not filling. */
export function fillRatePerHour(points: HourlyPoint[]): number | null {
  const pts = sinceEmptied(points);
  if (pts.length < 3) return null;
  const xs = pts.map((p) => Date.parse(p.hour) / 3_600_000);
  const ys = pts.map((p) => p.avg);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (ys[i] - my);
    den += (x - mx) ** 2;
  });
  const rate = den === 0 ? 0 : num / den;
  return rate > 0.05 ? rate : null;
}

/** When the bin reaches BIN_FULL_PCT, or null when that can't be told. Already full: `now`. */
export function fullBy(currentPct: number, ratePerHour: number | null, now: Date): Date | null {
  if (currentPct >= BIN_FULL_PCT) return now;
  if (!ratePerHour) return null;
  return new Date(now.getTime() + ((BIN_FULL_PCT - currentPct) / ratePerHour) * 3_600_000);
}

export function binName(deviceId: string): { name: string; spot: string } {
  return BIN_PLACES[deviceId] ?? { name: `Bin ${deviceId.slice(-3)}`, spot: '' };
}

export const BIN_ADVICE = [
  'If a bin is full, keep your bag at home until it is emptied. Bags left beside a bin end up in the drains.',
  'Report an overflowing bin from the Report tab so the collectors know.',
];
