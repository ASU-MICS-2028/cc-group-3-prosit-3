/** App-wide settings. Numbers that must match the backend say where they come from. */

/** Where api/app.py runs. Empty means "show the built-in preview data". */
export const API_URL: string = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

/**
 * 'preview' bakes in a snapshot of real API answers (captured 15 Dec 2026, 04:19 GMT) and freezes the clock
 * there, so the app can be shown as one static page with no server. Nothing is ever sent in preview.
 */
export const PREVIEW: boolean = import.meta.env.VITE_DATA === 'preview' || API_URL === '';

/** When the preview data was captured. The preview clock stands still here. */
export const PREVIEW_NOW = '2026-12-15T04:20:00Z';

export const REFRESH_MS = 60_000;
export const REQUEST_TIMEOUT_MS = 8_000;

/** A reading older than this is "not recent". Devices publish every 60 s (contracts/mqtt-topics.md). */
export const STALE_AFTER_MIN = 10;

/** GET /predictions/pm25 stores a row each time it is called, so one forecast is reused for this long. */
export const FORECAST_REUSE_MIN = 30;

/** Alert rules from api/alerts.py. Alerts themselves come from the API; if the rules change there, change these. */
export const FLOOD_WARN_CM = 60;
export const FLOOD_CLEAR_CM = 50;
export const RISE_CM = 15;
export const RISE_WINDOW_MIN = 15;
export const DRAIN_SCALE_CM = 100;

/** Bin thresholds, the same as the collection route in web/src/wasteRoute.ts. */
export const BIN_FULL_PCT = 90;
export const BIN_WATCH_PCT = 70;
/** A drop this big between two hours means the bin was emptied. */
export const BIN_EMPTIED_DROP = 20;

/** WHO 2021 guideline for PM2.5, 24-hour mean. */
export const WHO_PM25_24H = 15;

/** Longest texts the API accepts (contracts/api.openapi.yaml). */
export const REPORT_MAX_CHARS = 1000;
export const FLAG_MAX_CHARS = 500;

export interface Area {
  id: string;
  name: string;
  /** One line on what the area is known for, from web/src/accraPlaces.ts. */
  about: string;
  /** Approximate middle (to about 500 m), sent with a report when the resident picks the area instead of GPS. */
  centre: { lat: number; lon: number };
}

/** Neighbourhoods with sensors (sensors/simulator.py FLEET, plus the OpenAQ station in Madina). */
export const AREAS: Area[] = [
  {
    id: 'asylum-down',
    name: 'Asylum Down',
    about: 'Odaw main channel and the Circle flood zone',
    centre: { lat: 5.566, lon: -0.206 },
  },
  {
    id: 'east-legon',
    name: 'East Legon',
    about: 'Northeast residential corridor',
    centre: { lat: 5.636, lon: -0.161 },
  },
  {
    id: 'jamestown',
    name: 'Jamestown',
    about: 'Coastal fishing quarter',
    centre: { lat: 5.534, lon: -0.213 },
  },
  {
    id: 'madina',
    name: 'Madina',
    about: 'Air only, from a public OpenAQ station',
    centre: { lat: 5.668, lon: -0.166 },
  },
  {
    id: 'makola',
    name: 'Makola',
    about: 'Central market and the AMA waste depot',
    centre: { lat: 5.548, lon: -0.209 },
  },
  {
    id: 'nima',
    name: 'Nima',
    about: 'Odaw drainage tributary, dense neighbourhood',
    centre: { lat: 5.582, lon: -0.199 },
  },
];

export const DEFAULT_AREA = 'asylum-down';

/**
 * How each bin is named on screen. Devices don't report where they stand, so these are place labels, not
 * street addresses. Replace `spot` with the real street once the team has it.
 */
export const BIN_PLACES: Record<string, { name: string; spot: string }> = {
  'wb-jamestown-001': { name: 'Jamestown bin', spot: 'Fishing quarter' },
  'wb-makola-001': { name: 'Makola bin 1', spot: 'Market, by the AMA depot' },
  'wb-makola-002': { name: 'Makola bin 2', spot: 'Market, second bin' },
  'wb-nima-001': { name: 'Nima bin', spot: 'Main road bin' },
};

/** Public read-only data (api/app.py /open-data). */
export const OPEN_DATA_URL = API_URL ? `${API_URL}/open-data` : 'https://api-sc.agroconnect.space/open-data';
