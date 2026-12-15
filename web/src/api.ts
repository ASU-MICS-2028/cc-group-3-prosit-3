// Talks to the SmartCity API (contracts/api.openapi.yaml). Every network call the dashboard makes lives here.

export type Domain = 'air_quality' | 'waste' | 'flood';

// One sensor reading, shaped like contracts/sensor-reading.schema.json.
export interface Reading {
  device_id: string;
  domain: Domain;
  metric: string;
  value: number;
  unit: string;
  ts: string; // when it was measured, UTC, e.g. "2026-11-30T10:34:08Z"
  seq: number;
  battery_pct?: number;
  source?: string;
}

// One alert, shaped like Alert in the API contract.
export interface Alert {
  id: string;
  kind: 'flood_warning' | 'anomaly' | 'bin_due';
  domain: Domain;
  neighbourhood: string;
  device_id?: string;
  opened_at: string;
  status: 'open' | 'closed';
  reason: string;
}

// Where the API is. Set VITE_API_URL to point somewhere else (e.g. AWS); defaults to the local pipeline.
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

// Give up on a request after 10 s (accommodates Accra <-> AWS Cape Town HTTPS round-trips).
const TIMEOUT_MS = 10000;

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) {
    // The API answers errors as {"error": "..."}; 503 means its database is down.
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `API returned ${response.status}`);
  }
  return response.json() as Promise<T>;
}

// The newest reading from every device in one domain. Tells us which devices exist.
export function fetchLatest(domain: Domain): Promise<Reading[]> {
  return get<Reading[]>(`/readings/latest?domain=${domain}`);
}

// One device's readings between two times (raw, not hourly averages).
export function fetchHistory(deviceId: string, from: Date, to: Date): Promise<Reading[]> {
  const query = new URLSearchParams({ device_id: deviceId, from: from.toISOString(), to: to.toISOString() });
  return get<Reading[]>(`/readings?${query}`);
}

// Alerts by status (open or closed).
export function fetchAlerts(status: 'open' | 'closed'): Promise<Alert[]> {
  return get<Alert[]>(`/alerts?status=${status}`);
}

// Alerts that are still open (used to put Flood first when a drain is in trouble).
export function fetchOpenAlerts(): Promise<Alert[]> {
  return fetchAlerts('open');
}

// The season every dashboard follows (decision 81). "auto" = pick by month.
export type Season = 'auto' | 'rainy' | 'harmattan' | 'dry';

export async function fetchSeason(): Promise<Season> {
  return (await get<{ season: Season }>('/settings/season')).season;
}

// Set the season for everyone. The admin token is typed in by the admin and passed straight through:
// it is never stored or built into the dashboard (decision 81).
export async function saveSeason(season: Season, adminToken: string): Promise<void> {
  const token = cleanToken(adminToken);
  const response = await fetch(`${API_URL}/settings/season`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ season }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 401) throw new Error('That admin token was not accepted.');
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `API returned ${response.status}`);
  }
}

// Admins often paste the whole line from the env file ("ADMIN_TOKEN=abc…") or a trailing space: accept both.
export function cleanToken(pasted: string): string {
  return pasted.trim().replace(/^ADMIN_TOKEN=/, '').replace(/^["']|["']$/g, '').trim();
}

// A resident's "this looks wrong" flag on an alert, shaped like AlertFlagRecord in the API contract (decision 41-alert-flags).
export interface AlertFlag {
  id: string;
  alert_id: string;
  alert_kind: Alert['kind'];
  neighbourhood: string;
  comment?: string;
  created_at: string;
}

// Flags residents have raised, newest first. Only officials may read them, so this needs the admin token,
// typed in by the official and passed straight through like saveSeason's (decision 81).
export async function fetchFlags(adminToken: string): Promise<AlertFlag[]> {
  const response = await fetch(`${API_URL}/alert-flags`, {
    headers: { Authorization: `Bearer ${cleanToken(adminToken)}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 401) throw new Error('That admin token was not accepted.');
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `API returned ${response.status}`);
  }
  return response.json() as Promise<AlertFlag[]>;
}

// One hourly point in a PM2.5 forecast (GET /predictions/pm25).
export interface PredictionPoint {
  ts: string;
  pm25: number;
}

export interface PredictionResponse {
  station: string;
  model_version: string;
  points: PredictionPoint[];
  horizon_h?: number;
}

/** When the forecast starts more than an hour before now (it starts after the station's last reading, and the Madina
 * archive can lag days), its first hour as Accra day and time; otherwise null. */
export function staleForecastStart(p: PredictionResponse, now: number = Date.now()): string | null {
  const first = Date.parse(p.points[0]?.ts ?? '');
  if (Number.isNaN(first) || first >= now - 3_600_000) return null;
  return new Date(first).toLocaleString('en-GB', { timeZone: 'Africa/Accra', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function fetchPredictions(station: string, horizonH: 24 | 48 = 24): Promise<PredictionResponse> {
  const query = new URLSearchParams({ station, horizon_h: String(horizonH) });
  return get<PredictionResponse>(`/predictions/pm25?${query}`);
}

// Resident-submitted issue report (GET /reports, admin-only).
export interface CitizenReportRecord {
  id: string;
  received_at: string;
  category: string;
  description: string;
  lat: number;
  lon: number;
  photo_url?: string | null;
}

export async function fetchReports(adminToken: string): Promise<CitizenReportRecord[]> {
  const response = await fetch(`${API_URL}/reports`, {
    headers: { Authorization: `Bearer ${cleanToken(adminToken)}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 401) throw new Error('That admin token was not accepted.');
  if (response.status === 404) throw new Error('Citizen reports endpoint is not deployed on this API yet.');
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `API returned ${response.status}`);
  }
  return response.json() as Promise<CitizenReportRecord[]>;
}

// Hourly aggregated reading row from /open-data/{domain} or /readings?interval=1h.
export interface OpenDataRow {
  domain: Domain;
  neighbourhood: string;
  hour: string;
  avg: number;
  min: number;
  max: number;
  count: number;
  device_id?: string;
}

export function fetchOpenData(domain: Domain, from?: Date, to?: Date): Promise<OpenDataRow[]> {
  const query = new URLSearchParams();
  if (from) query.set('from', from.toISOString());
  if (to) query.set('to', to.toISOString());
  const suffix = query.toString() ? `?${query}` : '';
  return get<OpenDataRow[]>(`/open-data/${domain}${suffix}`);
}

export function fetchHourlyHistory(deviceId: string, from: Date, to: Date): Promise<OpenDataRow[]> {
  const query = new URLSearchParams({
    device_id: deviceId,
    from: from.toISOString(),
    to: to.toISOString(),
    interval: '1h',
  });
  return get<OpenDataRow[]>(`/readings?${query}`);
}
