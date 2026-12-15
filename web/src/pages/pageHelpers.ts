// Shared helpers for the 8 editorial detail & operations pages: timeframe ranges, JSON export, and SVG map coords.
import { ACCRA_PLACES, type AccraPlaceId } from '../accraPlaces';

export type Timeframe = 'live' | '24h' | '7d' | '30d';

export const TIMEFRAMES: { id: Timeframe; label: string }[] = [
  { id: 'live', label: 'Live' },
  { id: '24h', label: '24 h' },
  { id: '7d', label: '7 d' },
  { id: '30d', label: '30 d' },
];

export function timeframeWindow(tf: Timeframe, now = new Date()): { from: Date; to: Date; useHourly: boolean; caption: string } {
  const ms = now.getTime();
  switch (tf) {
    case 'live':
      return { from: new Date(ms - 60 * 60 * 1000), to: now, useHourly: false, caption: 'over the last hour' };
    case '24h':
      return { from: new Date(ms - 24 * 60 * 60 * 1000), to: now, useHourly: true, caption: 'over the last 24 hours' };
    case '7d':
      return { from: new Date(ms - 7 * 24 * 60 * 60 * 1000), to: now, useHourly: true, caption: 'over the last 7 days' };
    case '30d':
      return { from: new Date(ms - 30 * 24 * 60 * 60 * 1000), to: now, useHourly: true, caption: 'over the last 30 days' };
  }
}

export function downloadJson(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function accraClockShort(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', {
    timeZone: 'Africa/Accra',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function accraDateShort(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Africa/Accra',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Project real Accra (lat, lon) onto an inline 840x240 SVG map viewBox (matches Screenshot 2 Bin map). */
export function projectAccraSvg(lat: number, lon: number): { x: number; y: number } {
  // Bounds covering Jamestown (5.534, -0.213) to Madina (5.678, -0.173) and East Legon (5.635, -0.154)
  const minLon = -0.235;
  const maxLon = -0.135;
  const minLat = 5.522;
  const maxLat = 5.695;
  const x = ((lon - minLon) / (maxLon - minLon)) * 780 + 30;
  const y = (1 - (lat - minLat) / (maxLat - minLat)) * 210 + 15;
  return { x: Math.round(x), y: Math.round(y) };
}

export function placeSvgPos(id: AccraPlaceId): { x: number; y: number } {
  const p = ACCRA_PLACES[id];
  return projectAccraSvg(p.lat, p.lon);
}
