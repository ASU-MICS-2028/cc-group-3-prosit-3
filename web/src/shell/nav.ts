// Shared navigation and multi-domain live-state contracts across shell, 3D map, Overview cards, and pages.
import type { Alert, Domain, Reading } from '../api';
import type { ByDevice } from '../readings';
import type { Mode } from '../useLiveReadings';

export type NavView =
  | 'overview'
  | 'map'
  | 'air_quality'
  | 'flood'
  | 'waste'
  | 'alerts'
  | 'sensors'
  | 'flags'
  | 'citizen_reports'
  | 'reports_sdg'
  | 'settings';

export interface NavItemSpec {
  id: NavView;
  label: string;
  section: 'monitor' | 'operations';
}

export const NAV_ITEMS: NavItemSpec[] = [
  { id: 'overview', label: 'Overview', section: 'monitor' },
  { id: 'map', label: 'Live map', section: 'monitor' },
  { id: 'air_quality', label: 'Air quality', section: 'monitor' },
  { id: 'flood', label: 'Flood & drains', section: 'monitor' },
  { id: 'waste', label: 'Waste bins', section: 'monitor' },
  { id: 'alerts', label: 'Alerts', section: 'operations' },
  { id: 'sensors', label: 'Sensors & devices', section: 'operations' },
  { id: 'citizen_reports', label: 'Citizen reports', section: 'operations' },
  { id: 'flags', label: 'Resident flags', section: 'operations' },
  { id: 'reports_sdg', label: 'Reports & SDG 11', section: 'operations' },
  { id: 'settings', label: 'Thresholds & settings', section: 'operations' },
];

export interface AllDomainsLive {
  byDomain: Record<Domain, ByDevice>;
  lastSeenByDomain: Record<Domain, Record<string, Reading>>;
  allLatest: Reading[];
  updatedAt: Date | null;
  mode: Mode;
  error: string | null;
}

export type MapLayer =
  | 'air_quality'
  | 'flood'
  | 'waste'
  | 'route'
  | 'districts'
  | 'buildings'
  | 'reports';

export interface MapReportPin {
  id: string;
  category: string;
  description: string;
  lat: number;
  lon: number;
  received_at: string;
}

export interface AlertBuckets {
  open: Alert[];
  closed: Alert[];
}
