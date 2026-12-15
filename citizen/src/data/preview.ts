/**
 * Real answers from the city API, captured on 15 Dec 2026 at 04:19 GMT, for the static preview page (which can't
 * call the API). Closed alert ids were replaced with "closed-NNN"; nothing else was changed. History and forecasts
 * were captured for Asylum Down, Makola and the Nima drain only.
 */
import type { AreaDetail, CityData } from './types';
import { isAlert, isForecast, isHourlyPoint, isReading } from './validate';
import latest from './preview/latest.json';
import open from './preview/alerts-open.json';
import closed from './preview/alerts-closed.json';
import aqAsylum from './preview/hist-aq-asylum-down-001.json';
import aqMakola from './preview/hist-aq-makola-001.json';
import flAsylum from './preview/hist-fl-asylum-down-001.json';
import flNima from './preview/hist-fl-nima-001.json';
import wbMakola1 from './preview/hist-wb-makola-001.json';
import wbMakola2 from './preview/hist-wb-makola-002.json';
import fcAsylum from './preview/pred-aq-asylum-down-001.json';
import fcMakola from './preview/pred-aq-makola-001.json';
import { PREVIEW_NOW } from '../config';

export const previewCity: CityData = {
  readings: (latest as unknown[]).filter(isReading),
  openAlerts: (open as unknown[]).filter(isAlert),
  closedAlerts: (closed as unknown[]).filter(isAlert),
  fetchedAt: PREVIEW_NOW,
  source: 'preview',
};

const history = [aqAsylum, aqMakola, flAsylum, flNima, wbMakola1, wbMakola2]
  .map((h) => (h as unknown[]).filter(isHourlyPoint))
  .filter((h) => h.length > 0);

const forecasts = [fcAsylum, fcMakola].filter(isForecast);

export function previewDetail(area: string): AreaDetail {
  const mine = history.filter((h) => h[0].device_id.includes(`-${area}-`));
  return {
    history: Object.fromEntries(mine.map((h) => [h[0].device_id, h])),
    forecast: forecasts.find((f) => f.station === `aq-${area}-001`) ?? null,
  };
}
