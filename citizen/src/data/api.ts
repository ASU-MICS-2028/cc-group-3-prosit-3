/** Reads from the city API (api/app.py). Every failure becomes one message a resident understands. */
import { API_URL, FORECAST_REUSE_MIN, REQUEST_TIMEOUT_MS } from '../config';
import type { Alert, CitizenReport, Forecast, HourlyPoint, Reading } from './types';
import { isAlert, isForecast, isHourlyPoint, isReading } from './validate';
import { readStore, writeStore } from './store';

export class ApiError extends Error {
  override name = 'ApiError';
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
  /** 400, 413 and 422 mean the request itself was wrong: sending it again won't help. */
  get retryable(): boolean {
    return this.status === undefined || ![400, 413, 422].includes(this.status);
  }
}

async function request(path: string, init: RequestInit = {}): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    });
    if (!response.ok) {
      throw new ApiError(
        response.status === 503
          ? 'The city server is up but its database is down.'
          : `The city server answered with an error (${response.status}).`,
        response.status,
      );
    }
    return await response.json();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError('The city server took too long to answer.');
    }
    throw new ApiError("Can't reach the city server. Check your connection.");
  } finally {
    clearTimeout(timer);
  }
}

function listOf<T>(body: unknown, guard: (x: unknown) => x is T): T[] {
  return Array.isArray(body) ? body.filter(guard) : [];
}

export async function getLatest(): Promise<Reading[]> {
  return listOf(await request('/readings/latest'), isReading);
}

export async function getAlerts(status: 'open' | 'closed'): Promise<Alert[]> {
  return listOf(await request(`/alerts?status=${status}`), isAlert);
}

export async function getHourly(deviceId: string, from: Date, to: Date): Promise<HourlyPoint[]> {
  const q = new URLSearchParams({
    device_id: deviceId,
    from: from.toISOString(),
    to: to.toISOString(),
    interval: '1h',
  });
  return listOf(await request(`/readings?${q}`), isHourlyPoint);
}

/**
 * The 24-hour PM2.5 forecast for a station. The API stores a row every time it is asked, so a forecast is
 * kept on the phone and reused for FORECAST_REUSE_MIN.
 */
export async function getForecast(station: string, now: Date): Promise<Forecast | null> {
  const key = `forecast:${station}`;
  const saved = readStore<{ at: string; forecast: Forecast }>(key);
  if (
    saved &&
    now.getTime() - Date.parse(saved.at) < FORECAST_REUSE_MIN * 60_000 &&
    isForecast(saved.forecast)
  ) {
    return saved.forecast;
  }
  const body = await request(`/predictions/pm25?station=${encodeURIComponent(station)}&horizon_h=24`);
  if (!isForecast(body)) return null;
  writeStore(key, { at: now.toISOString(), forecast: body });
  return body;
}

/** POST /reports. Returns the new report's id. */
export async function postReport(report: CitizenReport): Promise<string> {
  const body = await request('/reports', { method: 'POST', body: JSON.stringify(report) });
  return idFrom(body);
}

/** POST /alerts/{id}/flags: "this alert looks wrong". */
export async function postFlag(alertId: string, comment: string): Promise<string> {
  const body = await request(`/alerts/${encodeURIComponent(alertId)}/flags`, {
    method: 'POST',
    body: JSON.stringify(comment ? { comment } : {}),
  });
  return idFrom(body);
}

function idFrom(body: unknown): string {
  if (typeof body === 'object' && body !== null && 'id' in body && typeof body.id === 'string')
    return body.id;
  // A 2xx without the API's {"id"} may be a Wi-Fi login page, not our server.
  throw new ApiError('The answer did not look like the city server.');
}
