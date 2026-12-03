/** App-wide settings. Numbers that must match the backend say where they come from. */

/** Where api/app.py runs. Empty means "use the built-in sample data". */
export const API_URL: string = import.meta.env.VITE_API_URL ?? '';

/** How often the home screen asks for new readings. */
export const REFRESH_MS = 30_000;

/** Give up on a request after this long and fall back to saved readings. */
export const REQUEST_TIMEOUT_MS = 8_000;

/**
 * A reading older than this is shown as "No reading for …".
 * Devices publish every 60 s (flood gauges every 10 s when rising), see contracts/mqtt-topics.md.
 */
export const STALE_AFTER_MIN = 10;

/**
 * The alert rules from api/alerts.py, used to explain an alert in plain words and to draw the gauge.
 * Alerts themselves always come from the API; if the rules change there, change these too.
 */
export const FLOOD_WARN_CM = 60;
export const FLOOD_CLEAR_CM = 50;
export const RISE_CM = 15;
export const RISE_WINDOW_MIN = 15;
export const RISE_SETTLED_CM = 5;

/** Longest flag comment the API accepts (AlertFlag.comment maxLength, decision 41-alert-flags). */
export const FLAG_MAX_CHARS = 500;

/** Top of the drain gauge scale. */
export const DRAIN_SCALE_CM = 100;

/** Top of the PM2.5 dial scale. Higher readings fill the dial. */
export const PM25_SCALE_MAX = 100;

/** WHO 2021 air-quality guideline for PM2.5, 24-hour mean. A reference line, not a health verdict. */
export const WHO_PM25_24H = 15;

/**
 * Neighbourhoods with sensors, from sensors/simulator.py (FLEET). `id` is what the API filters on.
 * `centre` is an approximate middle of the neighbourhood (to about 500 m), sent with a report only when the
 * resident chooses it instead of their phone's location. Check on a map before a real pilot.
 */
export const NEIGHBOURHOODS = [
  { id: 'asylum-down', name: 'Asylum Down', centre: { lat: 5.566, lon: -0.206 } },
  { id: 'east-legon', name: 'East Legon', centre: { lat: 5.636, lon: -0.161 } },
  { id: 'jamestown', name: 'Jamestown', centre: { lat: 5.534, lon: -0.213 } },
  { id: 'makola', name: 'Makola', centre: { lat: 5.548, lon: -0.209 } },
  { id: 'nima', name: 'Nima', centre: { lat: 5.582, lon: -0.199 } },
] as const;

export const DEFAULT_NEIGHBOURHOOD = NEIGHBOURHOODS[0].id;

/** Longest report description the API accepts (CitizenReport.description maxLength). */
export const REPORT_MAX_CHARS = 1000;

/** How often waiting reports are retried while the app is open, on top of "back online" and app start. */
export const OUTBOX_RETRY_MS = 60_000;
