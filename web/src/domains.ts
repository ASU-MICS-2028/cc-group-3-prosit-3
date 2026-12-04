// What each tab shows. One entry per domain in the contract.
import type { Domain } from './api';

export interface DomainInfo {
  tab: string; // tab label
  title: string; // chart title
  unit: string; // axis unit
  warningLine?: { value: number; label: string }; // a horizontal line officials should watch
}

export const DOMAINS: Record<Domain, DomainInfo> = {
  flood: {
    tab: 'Flood',
    title: 'Drain water level, last hour',
    unit: 'cm',
    // Same line as api/alerts.py (#25): a flood warning opens at 60 cm.
    warningLine: { value: 60, label: 'Warning line 60 cm' },
  },
  air_quality: { tab: 'Air', title: 'PM2.5, last hour', unit: 'µg/m³' },
  waste: { tab: 'Bins', title: 'Bin fill level, last hour', unit: '%' },
};

export const TAB_ORDER: Domain[] = ['flood', 'air_quality', 'waste'];

// "fl-asylum-down-001" → "Asylum Down 001", so officials see places, not codes.
export function deviceLabel(deviceId: string): string {
  const parts = deviceId.split('-').slice(1); // drop the domain code (fl, aq, wb)
  const number = parts.pop() ?? '';
  const place = parts.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  return `${place} ${number}`.trim();
}

// Times on the dashboard are Accra times (GMT all year).
export function accraTime(date: Date | number): string {
  return new Date(date).toLocaleTimeString('en-GB', { timeZone: 'Africa/Accra', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
