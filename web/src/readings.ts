// Pure helpers for the readings the chart keeps in memory (no network, so they are easy to test).
import type { Domain, Reading } from './api';

export const WINDOW_MS = 60 * 60 * 1000; // the chart shows one hour

export type ByDevice = Record<string, Reading[]>;

// Drop every device's readings older than the one-hour window, so a sensor that went silent ages out of the chart
// (and "No readings in the last hour" can show). Devices left with nothing keep an empty list.
export function trimAll(byDevice: ByDevice, now: number): ByDevice {
  const cutoff = now - WINDOW_MS;
  let changed = false;
  const out: ByDevice = {};
  for (const [id, readings] of Object.entries(byDevice)) {
    const kept = readings.filter((r) => Date.parse(r.ts) >= cutoff);
    if (kept.length !== readings.length) changed = true;
    out[id] = kept;
  }
  return changed ? out : byDevice;
}

// Add readings, from a live push or an API reply: ignore repeats (MQTT QoS 1 can deliver twice, and an API reply
// overlaps what was pushed; the contract's key is (device_id, ts)), keep each device in time order, trim the window.
// Merging, never replacing, means a slow API reply can't wipe newer live readings.
export function mergeReadings(byDevice: ByDevice, incoming: Reading[], now: number): ByDevice {
  const out: ByDevice = { ...byDevice };
  for (const reading of incoming) {
    const existing = out[reading.device_id] ?? [];
    if (existing.some((r) => r.ts === reading.ts)) continue;
    out[reading.device_id] = [...existing, reading];
  }
  for (const id of Object.keys(out)) {
    if (out[id] !== byDevice[id]) out[id] = [...out[id]].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  }
  return trimAll(out, now);
}

// Newest reading per device from two maps (an API reply can be older than a reading pushed meanwhile).
export function newestOf(a: Record<string, Reading>, b: Record<string, Reading>): Record<string, Reading> {
  const out = { ...a };
  for (const [id, r] of Object.entries(b)) {
    if (!out[id] || Date.parse(r.ts) > Date.parse(out[id].ts)) out[id] = r;
  }
  return out;
}

export function mergeReading(byDevice: ByDevice, reading: Reading, now: number): ByDevice {
  return mergeReadings(byDevice, [reading], now);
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
