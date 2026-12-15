// Which sensors a picked place has, per domain, so every card can say "no drain gauge in Makola" instead of
// inventing a number. Types match the 3D shell's SelectedLocation (DASHBOARD-3D-MIGRATION-TASKS.md, section 4).
import type { Domain, Reading } from '../api';
import { km } from '../wasteRoute';

export type AccraPlaceId = 'makola' | 'jamestown' | 'nima' | 'asylum-down' | 'east-legon' | 'madina';
export type SelectedLocation = 'all' | AccraPlaceId;

export const PLACE_IDS: AccraPlaceId[] = ['makola', 'jamestown', 'nima', 'asylum-down', 'east-legon', 'madina'];

export const PLACE_NAMES: Record<SelectedLocation, string> = {
  all: 'All Accra', makola: 'Makola', jamestown: 'Jamestown', nima: 'Nima', 'asylum-down': 'Asylum Down',
  'east-legon': 'East Legon', madina: 'Madina',
};

// ml/waste.py's neighbourhood centres, plus the real OpenAQ station in Madina (sensors/openaq.py: 5.6779, -0.17295).
export const PLACE_COORDS: Record<AccraPlaceId, [number, number]> = {
  makola: [5.5486, -0.2068],
  jamestown: [5.5342, -0.2129],
  nima: [5.5843, -0.1964],
  'asylum-down': [5.5689, -0.2063],
  'east-legon': [5.6353, -0.1544],
  madina: [5.6779, -0.17295],
};

// What each domain's sensors are called when a place has none.
export const NO_SENSOR: Record<Domain, string> = { air_quality: 'air monitor', flood: 'drain gauge', waste: 'bin sensor' };

// "aq-asylum-down-001" → "asylum-down"
export function placeOfDevice(deviceId: string): string {
  return deviceId.split('-').slice(1, -1).join('-');
}

// The device ids at this location (all of them for "all").
export function devicesAt(location: SelectedLocation, ids: string[]): string[] {
  return location === 'all' ? ids : ids.filter((id) => placeOfDevice(id) === location);
}

// The closest other place that has a sensor in this list, for "nearest gauge: Asylum Down". null if none.
export function nearestWith(location: SelectedLocation, ids: string[]): AccraPlaceId | null {
  if (location === 'all') return null;
  const here = PLACE_COORDS[location];
  const places = [...new Set(ids.map(placeOfDevice))].filter((p): p is AccraPlaceId => p in PLACE_COORDS && p !== location);
  if (places.length === 0) return null;
  return places.reduce((a, b) => (km(here, PLACE_COORDS[b]) < km(here, PLACE_COORDS[a]) ? b : a));
}

// Newest reading per device, worst (highest) first: on every domain, higher is worse.
export function worstFirst(lastSeen: Record<string, Reading>, ids: string[]): Reading[] {
  return ids.map((id) => lastSeen[id]).filter((r): r is Reading => r !== undefined).sort((a, b) => b.value - a.value);
}
