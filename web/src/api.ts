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
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

// Give up on a request after 4 s, so a hung API can't freeze the 5 s polling loop.
const TIMEOUT_MS = 4000;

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

// Alerts that are still open (used to put Flood first when a drain is in trouble).
export function fetchOpenAlerts(): Promise<Alert[]> {
  return get<Alert[]>('/alerts?status=open');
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
export function fetchFlags(adminToken: string): Promise<AlertFlag[]> {
  return adminGet<AlertFlag[]>('/alert-flags', adminToken);
}

// A GET only officials may make: the admin token goes straight through and is never stored (decision 81).
async function adminGet<T>(path: string, adminToken: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${cleanToken(adminToken)}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 401) throw new Error('That admin token was not accepted.');
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `API returned ${response.status}`);
  }
  return response.json() as Promise<T>;
}

// A report a resident sent from the citizen app, shaped like CitizenReportRecord in the API contract (#135).
export interface CitizenReport {
  id: string;
  category: 'flooding' | 'waste' | 'air' | 'other';
  description: string;
  lat: number;
  lon: number;
  photo_url?: string;
  received_at: string;
}

// Reports residents have sent, newest first. Officials only (docs/privacy.md), so it needs the admin token.
export function fetchReports(adminToken: string): Promise<CitizenReport[]> {
  return adminGet<CitizenReport[]>('/reports', adminToken);
}

// A PM2.5 forecast, shaped like Prediction in the API contract. model_version says which model made it:
// the trained one, or the simple fallback when it can't load (the dashboard shows which).
export interface Prediction {
  station: string;
  horizon_h: number;
  model_version: string;
  points: { ts: string; pm25: number }[];
}

export function fetchPredictions(station: string, horizonH: 24 | 48 = 24): Promise<Prediction> {
  return get<Prediction>(`/predictions/pm25?${new URLSearchParams({ station, horizon_h: String(horizonH) })}`);
}

// Open and closed alerts together, newest first.
export async function fetchAllAlerts(): Promise<Alert[]> {
  const [open, closed] = await Promise.all([get<Alert[]>('/alerts?status=open'), get<Alert[]>('/alerts?status=closed')]);
  return [...open, ...closed].sort((a, b) => Date.parse(b.opened_at) - Date.parse(a.opened_at));
}

// One hour of one device (or of a neighbourhood, in open data), shaped like HourlyAggregate / OpenDataHour.
export interface HourlyAggregate {
  domain: Domain;
  neighbourhood: string;
  device_id?: string;
  hour: string;
  avg: number;
  min: number;
  max: number;
  count: number;
  sources?: string[]; // open data only: where the readings came from (credit OpenAQ to OpenAQ)
}

// Hourly averages for one device, read from the <domain>_hourly rollups.
export function fetchHourlyHistory(deviceId: string, from: Date, to: Date): Promise<HourlyAggregate[]> {
  const query = new URLSearchParams({ device_id: deviceId, from: from.toISOString(), to: to.toISOString(), interval: '1h' });
  return get<HourlyAggregate[]>(`/readings?${query}`);
}

// The public hourly figures per neighbourhood (decisions 42 and 108). Without dates the API gives the last 7 days.
export function fetchOpenData(domain: Domain, from?: Date, to?: Date): Promise<HourlyAggregate[]> {
  return get<HourlyAggregate[]>(`/open-data/${domain}?${openDataQuery(from, to)}`);
}

// Links for people to open themselves: the public page, and one domain's data as JSON.
export const OPEN_DATA_PAGE_URL = `${API_URL}/open-data`;
export function openDataUrl(domain: Domain, from?: Date, to?: Date): string {
  const query = openDataQuery(from, to);
  return `${API_URL}/open-data/${domain}${query ? `?${query}` : ''}`;
}

function openDataQuery(from?: Date, to?: Date): string {
  const query = new URLSearchParams();
  if (from) query.set('from', from.toISOString());
  if (to) query.set('to', to.toISOString());
  return query.toString();
}

// Open data rows as CSV, for people who want a spreadsheet. Sources are joined with "+" so each row stays one line.
export function toCsv(rows: HourlyAggregate[]): string {
  const head = 'domain,neighbourhood,hour,avg,min,max,count,sources';
  return [head, ...rows.map((r) => [r.domain, r.neighbourhood, r.hour, r.avg, r.min, r.max, r.count, (r.sources ?? []).join('+')].join(','))].join('\n');
}
