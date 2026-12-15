// Real 3D Greater Accra & Ghana Digital Map powered by MapLibre GL JS + free OpenFreeMap / CARTO vector tiles.
// Features deterministic, threshold-consistent per-domain 3D beacons (Air PM2.5, Drains, Waste Bins),
// sculpted 3D architectural clay buildings, exact OSM Odaw River & Korle Lagoon waterways,
// status-tinted district boundary zones, AMA waste collection route, and citizen report pins.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GeoJSONSource, Map as MlMap, Marker } from 'maplibre-gl';
import { maplibregl } from './maplibreSetup';
import { ACCRA_PLACES, PLACE_IDS, placeIdOf, type AccraPlaceId, type SelectedLocation } from '../accraPlaces';
import type { Domain, Reading } from '../api';
import { DOMAINS, levelOf, type Level } from '../domains';
import { isStale } from '../readings';
import type { AllDomainsLive, MapLayer, MapReportPin } from '../shell/nav';
import {
  ACCRA_COAST_LATLON,
  GHANA_OUTLINE_LATLON,
  KORLE_LAGOON_LATLON,
  type LatLon,
} from './ghanaGeo';

export interface AccraMap3DProps {
  theme: 'light' | 'dark';
  selectedLocation: SelectedLocation;
  onSelectLocation: (loc: SelectedLocation) => void;
  live: AllDomainsLive;
  activeLayers: Set<MapLayer>;
  routeStops: AccraPlaceId[];
  reportPins?: MapReportPin[];
  showControls?: boolean;
  controlsBottomPx?: number;
}

type SensorStatus = Level | 'stale';
type ViewMode = 'accra' | 'ghana';

interface DomainReadingBadge {
  domain: Domain;
  status: SensorStatus;
  color: string;
  value: number;
  shortText: string;
  statusWord: string;
}

interface PlaceVisualState {
  status: SensorStatus | 'muted';
  color: string;
  items: DomainReadingBadge[];
  detailText: string;
  hasActiveDomain: boolean;
}

const STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/positron';
const STYLE_DARK = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

const ACCRA_VIEW = {
  center: [-0.193, 5.586] as [number, number],
  zoom: 12.15,
  pitch: 62,
  bearing: -18,
};

const GHANA_VIEW = {
  center: [-1.08, 7.92] as [number, number],
  zoom: 6.1,
  pitch: 32,
  bearing: 0,
};

/** Exact threshold-aligned colour map per domain (matches domains.ts & all detail pages). */
function colorForDomainStatus(domain: Domain, status: SensorStatus): string {
  if (status === 'stale') return '#94a3b8';
  if (status === 'danger') return '#dc2626';
  if (status === 'watch') return '#f59e0b';
  // Normal state: crisp river blue for drains, emerald green for air & bins
  return domain === 'flood' ? '#0284c7' : '#16a34a';
}

const SEVERITY_RANK: Record<SensorStatus | 'muted', number> = {
  danger: 4,
  watch: 3,
  normal: 2,
  stale: 1,
  muted: 0,
};

/** Micro-offsets (meters) so co-located Air, Drain, and Bin 3D beacons sit side-by-side cleanly when multiple layers are active. */
const DOMAIN_BEACON_OFFSET_M: Record<Domain, [dx: number, dy: number]> = {
  air_quality: [0, 0],
  flood: [-175, 95],
  waste: [175, -80],
};

function toLngLat(coords: ReadonlyArray<LatLon>): [number, number][] {
  return coords.map(([lat, lon]) => [lon, lat]);
}

function closedRing(coords: ReadonlyArray<LatLon>): [number, number][] {
  const ring = toLngLat(coords);
  if (ring.length > 0) ring.push(ring[0]);
  return ring;
}

function coastLatAtLon(lon: number): number {
  const pts = ACCRA_COAST_LATLON;
  if (lon <= pts[0][1]) return pts[0][0];
  for (let i = 0; i < pts.length - 1; i++) {
    const [lat0, lon0] = pts[i];
    const [lat1, lon1] = pts[i + 1];
    if (lon >= lon0 && lon <= lon1) {
      const t = lon1 === lon0 ? 0 : (lon - lon0) / (lon1 - lon0);
      return lat0 + (lat1 - lat0) * t;
    }
  }
  return pts[pts.length - 1][0];
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function offsetLngLat(lon: number, lat: number, dxM: number, dyM: number): [number, number] {
  const cosLat = Math.cos((lat * Math.PI) / 180);
  return [lon + dxM / (111320 * cosLat), lat + dyM / 111320];
}

function rectFootprint(
  centerLon: number,
  centerLat: number,
  widthM: number,
  depthM: number,
  angleRad: number,
): [number, number][] {
  const cosLat = Math.cos((centerLat * Math.PI) / 180);
  const mPerDegLat = 111320;
  const mPerDegLon = 111320 * cosLat;
  const hw = widthM / 2;
  const hd = depthM / 2;
  const ca = Math.cos(angleRad);
  const sa = Math.sin(angleRad);
  const corners: [number, number][] = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  const ring = corners.map(([x, y]): [number, number] => {
    const rx = x * ca - y * sa;
    const ry = x * sa + y * ca;
    return [centerLon + rx / mPerDegLon, centerLat + ry / mPerDegLat];
  });
  ring.push(ring[0]);
  return ring;
}

function hexFootprint(centerLon: number, centerLat: number, radiusM: number): [number, number][] {
  const cosLat = Math.cos((centerLat * Math.PI) / 180);
  const mPerDegLat = 111320;
  const mPerDegLon = 111320 * cosLat;
  const ring: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    ring.push([
      centerLon + (Math.cos(a) * radiusM) / mPerDegLon,
      centerLat + (Math.sin(a) * radiusM) / mPerDegLat,
    ]);
  }
  ring.push(ring[0]);
  return ring;
}

