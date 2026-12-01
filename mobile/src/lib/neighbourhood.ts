import { NEIGHBOURHOODS } from '../config';

/** Display name for a neighbourhood id: "asylum-down" -> "Asylum Down". */
export function neighbourhoodName(id: string): string {
  return NEIGHBOURHOODS.find((n) => n.id === id)?.name ?? id;
}

/**
 * Neighbourhood part of a device id (contract: <domain code>-<neighbourhood>-<NNN>).
 * "aq-asylum-down-001" -> "asylum-down"
 */
export function neighbourhoodOfDevice(deviceId: string): string {
  return deviceId.replace(/^[a-z]+-/, '').replace(/-\d{3}$/, '');
}
