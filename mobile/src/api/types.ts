/**
 * Shapes from the contracts. Keep in step with:
 * - contracts/sensor-reading.schema.json (Reading)
 * - contracts/api.openapi.yaml (Alert)
 */

export type Domain = 'air_quality' | 'waste' | 'flood';

export interface Reading {
  device_id: string;
  domain: Domain;
  metric: 'pm25' | 'fill_pct' | 'water_level_cm';
  value: number;
  unit: 'ug/m3' | '%' | 'cm';
  ts: string;
  seq: number;
  battery_pct?: number;
  source?: 'simulator' | 'openaq' | 'device';
}

export type AlertKind = 'flood_warning' | 'anomaly' | 'bin_due';

export interface Alert {
  id: string;
  kind: AlertKind;
  domain: Domain;
  neighbourhood: string;
  device_id?: string;
  opened_at: string;
  status: 'open' | 'closed';
  reason: string;
}

/** Where the numbers on screen came from. */
export type Source = 'live' | 'sample' | 'saved' | 'none';

/** Everything the app shows for one neighbourhood at one moment. */
export interface Snapshot {
  neighbourhood: string;
  readings: Reading[];
  alerts: Alert[];
  /** When the data was fetched. For 'saved', the time of the original fetch. */
  fetchedAt: string;
  source: Source;
  /** Items dropped because they didn't match the contract. */
  skipped: number;
  /** A plain-words problem to show the resident, if any. */
  error?: string;
}

export type ReportCategory = 'flooding' | 'waste' | 'air' | 'other';

/** What POST /reports accepts (contracts/api.openapi.yaml, CitizenReport). Nothing else is ever sent. */
export interface CitizenReport {
  category: ReportCategory;
  description: string;
  lat: number;
  lon: number;
}