let cachedSkyline: GeoJSON.FeatureCollection | null = null;
function accraSkyline3DGeoJson(): GeoJSON.FeatureCollection {
  if (cachedSkyline) return cachedSkyline;
  const rand = mulberry32(20260415);
  const features: GeoJSON.Feature[] = [];

  const hubs: Array<{
    lat: number;
    lon: number;
    count: number;
    spreadLat: number;
    spreadLon: number;
    minH: number;
    maxH: number;
    sizeMin: number;
    sizeMax: number;
    angle: number;
  }> = [
    { lat: 5.549, lon: -0.207, count: 105, spreadLat: 0.011, spreadLon: 0.013, minH: 48, maxH: 195, sizeMin: 72, sizeMax: 165, angle: 0.14 },
    { lat: 5.56, lon: -0.193, count: 95, spreadLat: 0.011, spreadLon: 0.014, minH: 55, maxH: 230, sizeMin: 75, sizeMax: 170, angle: 0.22 },
    { lat: 5.603, lon: -0.178, count: 80, spreadLat: 0.011, spreadLon: 0.013, minH: 65, maxH: 260, sizeMin: 80, sizeMax: 175, angle: -0.12 },
    { lat: 5.537, lon: -0.213, count: 65, spreadLat: 0.007, spreadLon: 0.01, minH: 34, maxH: 120, sizeMin: 65, sizeMax: 140, angle: 0.28 },
    { lat: 5.569, lon: -0.206, count: 90, spreadLat: 0.011, spreadLon: 0.013, minH: 45, maxH: 175, sizeMin: 70, sizeMax: 155, angle: 0.08 },
    { lat: 5.584, lon: -0.196, count: 95, spreadLat: 0.011, spreadLon: 0.013, minH: 40, maxH: 155, sizeMin: 68, sizeMax: 150, angle: -0.18 },
    { lat: 5.635, lon: -0.155, count: 100, spreadLat: 0.016, spreadLon: 0.018, minH: 38, maxH: 165, sizeMin: 75, sizeMax: 165, angle: 0.1 },
    { lat: 5.678, lon: -0.168, count: 85, spreadLat: 0.015, spreadLon: 0.017, minH: 40, maxH: 170, sizeMin: 75, sizeMax: 160, angle: -0.08 },
    { lat: 5.573, lon: -0.175, count: 55, spreadLat: 0.011, spreadLon: 0.014, minH: 42, maxH: 155, sizeMin: 75, sizeMax: 155, angle: 0.18 },
  ];

  for (const h of hubs) {
    for (let i = 0; i < h.count; i++) {
      const r = Math.sqrt(rand()) * 0.95;
      const theta = rand() * Math.PI * 2;
      const lat = h.lat + Math.sin(theta) * h.spreadLat * r;
      const lon = h.lon + Math.cos(theta) * h.spreadLon * r;
      if (lat < coastLatAtLon(lon) + 0.0028) continue;

      const centerBoost = 1 - r * 0.55;
      const isLandmark = rand() > 0.9;
      const height = Math.round(
        (h.minH + rand() * (h.maxH - h.minH) * centerBoost) * (isLandmark ? 1.38 : 1),
      );
      const w = h.sizeMin + rand() * (h.sizeMax - h.sizeMin);
      const d = h.sizeMin + rand() * (h.sizeMax - h.sizeMin);
      const angle = h.angle + (rand() - 0.5) * 0.25;
      const shade = Math.floor(rand() * 3);

      features.push({
        type: 'Feature',
        properties: { height, shade },
        geometry: { type: 'Polygon', coordinates: [rectFootprint(lon, lat, w, d, angle)] },
      });
    }
  }

  features.push({
    type: 'Feature',
    properties: { height: 225, shade: 3 },
    geometry: { type: 'Polygon', coordinates: [hexFootprint(-0.2145, 5.5336, 48)] },
  });

  cachedSkyline = { type: 'FeatureCollection', features };
  return cachedSkyline;
}

function ghanaGeoJson(): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'Ghana' },
        geometry: { type: 'Polygon', coordinates: [closedRing(GHANA_OUTLINE_LATLON)] },
      },
    ],
  };
}

function korleGeoJson(): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { kind: 'lagoon', name: 'Korle Lagoon' },
        geometry: { type: 'Polygon', coordinates: [closedRing(KORLE_LAGOON_LATLON)] },
      },
    ],
  };
}

const PREVIEW_ROUTE_STOPS: AccraPlaceId[] = ['makola', 'jamestown', 'nima', 'makola'];

function routeGeoJson(stops: AccraPlaceId[]): GeoJSON.FeatureCollection {
  const pts = stops.length >= 2 ? stops : PREVIEW_ROUTE_STOPS;
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'AMA Collection Route', preview: stops.length < 2 ? 1 : 0 },
        geometry: {
          type: 'LineString',
          coordinates: pts.map((id) => [ACCRA_PLACES[id].lon, ACCRA_PLACES[id].lat]),
        },
      },
    ],
  };
}

