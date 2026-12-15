/** What a device id says: "<domain code>-<neighbourhood>-<NNN>", e.g. "aq-asylum-down-001". */
import type { Domain, Reading } from '../data/types';

export function areaOfDevice(deviceId: string): string {
  return deviceId.replace(/^[a-z]+-/, '').replace(/-\d{3}$/, '');
}

export function readingsIn(readings: Reading[], area: string, domain?: Domain): Reading[] {
  return readings.filter((r) => areaOfDevice(r.device_id) === area && (!domain || r.domain === domain));
}

/** The air station whose forecast stands for an area. */
export const airStation = (area: string) => `aq-${area}-001`;
