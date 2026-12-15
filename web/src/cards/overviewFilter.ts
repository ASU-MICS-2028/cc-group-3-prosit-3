// Location-scoped filtering and Overview map-bubble synthesis for SmartCity Accra's 3 monitored domains.
import { ACCRA_PLACES, placeIdOf, type SelectedLocation } from '../accraPlaces';
import type { Domain, Reading } from '../api';
import { DOMAINS, levelOf, placeOf } from '../domains';
import { isStale, type ByDevice } from '../readings';
import type { OverviewBubble } from '../shell/FloatingBubbles';
import type { AllDomainsLive } from '../shell/nav';
import { rainExpected, rainLikely, type Weather } from '../weather';

export type { OverviewBubble };

function matchesLocation(deviceId: string, selectedLocation: SelectedLocation): boolean {
  if (selectedLocation === 'all') return true;
  return placeIdOf(deviceId) === selectedLocation;
}

/**
 * Filter a device->Reading map by the selected Accra neighbourhood and sort worst-first
 * (highest value first, deterministic device_id tie-breaker).
 */
export function filterReadingsByLocation(
  readings: Record<string, Reading>,
  selectedLocation: SelectedLocation,
): Reading[] {
  const out: Reading[] = [];
  for (const [key, reading] of Object.entries(readings)) {
    const id = reading.device_id || key;
    if (matchesLocation(id, selectedLocation)) {
      out.push(reading);
    }
  }
  return out.sort((a, b) => (b.value !== a.value ? b.value - a.value : a.device_id.localeCompare(b.device_id)));
}

/**
 * Filter a per-device reading history map to only devices belonging to the selected neighbourhood.
 */
export function filterByDeviceByLocation(byDevice: ByDevice, selectedLocation: SelectedLocation): ByDevice {
  if (selectedLocation === 'all') return { ...byDevice };
  const out: ByDevice = {};
  for (const [deviceId, list] of Object.entries(byDevice)) {
    if (matchesLocation(deviceId, selectedLocation)) {
      out[deviceId] = list;
    }
  }
  return out;
}

/**
 * Merge live byDevice histories with lastSeen readings to get the newest Reading per device,
 * filtered to selectedLocation and sorted worst-first.
 */
export function latestReadingsForLocation(
  byDevice: ByDevice,
  lastSeen: Record<string, Reading>,
  selectedLocation: SelectedLocation,
): Reading[] {
  const merged: Record<string, Reading> = {};
  for (const [id, reading] of Object.entries(lastSeen)) {
    merged[id] = reading;
  }
  for (const [id, list] of Object.entries(byDevice)) {
    if (list.length === 0) continue;
    const newest = list[list.length - 1];
    const prev = merged[id];
    if (!prev || Date.parse(newest.ts) >= Date.parse(prev.ts)) {
      merged[id] = newest;
    }
  }
  return filterReadingsByLocation(merged, selectedLocation);
}