const DISTRICT_RADII: Record<AccraPlaceId, { rxM: number; ryM: number; rot: number }> = {
  makola: { rxM: 1250, ryM: 920, rot: 0.15 },
  jamestown: { rxM: 1050, ryM: 760, rot: 0.25 },
  nima: { rxM: 1300, ryM: 950, rot: -0.15 },
  'asylum-down': { rxM: 1200, ryM: 900, rot: 0.08 },
  'east-legon': { rxM: 1750, ryM: 1250, rot: 0.12 },
  madina: { rxM: 1650, ryM: 1180, rot: -0.08 },
};

function districtRing(id: AccraPlaceId): [number, number][] {
  const p = ACCRA_PLACES[id];
  const { rxM, ryM, rot } = DISTRICT_RADII[id];
  const cosLat = Math.cos((p.lat * Math.PI) / 180);
  const mPerDegLat = 111320;
  const mPerDegLon = 111320 * cosLat;
  const ring: [number, number][] = [];
  const steps = 28;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const lx = Math.cos(a) * rxM;
    const ly = Math.sin(a) * ryM;
    const rx = lx * Math.cos(rot) - ly * Math.sin(rot);
    const ry = lx * Math.sin(rot) + ly * Math.cos(rot);
    const lon = p.lon + rx / mPerDegLon;
    const rawLat = p.lat + ry / mPerDegLat;
    const minCoast = coastLatAtLon(lon) + 0.0012;
    ring.push([lon, Math.max(rawLat, minCoast)]);
  }
  ring.push(ring[0]);
  return ring;
}

/** District boundary polygons — consistently coloured by the active layer(s)' exact threshold status! */
function districtsGeoJson(
  visuals: Record<AccraPlaceId, PlaceVisualState>,
  selectedLocation: SelectedLocation,
): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: PLACE_IDS.map((id) => {
      const v = visuals[id];
      const isSelected = selectedLocation === id;
      return {
        type: 'Feature',
        properties: {
          id,
          name: ACCRA_PLACES[id].name,
          color: v.hasActiveDomain ? v.color : '#94a3b8',
          active: v.hasActiveDomain ? 1 : 0,
          selected: isSelected ? 1 : 0,
        },
        geometry: { type: 'Polygon', coordinates: [districtRing(id)] },
      };
    }),
  };
}

function halosGeoJson(visuals: Record<AccraPlaceId, PlaceVisualState>): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const id of PLACE_IDS) {
    const p = ACCRA_PLACES[id];
    const v = visuals[id];
    if (!v.hasActiveDomain) continue;
    const multi = v.items.length > 1;
    for (const item of v.items) {
      const [dx, dy] = multi ? DOMAIN_BEACON_OFFSET_M[item.domain] : [0, 0];
      const [lon, lat] = offsetLngLat(p.lon, p.lat, dx, dy);
      features.push({
        type: 'Feature',
        properties: {
          id: `${id}:${item.domain}`,
          color: item.color,
          opacity:
            item.status === 'danger' ? 0.36 : item.status === 'watch' ? 0.28 : item.status === 'normal' ? 0.2 : 0.1,
        },
        geometry: { type: 'Point', coordinates: [lon, lat] },
      });
    }
  }
  return { type: 'FeatureCollection', features };
}

/**
 * Per-domain 3D extruded beacons!
 * - Single domain active (e.g. Bins only): centered beacon strictly coloured by that domain's threshold
 *   (<70% Green, 70–89% Amber, ≥90% Red) with height proportional to fill/severity.
 * - Multiple domains active: distinct side-by-side 3D pillars (Air hex, Drain hex, Bin square) so Makola's
 *   76% Amber bin is NEVER hidden behind Makola's Red PM2.5 reading!
 */
function beacons3DGeoJson(
  visuals: Record<AccraPlaceId, PlaceVisualState>,
  selectedLocation: SelectedLocation,
): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const id of PLACE_IDS) {
    const p = ACCRA_PLACES[id];
    const v = visuals[id];
    if (!v.hasActiveDomain) continue;
    const isSelected = selectedLocation === id;
    const multi = v.items.length > 1;

    for (const item of v.items) {
      const [dx, dy] = multi ? DOMAIN_BEACON_OFFSET_M[item.domain] : [0, 0];
      const [lon, lat] = offsetLngLat(p.lon, p.lat, dx, dy);
      const ratio = Math.min(1.25, Math.max(0.25, item.value / DOMAINS[item.domain].axisMax));
      const baseH =
        item.status === 'stale'
          ? 180
          : Math.round(190 + ratio * 230 + (item.status === 'danger' ? 75 : item.status === 'watch' ? 35 : 0));
      const height = isSelected ? baseH + 75 : baseH;
      const radius = multi ? (isSelected ? 72 : 56) : isSelected ? 96 : 74;

      // Waste bins are crisp 3D square pillars; Air & Drains are 3D hexagonal pillars
      const coords =
        item.domain === 'waste'
          ? rectFootprint(lon, lat, radius * 1.7, radius * 1.7, 0.2)
          : hexFootprint(lon, lat, radius);

      features.push({
        type: 'Feature',
        properties: {
          id: `${id}:${item.domain}`,
          domain: item.domain,
          color: item.color,
          height,
        },
        geometry: { type: 'Polygon', coordinates: [coords] },
      });
    }
  }
  return { type: 'FeatureCollection', features };
}

function formatShortReading(domain: Domain, value: number): string {
  if (domain === 'air_quality') return `${Math.round(value * 10) / 10} µg/m³`;
  if (domain === 'flood') return `${Math.round(value * 10) / 10} cm`;
  return `${Math.round(value)}%`;
}

