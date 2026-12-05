// Which tab the dashboard opens on (decisions/23-live-chart-seasonal-default.md).
// Rule 1: an open flood alert always wins. Rule 2: otherwise, the season in southern Ghana.
import type { Alert, Domain } from './api';

// Month (1 = January … 12 = December) → what matters most that season.
export function seasonTab(month: number): Domain {
  if (month === 12 || month <= 2) return 'air_quality'; // harmattan: dry, dusty (Dec–Feb)
  if ((month >= 4 && month <= 7) || (month >= 9 && month <= 11)) return 'flood'; // major and minor rains
  return 'waste'; // drier gaps (Mar, Aug)
}

export function defaultTab(now: Date, openAlerts: Alert[]): Domain {
  if (openAlerts.some((alert) => alert.domain === 'flood' && alert.status === 'open')) return 'flood';
  // Ghana is on GMT all year, so the UTC month is Accra's month.
  return seasonTab(now.getUTCMonth() + 1);
}