function formatMetric(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function pickRepresentative(readings: Reading[], now: number): { reading: Reading; stale: boolean } | null {
  if (readings.length === 0) return null;
  const fresh = readings.find((r) => !isStale(r, now));
  if (fresh) return { reading: fresh, stale: false };
  return { reading: readings[0], stale: true };
}

function emptyDomainHint(domain: Domain, selectedLocation: SelectedLocation): string {
  const sensorName = DOMAINS[domain].sensor[0];
  if (selectedLocation === 'all') {
    return `Waiting for live ${DOMAINS[domain].sensor[1]}`;
  }
  const place = ACCRA_PLACES[selectedLocation];
  if (!place.domains.includes(domain)) {
    return `No ${sensorName} deployed in ${place.name}`;
  }
  return `Waiting for ${place.name} ${sensorName}`;
}

/**
 * Build the 3–4 floating metric bubbles over the Overview 3D map strictly scoped to selectedLocation.
 * Always returns Air PM2.5, Drain Level, and Waste Bins (showing '—' when a neighbourhood has no sensor
 * for that domain), plus a 4th 24h Rain / Accra Temp bubble whenever Open-Meteo weather is available.
 */
export function buildOverviewBubbles(
  live: AllDomainsLive,
  selectedLocation: SelectedLocation,
  weather: Weather | null,
  now: number,
): OverviewBubble[] {
  const bubbles: OverviewBubble[] = [];

  const airReadings = latestReadingsForLocation(
    live.byDomain.air_quality,
    live.lastSeenByDomain.air_quality,
    selectedLocation,
  );
  const airPick = pickRepresentative(airReadings, now);
  if (airPick) {
    const { reading, stale } = airPick;
    const level = levelOf(DOMAINS.air_quality, reading.value);
    const place = placeOf(reading.device_id);
    bubbles.push({
      id: 'air',
      label: 'Air PM2.5',
      value: formatMetric(reading.value),
      unit: 'µg/m³',
      tone: stale ? 'muted' : level,
      targetView: 'air_quality',
      hint: `${place} PM2.5: ${formatMetric(reading.value)} µg/m³ (${DOMAINS.air_quality.levelWords[level]})${stale ? ' · stale' : ''}`,
    });
  } else {
    bubbles.push({
      id: 'air',
      label: 'Air PM2.5',
      value: '—',
      unit: '',
      tone: 'muted',
      targetView: 'air_quality',
      hint: emptyDomainHint('air_quality', selectedLocation),
    });
  }

  const floodReadings = latestReadingsForLocation(
    live.byDomain.flood,
    live.lastSeenByDomain.flood,
    selectedLocation,
  );
  const floodPick = pickRepresentative(floodReadings, now);
  if (floodPick) {
    const { reading, stale } = floodPick;
    const level = levelOf(DOMAINS.flood, reading.value);
    const place = placeOf(reading.device_id);
    bubbles.push({
      id: 'flood',
      label: 'Drain Level',
      value: formatMetric(reading.value),
      unit: 'cm',
      tone: stale ? 'muted' : level,
      targetView: 'flood',
      hint: `${place} drain: ${formatMetric(reading.value)} cm (${DOMAINS.flood.levelWords[level]})${stale ? ' · stale' : ''}`,
    });
  } else {
    bubbles.push({
      id: 'flood',
      label: 'Drain Level',
      value: '—',
      unit: '',
      tone: 'muted',
      targetView: 'flood',
      hint: emptyDomainHint('flood', selectedLocation),
    });
  }

  const wasteReadings = latestReadingsForLocation(
    live.byDomain.waste,
    live.lastSeenByDomain.waste,
    selectedLocation,
  );
  const wastePick = pickRepresentative(wasteReadings, now);
  if (wastePick) {
    const { reading, stale } = wastePick;
    const level = levelOf(DOMAINS.waste, reading.value);
    const place = placeOf(reading.device_id);
    bubbles.push({
      id: 'waste',
      label: 'Waste Bins',
      value: String(Math.round(reading.value)),
      unit: '%',
      tone: stale ? 'muted' : level,
      targetView: 'waste',
      hint: `${place} bin: ${Math.round(reading.value)}% (${DOMAINS.waste.levelWords[level]})${stale ? ' · stale' : ''}`,
    });
  } else {
    bubbles.push({
      id: 'waste',
      label: 'Waste Bins',
      value: '—',
      unit: '',
      tone: 'muted',
      targetView: 'waste',
      hint: emptyDomainHint('waste', selectedLocation),
    });
  }

  if (weather) {
    if (rainExpected(weather)) {
      bubbles.push({
        id: 'weather',
        label: '24h Rain',
        value: formatMetric(weather.rainMm),
        unit: 'mm',
        tone: 'watch',
        targetView: 'flood',
        hint: `Rain expected: ${weather.rainChance}% (${weather.rainMm} mm in 24 h) · ${weather.tempC}°C`,
      });
    } else if (rainLikely(weather) && weather.rainMm > 0) {
      bubbles.push({
        id: 'weather',
        label: '24h Rain',
        value: formatMetric(weather.rainMm),
        unit: 'mm',
        tone: 'normal',
        targetView: 'flood',
        hint: `Rain possible: ${weather.rainChance}% (${weather.rainMm} mm in 24 h) · ${weather.tempC}°C`,
      });
    } else {
      bubbles.push({
        id: 'weather',
        label: 'Accra Temp',
        value: String(weather.tempC),
        unit: '°C',
        tone: 'normal',
        targetView: 'flood',
        hint: `${weather.tempC}°C · Dry next 24 h (${weather.rainMm} mm rain)`,
      });
    }
  }

  return bubbles;
}