function computePlaceVisuals(
  live: AllDomainsLive,
  activeLayers: Set<MapLayer>,
  now: number,
): Record<AccraPlaceId, PlaceVisualState> {
  const domains: Domain[] = (['air_quality', 'flood', 'waste'] as Domain[]).filter((d) =>
    activeLayers.has(d),
  );
  const out = {} as Record<AccraPlaceId, PlaceVisualState>;

  for (const id of PLACE_IDS) {
    const items: DomainReadingBadge[] = [];
    let bestStatus: SensorStatus | 'muted' = 'muted';
    let bestColor = '#94a3b8';

    for (const domain of domains) {
      const info = DOMAINS[domain];
      const readings = Object.values(live.lastSeenByDomain[domain]).filter(
        (r) => placeIdOf(r.device_id) === id,
      );
      if (readings.length === 0) continue;

      // Pick the worst reading in this neighbourhood for this domain (e.g., Makola bin 1 at 76% over bin 2 at 24%)
      let chosen: Reading | null = null;
      let chosenStatus: SensorStatus = 'stale';
      for (const r of readings) {
        const s: SensorStatus = isStale(r, now) ? 'stale' : levelOf(info, r.value);
        if (
          !chosen ||
          SEVERITY_RANK[s] > SEVERITY_RANK[chosenStatus] ||
          (SEVERITY_RANK[s] === SEVERITY_RANK[chosenStatus] && r.value > chosen.value)
        ) {
          chosen = r;
          chosenStatus = s;
        }
      }

      if (chosen) {
        const color = colorForDomainStatus(domain, chosenStatus);
        const statusWord = chosenStatus === 'stale' ? 'Offline' : info.levelWords[chosenStatus];
        items.push({
          domain,
          status: chosenStatus,
          color,
          value: chosen.value,
          shortText: chosenStatus === 'stale' ? 'Offline' : formatShortReading(domain, chosen.value),
          statusWord,
        });

        if (SEVERITY_RANK[chosenStatus] > SEVERITY_RANK[bestStatus]) {
          bestStatus = chosenStatus;
          bestColor = color;
        }
      }
    }

    out[id] = {
      status: bestStatus,
      color: bestColor,
      items,
      detailText:
        items.map((it) => `${DOMAINS[it.domain].tab}: ${it.shortText} (${it.statusWord})`).join(' · ') ||
        ACCRA_PLACES[id].note,
      hasActiveDomain: items.length > 0,
    };
  }
  return out;
}

function computeDrainSeverity(live: AllDomainsLive, now: number): Level {
  let worst: Level = 'normal';
  for (const r of Object.values(live.lastSeenByDomain.flood)) {
    if (isStale(r, now)) continue;
    const lv = levelOf(DOMAINS.flood, r.value);
    if (lv === 'danger') return 'danger';
    if (lv === 'watch') worst = 'watch';
  }
  return worst;
}

