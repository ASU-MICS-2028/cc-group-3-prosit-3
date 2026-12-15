// Canonical Accra pilot neighbourhoods and real GPS coordinates matching ml/waste.py + OpenAQ Madina (#30, #33).
import type { Domain } from './api';

export type AccraPlaceId =
  | 'makola'
  | 'jamestown'
  | 'nima'
  | 'asylum-down'
  | 'east-legon'
  | 'madina';

export type SelectedLocation = 'all' | AccraPlaceId;

export interface AccraPlace {
  id: AccraPlaceId;
  name: string;
  label: string; // e.g. "Makola Market, Accra"
  lat: number;
  lon: number;
  note: string;
  domains: Domain[]; // domains with real deployed/simulated sensors here
}

export const ACCRA_PLACES: Record<AccraPlaceId, AccraPlace> = {
  makola: {
    id: 'makola',
    name: 'Makola',
    label: 'Makola Market, Accra',
    lat: 5.5486,
    lon: -0.2068,
    note: 'Central market & AMA waste depot',
    domains: ['air_quality', 'waste'],
  },
  jamestown: {
    id: 'jamestown',
    name: 'Jamestown',
    label: 'Jamestown, Accra',
    lat: 5.5342,
    lon: -0.2129,
    note: 'Coastal fishing quarter',
    domains: ['air_quality', 'waste'],
  },
  nima: {
    id: 'nima',
    name: 'Nima',
    label: 'Nima, Accra',
    lat: 5.5843,
    lon: -0.1964,
    note: 'Odaw drainage tributary & dense neighbourhood',
    domains: ['air_quality', 'flood', 'waste'],
  },
  'asylum-down': {
    id: 'asylum-down',
    name: 'Asylum Down',
    label: 'Asylum Down, Accra',
    lat: 5.5689,
    lon: -0.2063,
    note: 'Odaw main channel & Circle flood zone',
    domains: ['air_quality', 'flood'],
  },
  'east-legon': {
    id: 'east-legon',
    name: 'East Legon',
    label: 'East Legon, Accra',
    lat: 5.6353,
    lon: -0.1544,
    note: 'Northeast residential corridor',
    domains: ['air_quality'],
  },
  madina: {
    id: 'madina',
    name: 'Madina',
    label: 'Madina Zongo Junction, Accra',
    lat: 5.6779,
    lon: -0.17295,
    note: 'Real OpenAQ station 3025587 (PM2.5 forecast)',
    domains: ['air_quality'],
  },
};

export const PLACE_IDS: AccraPlaceId[] = [
  'makola',
  'jamestown',
  'nima',
  'asylum-down',
  'east-legon',
  'madina',
];

export function locationLabel(loc: SelectedLocation): string {
  return loc === 'all' ? 'All Accra · Greater Accra, GH' : ACCRA_PLACES[loc].label;
}

/** Extract neighbourhood slug from device_id like "fl-asylum-down-001" -> "asylum-down". */
export function placeIdOf(deviceId: string): AccraPlaceId | null {
  const parts = deviceId.split('-');
  if (parts.length < 3) return null;
  const slug = parts.slice(1, -1).join('-');
  return slug in ACCRA_PLACES ? (slug as AccraPlaceId) : null;
}

/** Nearest neighbourhood that has a sensor for the given domain, for honest empty-state shortcuts. */
export function nearestWithDomain(loc: AccraPlaceId, domain: Domain): AccraPlaceId {
  const candidates = PLACE_IDS.filter((id) => ACCRA_PLACES[id].domains.includes(domain));
  if (candidates.length === 0) return 'makola';
  const from = ACCRA_PLACES[loc];
  let best = candidates[0];
  let bestD = Infinity;
  for (const id of candidates) {
    const p = ACCRA_PLACES[id];
    const d = Math.hypot(p.lat - from.lat, p.lon - from.lon);
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  return best;
}
