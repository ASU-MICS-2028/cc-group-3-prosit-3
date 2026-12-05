// Which tab the dashboard opens on (decisions 23-live-chart-seasonal-default and 23-season-override-and-weather-signals).
// The first rule that applies wins:
//   1. an open flood alert                → Flood
//   2. the season an admin has set        → that season's tab
//   3. rain expected in the next 24 h     → Flood (weather.ts)
//   (4. PM2.5 forecast, Phase F: slots in here)
//   5. otherwise, the season by month     → that season's tab
import type { Alert, Domain, Season } from './api';

export type Reason = 'flood-alert' | 'admin' | 'rain' | 'month';

const SEASON_TAB: Record<Exclude<Season, 'auto'>, Domain> = { rainy: 'flood', harmattan: 'air_quality', dry: 'waste' };

export const SEASON_NAMES: Record<Season, string> = { auto: 'Auto (by month)', rainy: 'Rainy', harmattan: 'Harmattan', dry: 'Dry' };

// Month (1 = January … 12 = December) → season in southern Ghana.
export function seasonOfMonth(month: number): Exclude<Season, 'auto'> {
  if (month === 12 || month <= 2) return 'harmattan'; // dry, dusty (Dec–Feb)
  if ((month >= 4 && month <= 7) || (month >= 9 && month <= 11)) return 'rainy'; // major and minor rains
  return 'dry'; // drier gaps (Mar, Aug)
}

export function seasonTab(month: number): Domain {
  return SEASON_TAB[seasonOfMonth(month)];
}

export function chooseTab(now: Date, openAlerts: Alert[], season: Season = 'auto', rainSoon = false): { tab: Domain; reason: Reason } {
  if (openAlerts.some((alert) => alert.domain === 'flood' && alert.status === 'open')) return { tab: 'flood', reason: 'flood-alert' };
  if (season !== 'auto') return { tab: SEASON_TAB[season], reason: 'admin' };
  if (rainSoon) return { tab: 'flood', reason: 'rain' };
  // Ghana is on GMT all year, so the UTC month is Accra's month.
  return { tab: seasonTab(now.getUTCMonth() + 1), reason: 'month' };
}

export function defaultTab(now: Date, openAlerts: Alert[], season: Season = 'auto'): Domain {
  return chooseTab(now, openAlerts, season).tab;
}
