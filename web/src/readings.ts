// Pure helpers for the readings the chart keeps in memory (no network, so they are easy to test).
import type { Domain, Reading } from './api';

export const WINDOW_MS = 60 * 60 * 1000; // the chart shows one hour

export type ByDevice = Record<string, Reading[]>;

// Add one live reading: ignore repeats (MQTT QoS 1 can deliver twice; the contract's key is (device_id, ts)),
// keep each device's list in time order, and drop anything older than the one-hour window.
export function mergeReading(byDevice: ByDevice, reading: Reading, now: number): ByDevice {
  const existing = byDevice[reading.device_id] ?? [];
  if (existing.some((r) => r.ts === reading.ts)) return byDevice;
  const cutoff = now - WINDOW_MS;
  const updated = [...existing, reading]
    .filter((r) => Date.parse(r.ts) >= cutoff)
    .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  return { ...byDevice, [reading.device_id]: updated };
}

// Average of the readings in the 5 minutes up to each reading, so one-minute noise doesn't hide the trend.
export const SMOOTH_MS = 5 * 60 * 1000;

export function smooth(readings: Reading[]): { t: number; value: number }[] {
  return readings.map((reading, i) => {
    const t = Date.parse(reading.ts);
    let sum = 0;
    let n = 0;
    for (let j = i; j >= 0 && t - Date.parse(readings[j].ts) < SMOOTH_MS; j--) {
      sum += readings[j].value;
      n++;
    }
    return { t, value: Math.round((sum / n) * 10) / 10 };
  });
}

// A message from the broker is only trusted if it looks like a reading for the tab being shown.
export function parseReading(payload: string, domain: Domain): Reading | null {
  try {
    const r = JSON.parse(payload);
    if (r?.domain !== domain || typeof r.device_id !== 'string' || typeof r.value !== 'number' || typeof r.ts !== 'string') return null;
    if (Number.isNaN(Date.parse(r.ts))) return null;
    return r as Reading;
  } catch {
    return null;
  }
}

// A sensor that hasn't reported for this long is shown as stale. Sensors report every 60 s (flood every 10 s when rising).
export const STALE_MS = 3 * 60 * 1000;

export function isStale(reading: Reading, now: number): boolean {
  return now - Date.parse(reading.ts) > STALE_MS;
}

// "4 min", "3 h", "2 days": how long ago, in words an official reads at a glance.
export function ago(ts: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(ts)) / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h`;
  return `${Math.round(hours / 24)} days`;
}
