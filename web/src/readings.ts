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
