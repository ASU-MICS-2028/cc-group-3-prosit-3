// Pure helpers for the pages, kept apart so they can be tested without a browser.
import type { Alert, Domain, Reading } from '../api';
import { DOMAINS, sensorLabels } from '../domains';
import { isStale } from '../readings';
import { PLACE_NAMES, placeOfDevice, type SelectedLocation } from '../cards/places';

export const KIND_WORDS: Record<Alert['kind'], string> = {
  flood_warning: 'Flood warning',
  anomaly: 'Water rising fast',
  bin_due: 'Bin due',
};

// "15 Dec, 05:28" in Accra time.
export function accraWhen(iso: string | Date): string {
  return new Date(iso).toLocaleString('en-GB', { timeZone: 'Africa/Accra', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// An alert's neighbourhood as a place the map can fly to, or null if it isn't one we know.
export function alertPlace(alert: Alert): SelectedLocation | null {
  const id = alert.device_id ? placeOfDevice(alert.device_id) : alert.neighbourhood;
  return id in PLACE_NAMES && id !== 'all' ? (id as SelectedLocation) : null;
}

export function placeName(id: string): string {
  return id in PLACE_NAMES ? PLACE_NAMES[id as SelectedLocation] : id;
}


export interface SensorRow {
  id: string;
  domain: Domain;
  label: string;
  reading: Reading;
  stale: boolean;
}

// Every device we have heard from, by domain then place; silent ones are kept and marked, never hidden.
export function sensorRows(lastSeen: Record<Domain, Record<string, Reading>>, now: number): SensorRow[] {
  const rows: SensorRow[] = [];
  for (const domain of ['air_quality', 'flood', 'waste'] as Domain[]) {
    const ids = Object.keys(lastSeen[domain]).sort();
    const labels = sensorLabels(DOMAINS[domain], ids);
    for (const id of ids) {
      const reading = lastSeen[domain][id];
      rows.push({ id, domain, label: labels[id], reading, stale: isStale(reading, now) });
    }
  }
  return rows;
}