function attachVectorLayers(
  map: MlMap,
  theme: 'light' | 'dark',
  visuals: Record<AccraPlaceId, PlaceVisualState>,
  selectedLocation: SelectedLocation,
  drainSeverity: Level,
  routeStops: AccraPlaceId[],
  showRoute: boolean,
  showFlood: boolean,
  showDistricts: boolean,
  showBuildings: boolean,
) {
  const style = map.getStyle();
  if (!style) return;

  const isLight = theme === 'light';

  map.setLight({
    anchor: 'viewport',
    color: isLight ? '#fffdf8' : '#b8d4ff',
    intensity: isLight ? 0.62 : 0.48,
    position: [1.35, 195, 38],
  });

  const firstLabelId = style.layers?.find(
    (l) => l.type === 'symbol' && l.layout && 'text-field' in (l.layout as Record<string, unknown>),
  )?.id;

  // 1. Real OSM waterways (Odaw River, Nima Creek, Densu, Volta)
  const drainColor = colorForDomainStatus('flood', drainSeverity);
  if (map.getLayer('waterway')) {
    map.setPaintProperty('waterway', 'line-color', showFlood ? drainColor : '#7dd3fc');
    map.setPaintProperty('waterway', 'line-width', [
      'interpolate',
      ['linear'],
      ['zoom'],
      10,
      showFlood ? 2.4 : 1.2,
      14,
      showFlood ? 5.2 : 2.8,
    ]);
    map.setPaintProperty('waterway', 'line-opacity', showFlood ? 0.92 : 0.65);
  }
  if (map.getLayer('water') && isLight) {
    map.setPaintProperty('water', 'fill-color', '#c6dfee');
  }

  // 2. Korle Lagoon flood-status fill
  if (!map.getSource('sc-korle')) {
    map.addSource('sc-korle', { type: 'geojson', data: korleGeoJson() });
  }
  if (!map.getLayer('sc-korle-fill')) {
    map.addLayer(
      {
        id: 'sc-korle-fill',
        type: 'fill',
        source: 'sc-korle',
        layout: { visibility: showFlood ? 'visible' : 'none' },
        paint: {
          'fill-color': drainColor,
          'fill-opacity': drainSeverity === 'normal' ? 0.24 : 0.46,
        },
      },
      firstLabelId,
    );
  }

  // 3. Ghana National Border Highlight
  if (!map.getSource('sc-ghana')) {
    map.addSource('sc-ghana', { type: 'geojson', data: ghanaGeoJson() });
  }
  if (!map.getLayer('sc-ghana-fill')) {
    map.addLayer(
      {
        id: 'sc-ghana-fill',
        type: 'fill',
        source: 'sc-ghana',
        maxzoom: 9.5,
        paint: {
          'fill-color': isLight ? '#10b981' : '#38bdf8',
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5.5, 0.1, 9.2, 0.0],
        },
      },
      firstLabelId,
    );
  }
  if (!map.getLayer('sc-ghana-line')) {
    map.addLayer(
      {
        id: 'sc-ghana-line',
        type: 'line',
        source: 'sc-ghana',
        maxzoom: 10,
        paint: {
          'line-color': isLight ? '#0f766e' : '#38bdf8',
          'line-width': 2.4,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 5.5, 0.78, 9.5, 0.0],
        },
      },
      firstLabelId,
    );
  }

  // 3b. Threshold-Consistent Accra District Boundaries Overlay
  if (!map.getSource('sc-districts')) {
    map.addSource('sc-districts', {
      type: 'geojson',
      data: districtsGeoJson(visuals, selectedLocation),
    });
  }
  const distVis = showDistricts ? 'visible' : 'none';
  if (!map.getLayer('sc-districts-fill')) {
    map.addLayer(
      {
        id: 'sc-districts-fill',
        type: 'fill',
        source: 'sc-districts',
        layout: { visibility: distVis },
        paint: {
          'fill-color': ['get', 'color'],
          'fill-opacity': [
            'case',
            ['==', ['get', 'active'], 0],
            0.04,
            ['==', ['get', 'selected'], 1],
            0.22,
            0.12,
          ],
        },
      },
      firstLabelId,
    );
  }
  if (!map.getLayer('sc-districts-line')) {
    map.addLayer(
      {
        id: 'sc-districts-line',
        type: 'line',
        source: 'sc-districts',
        layout: { visibility: distVis },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['case', ['==', ['get', 'selected'], 1], 2.8, 1.8],
          'line-dasharray': [3, 2],
          'line-opacity': ['case', ['==', ['get', 'active'], 0], 0.3, 0.85],
        },
      },
      firstLabelId,
    );
  }

  // 4. Per-Domain Status Heatmap Halos
  if (!map.getSource('sc-halos')) {
    map.addSource('sc-halos', { type: 'geojson', data: halosGeoJson(visuals) });
  }
  if (!map.getLayer('sc-halos-circle')) {
    map.addLayer(
      {
        id: 'sc-halos-circle',
        type: 'circle',
        source: 'sc-halos',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 20, 12, 40, 15, 68],
          'circle-color': ['get', 'color'],
          'circle-opacity': ['get', 'opacity'],
          'circle-blur': 0.72,
        },
      },
      firstLabelId,
    );
  }

  // 5. AMA Waste Collection Route Line
  if (!map.getSource('sc-route')) {
    map.addSource('sc-route', {
      type: 'geojson',
      data: showRoute ? routeGeoJson(routeStops) : { type: 'FeatureCollection', features: [] },
    });
  }
  if (!map.getLayer('sc-route-casing')) {
    map.addLayer(
      {
        id: 'sc-route-casing',
        type: 'line',
        source: 'sc-route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': isLight ? '#ffffff' : '#0f172a',
          'line-width': 7.5,
          'line-opacity': 0.92,
        },
      },
      firstLabelId,
    );
  }
  if (!map.getLayer('sc-route-line')) {
    map.addLayer(
      {
        id: 'sc-route-line',
        type: 'line',
        source: 'sc-route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#0d9488',
          'line-width': 3.8,
          'line-dasharray': [2.2, 1.4],
        },
      },
      firstLabelId,
    );
  }

  const bldgVis = showBuildings ? 'visible' : 'none';

  // 6. Real OSM 3D Extruded Buildings
  if (!map.getLayer('sc-osm-buildings-3d')) {
    const hasOpenMapTiles = Boolean(style.sources?.openmaptiles);
    const hasProtomaps = Boolean(style.sources?.protomaps);
    const sourceId = hasOpenMapTiles ? 'openmaptiles' : hasProtomaps ? 'protomaps' : null;
    const sourceLayer = hasOpenMapTiles ? 'building' : hasProtomaps ? 'buildings' : null;
    if (sourceId && sourceLayer) {
      map.addLayer({
        id: 'sc-osm-buildings-3d',
        source: sourceId,
        'source-layer': sourceLayer,
        type: 'fill-extrusion',
        minzoom: 13.5,
        layout: { visibility: bldgVis },
        paint: {
          'fill-extrusion-color': isLight ? '#d8e0e8' : '#26364d',
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 14],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], ['get', 'min_height'], 0],
          'fill-extrusion-opacity': 0.85,
        },
      });
    }
  }

  // 7. Sculpted 3D Architectural Clay Skyline
  if (!map.getSource('sc-skyline-3d')) {
    map.addSource('sc-skyline-3d', { type: 'geojson', data: accraSkyline3DGeoJson() });
  }
  if (!map.getLayer('sc-skyline-extrusion')) {
    map.addLayer({
      id: 'sc-skyline-extrusion',
      type: 'fill-extrusion',
      source: 'sc-skyline-3d',
      minzoom: 10.2,
      layout: { visibility: bldgVis },
      paint: {
        'fill-extrusion-color': isLight
          ? ['match', ['get', 'shade'], 0, '#e8edf2', 1, '#dde4ec', 2, '#d1dbe6', '#f59e0b']
          : ['match', ['get', 'shade'], 0, '#2a3a52', 1, '#223045', 2, '#334663', '#fbbf24'],
        'fill-extrusion-height': [
          'interpolate',
          ['linear'],
          ['zoom'],
          10.2,
          0,
          11.2,
          ['get', 'height'],
          14.8,
          ['*', ['get', 'height'], 0.55],
        ],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': isLight ? 0.88 : 0.84,
      },
    });
  }

  // 8. Per-Domain Live 3D Extruded Sensor Beacons
  if (!map.getSource('sc-beacons-3d')) {
    map.addSource('sc-beacons-3d', {
      type: 'geojson',
      data: beacons3DGeoJson(visuals, selectedLocation),
    });
  }
  if (!map.getLayer('sc-beacons-extrusion')) {
    map.addLayer({
      id: 'sc-beacons-extrusion',
      type: 'fill-extrusion',
      source: 'sc-beacons-3d',
      minzoom: 10.2,
      paint: {
        'fill-extrusion-color': ['get', 'color'],
        'fill-extrusion-height': [
          'interpolate',
          ['linear'],
          ['zoom'],
          10.2,
          0,
          11.2,
          ['get', 'height'],
          14.8,
          ['*', ['get', 'height'], 0.55],
        ],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.94,
      },
    });
  }
}

