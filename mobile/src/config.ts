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

/** Flood lines from api/alerts.py. Only used to draw the gauge; alerts themselves come from the API. */
export const FLOOD_WARN_CM = 60;

/** Top of the drain gauge scale. */
export const DRAIN_SCALE_CM = 100;

/** Top of the PM2.5 dial scale. Higher readings fill the dial. */
export const PM25_SCALE_MAX = 100;

/** WHO 2021 air-quality guideline for PM2.5, 24-hour mean. A reference line, not a health verdict. */
export const WHO_PM25_24H = 15;

/** Neighbourhoods with sensors, from sensors/simulator.py (FLEET). `id` is what the API filters on. */
export const NEIGHBOURHOODS = [
  { id: 'asylum-down', name: 'Asylum Down' },
  { id: 'east-legon', name: 'East Legon' },
  { id: 'jamestown', name: 'Jamestown' },
  { id: 'makola', name: 'Makola' },
  { id: 'nima', name: 'Nima' },
] as const;

export const DEFAULT_NEIGHBOURHOOD = NEIGHBOURHOODS[0].id;
