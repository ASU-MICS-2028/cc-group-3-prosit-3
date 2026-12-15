/**
 * Shapes from the contracts. Keep in step with contracts/sensor-reading.schema.json and
 * contracts/api.openapi.yaml.
 */

export type Domain = 'air_quality' | 'waste' | 'flood';

export interface Reading {
  device_id: string;
  domain: Domain;
  metric: 'pm25' | 'fill_pct' | 'water_level_cm';
  value: number;
  unit: string;
  ts: string;
  seq?: number;
  battery_pct?: number;
  source?: 'simulator' | 'openaq' | 'device';
}

/** One hour of readings from GET /readings?interval=1h. */
export interface HourlyPoint {
  device_id: string;
  hour: string;
  avg: number;
  min: number;
  max: number;
  count: number;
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

export interface Forecast {
  station: string;
  model_version: string;
  points: { ts: string; pm25: number }[];
}

export type ReportCategory = 'flooding' | 'waste' | 'air' | 'other';

/** What POST /reports accepts. Nothing else is ever sent. */
export interface CitizenReport {
  category: ReportCategory;
  description: string;
  lat: number;
  lon: number;
}

/** Everything the app knows about the city at one moment. */
export interface CityData {
  readings: Reading[];
  openAlerts: Alert[];
  /** Closed alerts, for "this week" counts. Empty if the server didn't answer. */
  closedAlerts: Alert[];
  fetchedAt: string;
  source: 'live' | 'preview' | 'saved';
  error?: string;
}

/** Per-area detail that is loaded when an area is shown. */
export interface AreaDetail {
  history: Record<string, HourlyPoint[]>;
  forecast: Forecast | null;
}