export function AccraMap3D({
  theme,
  selectedLocation,
  onSelectLocation,
  live,
  activeLayers,
  routeStops,
  reportPins = [],
  showControls = true,
  controlsBottomPx = 24,
}: AccraMap3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const placeMarkersRef = useRef<Record<string, { marker: Marker; el: HTMLButtonElement }>>({});
  const reportMarkersRef = useRef<Marker[]>([]);
  const lastThemeRef = useRef(theme);
  const [styleReadyTick, setStyleReadyTick] = useState(0);

  const [is2D, setIs2D] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('accra');

  const now = live.updatedAt ? live.updatedAt.getTime() : Date.now();
  const visuals = useMemo(() => computePlaceVisuals(live, activeLayers, now), [live, activeLayers, now]);
  const drainSeverity = useMemo(() => computeDrainSeverity(live, now), [live, now]);
  const showRoute = activeLayers.has('route');
  const showFlood = activeLayers.has('flood');
  const showDistricts = activeLayers.has('districts');
  const showBuildings = activeLayers.has('buildings');
  const showReports = activeLayers.has('reports');

  const latestRef = useRef({
    visuals,
    selectedLocation,
    drainSeverity,
    routeStops,
    showRoute,
    showFlood,
    showDistricts,
    showBuildings,
    theme,
  });
  latestRef.current = {
    visuals,
    selectedLocation,
    drainSeverity,
    routeStops,
    showRoute,
    showFlood,
    showDistricts,
    showBuildings,
    theme,
  };

  const onSelectRef = useRef(onSelectLocation);
  onSelectRef.current = onSelectLocation;

  // Initialize MapLibre GL map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = new maplibregl.Map({
      container: el,
      style: theme === 'dark' ? STYLE_DARK : STYLE_LIGHT,
      center: ACCRA_VIEW.center,
      zoom: ACCRA_VIEW.zoom,
      pitch: ACCRA_VIEW.pitch,
      bearing: ACCRA_VIEW.bearing,
      maxPitch: 70,
      attributionControl: false,
      canvasContextAttributes: { antialias: true },
    });

    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

    const onStyleReady = () => {
      const cur = latestRef.current;
      attachVectorLayers(
        map,
        cur.theme,
        cur.visuals,
        cur.selectedLocation,
        cur.drainSeverity,
        cur.routeStops,
        cur.showRoute,
        cur.showFlood,
        cur.showDistricts,
        cur.showBuildings,
      );
      setStyleReadyTick((t) => t + 1);
    };

    map.on('style.load', onStyleReady);
    mapRef.current = map;

    const markers: Record<string, { marker: Marker; el: HTMLButtonElement }> = {};
    for (const id of PLACE_IDS) {
      const place = ACCRA_PLACES[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ml-place-pin';
      btn.setAttribute('aria-label', `${place.label} monitoring point`);
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onSelectRef.current(id);
      });

      const marker = new maplibregl.Marker({ element: btn, anchor: 'bottom', offset: [0, -28] })
        .setLngLat([place.lon, place.lat])
        .addTo(map);
      markers[id] = { marker, el: btn };
    }
    placeMarkersRef.current = markers;

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      for (const entry of Object.values(placeMarkersRef.current)) entry.marker.remove();
      placeMarkersRef.current = {};
      for (const m of reportMarkersRef.current) m.remove();
      reportMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch basemap style when theme toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || lastThemeRef.current === theme) return;
    lastThemeRef.current = theme;
    map.setStyle(theme === 'dark' ? STYLE_DARK : STYLE_LIGHT);
  }, [theme]);

  // Deterministically update ALL GeoJSON sources, layer visibilities, and multi-domain callout badges
  // (Check source existence directly instead of map.isStyleLoaded(), which can be false while tiles stream!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const id of PLACE_IDS) {
      const entry = placeMarkersRef.current[id];
      if (!entry) continue;
      const p = ACCRA_PLACES[id];
      const v = visuals[id];
      const isSelected = selectedLocation === id;

      entry.el.style.display = v.hasActiveDomain ? 'flex' : 'none';
      entry.el.className = `ml-place-pin tone-${v.status}${isSelected ? ' selected' : ''}`;
      entry.el.title = `${p.label} — ${v.detailText}`;

      // Show a distinct threshold-coloured badge for EACH enabled domain at this location
      const chipsHtml = v.items
        .map((it) => {
          const shapeCls = it.domain === 'waste' ? 'ml-chip-sq' : it.domain === 'flood' ? 'ml-chip-drop' : 'ml-chip-dot';
          return `<span class="ml-domain-chip"><span class="${shapeCls}" style="background:${it.color}"></span><span class="ml-pin-val">${it.shortText}</span></span>`;
        })
        .join('');

      entry.el.innerHTML = `
        <span class="ml-pin-pill">
          <strong>${p.name}</strong>
          ${chipsHtml}
        </span>
      `;
    }

    // Update GeoJSON sources unconditionally whenever they exist (never skip because tiles are streaming)
    const haloSrc = map.getSource('sc-halos') as GeoJSONSource | undefined;
    haloSrc?.setData(halosGeoJson(visuals));

    const beaconSrc = map.getSource('sc-beacons-3d') as GeoJSONSource | undefined;
    beaconSrc?.setData(beacons3DGeoJson(visuals, selectedLocation));

    const distSrc = map.getSource('sc-districts') as GeoJSONSource | undefined;
    distSrc?.setData(districtsGeoJson(visuals, selectedLocation));

    const routeSrc = map.getSource('sc-route') as GeoJSONSource | undefined;
    routeSrc?.setData(showRoute ? routeGeoJson(routeStops) : { type: 'FeatureCollection', features: [] });

    const distVis = showDistricts ? 'visible' : 'none';
    if (map.getLayer('sc-districts-fill')) map.setLayoutProperty('sc-districts-fill', 'visibility', distVis);
    if (map.getLayer('sc-districts-line')) map.setLayoutProperty('sc-districts-line', 'visibility', distVis);

    const bldgVis = showBuildings ? 'visible' : 'none';
    if (map.getLayer('sc-skyline-extrusion')) map.setLayoutProperty('sc-skyline-extrusion', 'visibility', bldgVis);
    if (map.getLayer('sc-osm-buildings-3d')) map.setLayoutProperty('sc-osm-buildings-3d', 'visibility', bldgVis);

    const drainColor = colorForDomainStatus('flood', drainSeverity);
    const floodVis = showFlood ? 'visible' : 'none';
    if (map.getLayer('waterway')) {
      map.setPaintProperty('waterway', 'line-color', showFlood ? drainColor : '#7dd3fc');
      map.setPaintProperty('waterway', 'line-width', [
        'interpolate',
        ['linear'],
        ['zoom'],
        10,
        showFlood ? 2.4 : 1.2,
        14,
        showFlood ? 5.2 : 2.8,
      ]);
      map.setPaintProperty('waterway', 'line-opacity', showFlood ? 0.92 : 0.65);
    }
    if (map.getLayer('sc-korle-fill')) {
      map.setLayoutProperty('sc-korle-fill', 'visibility', floodVis);
      map.setPaintProperty('sc-korle-fill', 'fill-color', drainColor);
      map.setPaintProperty('sc-korle-fill', 'fill-opacity', drainSeverity === 'normal' ? 0.24 : 0.46);
    }
  }, [
    visuals,
    selectedLocation,
    drainSeverity,
    routeStops,
    showRoute,
    showFlood,
    showDistricts,
    showBuildings,
    styleReadyTick,
  ]);

  // Sync Citizen Report pins
  useEffect(() => {
    const map = mapRef.current;
    for (const m of reportMarkersRef.current) m.remove();
    reportMarkersRef.current = [];
    if (!map || !showReports || reportPins.length === 0) return;

    const added: Marker[] = [];
    for (const pin of reportPins) {
      const el = document.createElement('div');
      el.className = 'ml-report-pin';
      el.title = `${pin.category}: ${pin.description}`;
      el.innerHTML = '<span>!</span>';
      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([pin.lon, pin.lat])
        .setPopup(
          new maplibregl.Popup({ offset: 14, closeButton: false }).setHTML(
            `<strong>${pin.category}</strong><br/><small>${pin.description.slice(0, 120)}</small>`,
          ),
        )
        .addTo(map);
      added.push(marker);
    }
    reportMarkersRef.current = added;
  }, [reportPins, showReports]);

  // Smooth camera flyTo when selectedLocation changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (selectedLocation === 'all') {
      if (viewMode === 'accra') {
        map.flyTo({
          center: ACCRA_VIEW.center,
          zoom: ACCRA_VIEW.zoom,
          pitch: is2D ? 0 : ACCRA_VIEW.pitch,
          bearing: ACCRA_VIEW.bearing,
          duration: 950,
        });
      }
      return;
    }
    setViewMode('accra');
    const p = ACCRA_PLACES[selectedLocation];
    map.flyTo({
      center: [p.lon, p.lat],
      zoom: 13.8,
      pitch: is2D ? 0 : 64,
      bearing: -22,
      duration: 1050,
    });
  }, [selectedLocation, is2D, viewMode]);

  const handleZoomIn = useCallback(() => mapRef.current?.zoomIn({ duration: 300 }), []);
  const handleZoomOut = useCallback(() => mapRef.current?.zoomOut({ duration: 300 }), []);

  const handleRecenter = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    setViewMode('accra');
    onSelectLocation('all');
    map.flyTo({
      center: ACCRA_VIEW.center,
      zoom: ACCRA_VIEW.zoom,
      pitch: is2D ? 0 : ACCRA_VIEW.pitch,
      bearing: ACCRA_VIEW.bearing,
      duration: 850,
    });
  }, [is2D, onSelectLocation]);

  const handleToggle2D = useCallback(() => {
    const map = mapRef.current;
    setIs2D((prev) => {
      const next = !prev;
      map?.easeTo({
        pitch: next ? 0 : viewMode === 'ghana' ? GHANA_VIEW.pitch : ACCRA_VIEW.pitch,
        bearing: next ? 0 : ACCRA_VIEW.bearing,
        duration: 550,
      });
      return next;
    });
  }, [viewMode]);

  const handleToggleViewMode = useCallback(() => {
    const map = mapRef.current;
    setViewMode((prev) => {
      const next: ViewMode = prev === 'accra' ? 'ghana' : 'accra';
      map?.flyTo({
        center: next === 'ghana' ? GHANA_VIEW.center : ACCRA_VIEW.center,
        zoom: next === 'ghana' ? GHANA_VIEW.zoom : ACCRA_VIEW.zoom,
        pitch: is2D ? 0 : next === 'ghana' ? GHANA_VIEW.pitch : ACCRA_VIEW.pitch,
        bearing: next === 'ghana' ? 0 : ACCRA_VIEW.bearing,
        duration: 1100,
      });
      return next;
    });
  }, [is2D]);

  const handleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => undefined);
    } else {
      document.exitFullscreen?.().catch(() => undefined);
    }
  }, []);

  // Context-aware threshold legend matching whichever domain layers are active
  const legendItems = useMemo(() => {
    const airOn = activeLayers.has('air_quality');
    const floodOn = activeLayers.has('flood');
    const wasteOn = activeLayers.has('waste');
    if (wasteOn && !airOn && !floodOn) {
      return [
        { color: '#16a34a', label: 'OK (<70%)' },
        { color: '#f59e0b', label: 'Collect soon (70–89%)' },
        { color: '#dc2626', label: 'Collect now (≥90%)' },
      ];
    }
    if (floodOn && !airOn && !wasteOn) {
      return [
        { color: '#0284c7', label: 'Normal (<50 cm)' },
        { color: '#f59e0b', label: 'Watch (50–59 cm)' },
        { color: '#dc2626', label: 'Warning (≥60 cm)' },
      ];
    }
    if (airOn && !floodOn && !wasteOn) {
      return [
        { color: '#16a34a', label: 'Acceptable (<35.5)' },
        { color: '#f59e0b', label: 'At risk (35.5–55.4)' },
        { color: '#dc2626', label: 'Unhealthy (≥55.5)' },
        { color: '#94a3b8', label: 'Offline' },
      ];
    }
    return [
      { color: '#16a34a', label: 'Normal / OK' },
      { color: '#0284c7', label: 'Drain normal' },
      { color: '#f59e0b', label: 'Watch / ≥70%' },
      { color: '#dc2626', label: 'Warning / Unhealthy' },
    ];
  }, [activeLayers]);

  const controlStyle: CSSProperties = {
    position: 'fixed',
    right: 18,
    bottom: controlsBottomPx,
    zIndex: 26,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 8,
    pointerEvents: 'auto',
  };

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div
        ref={containerRef}
        className="accra-maplibre-canvas"
        style={{ width: '100%', height: '100%' }}
        aria-label="Interactive 3D map of Greater Accra and Ghana"
      />

      {showControls && (
        <>
          {/* Threshold Legend synced with active map layers */}
          <div
            className="glass-pill map-threshold-legend"
            style={{ position: 'fixed', left: 92, bottom: controlsBottomPx, zIndex: 24, pointerEvents: 'auto' }}
            aria-label="Active map threshold legend"
          >
            {legendItems.map((it) => (
              <span key={it.label} className="map-legend-item">
                <span className="map-legend-dot" style={{ background: it.color }} aria-hidden="true" />
                {it.label}
              </span>
            ))}
          </div>

          <div style={controlStyle} className="map-controls-stack">
            <div className="map-ctrl-col">
              <button type="button" className="map-ctrl-btn" onClick={handleZoomIn} title="Zoom in" aria-label="Zoom in">
                +
              </button>
              <button type="button" className="map-ctrl-btn" onClick={handleZoomOut} title="Zoom out" aria-label="Zoom out">
                −
              </button>
            </div>

            <div className="map-ctrl-row">
              <button
                type="button"
                className="map-ctrl-btn"
                onClick={handleRecenter}
                title="Recenter on Greater Accra"
                aria-label="Recenter on Greater Accra"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
              </button>

              <button
                type="button"
                className={`map-ctrl-btn${is2D ? ' active' : ''}`}
                onClick={handleToggle2D}
                title={is2D ? 'Switch to 3D tilted view' : 'Switch to flat 2D view'}
                aria-pressed={is2D}
              >
                {is2D ? '3D' : '2D'}
              </button>

              <button
                type="button"
                className={`map-ctrl-btn${viewMode === 'ghana' ? ' active' : ''}`}
                onClick={handleToggleViewMode}
                title={viewMode === 'ghana' ? 'Fly into Greater Accra' : 'Zoom out to Ghana'}
                aria-pressed={viewMode === 'ghana'}
              >
                {viewMode === 'ghana' ? 'ACC' : 'GH'}
              </button>

              <button
                type="button"
                className="map-ctrl-btn"
                onClick={handleFullscreen}
                title="Toggle fullscreen"
                aria-label="Toggle fullscreen"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="15 3 21 3 21 9" />
                  <polyline points="9 21 3 21 3 15" />
                  <line x1="21" y1="3" x2="14" y2="10" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </svg>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
