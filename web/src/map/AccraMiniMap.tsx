// Reusable lightweight MapLibre GL mini-map for embedded detail cards (Flood Odaw corridor & Waste Bin map).
// Renders real Accra roads, Gulf of Guinea coastline, real Odaw River & Korle Lagoon flood corridor,
// live clickable sensor pins, and optional dashed waste collection route.
import { useEffect, useRef } from 'react';
import type { GeoJSONSource, Map as MlMap, Marker } from 'maplibre-gl';
import { maplibregl } from './maplibreSetup';
import { ACCRA_PLACES, type AccraPlaceId } from '../accraPlaces';
import { KORLE_LAGOON_LATLON, NIMA_DRAIN_LATLON, ODAW_RIVER_LATLON, type LatLon } from './ghanaGeo';

export interface MiniMapPin {
  id: string;
  label: string;
  valueText?: string;
  lat: number;
  lon: number;
  color: string;
  shape: 'square' | 'circle' | 'drop';
  selected?: boolean;
  placeId?: AccraPlaceId | null;
  title?: string;
}

export interface AccraMiniMapProps {
  center?: [number, number]; // [lon, lat]
  zoom?: number;
  height?: number;
  pins: MiniMapPin[];
  routeStops?: AccraPlaceId[];
  drainColor?: string;
  showOdaw?: boolean;
  onPinClick?: (pin: MiniMapPin) => void;
  ariaLabel?: string;
}

const STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/positron';
const STYLE_DARK = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

function toLngLat(coords: ReadonlyArray<LatLon>): [number, number][] {
  return coords.map(([lat, lon]) => [lon, lat]);
}

function odawData(): GeoJSON.FeatureCollection {
  const lagoon = toLngLat(KORLE_LAGOON_LATLON);
  lagoon.push(lagoon[0]);
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { kind: 'channel' }, geometry: { type: 'LineString', coordinates: toLngLat(ODAW_RIVER_LATLON) } },
      { type: 'Feature', properties: { kind: 'tributary' }, geometry: { type: 'LineString', coordinates: toLngLat(NIMA_DRAIN_LATLON) } },
      { type: 'Feature', properties: { kind: 'lagoon' }, geometry: { type: 'Polygon', coordinates: [lagoon] } },
    ],
  };
}

function routeData(stops: AccraPlaceId[]): GeoJSON.FeatureCollection {
  if (stops.length < 2) return { type: 'FeatureCollection', features: [] };
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: stops.map((id) => [ACCRA_PLACES[id].lon, ACCRA_PLACES[id].lat]),
        },
      },
    ],
  };
}

function currentDocTheme(): 'light' | 'dark' {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function AccraMiniMap({
  center = [-0.194, 5.588],
  zoom = 11.4,
  height = 280,
  pins,
  routeStops = [],
  drainColor = '#0ea5e9',
  showOdaw = true,
  onPinClick,
  ariaLabel = 'Greater Accra geographic map',
}: AccraMiniMapProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const clickRef = useRef(onPinClick);
  clickRef.current = onPinClick;
  const propsRef = useRef({ routeStops, drainColor, showOdaw });
  propsRef.current = { routeStops, drainColor, showOdaw };

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;

    let activeTheme = currentDocTheme();
    const map = new maplibregl.Map({
      container: el,
      style: activeTheme === 'dark' ? STYLE_DARK : STYLE_LIGHT,
      center,
      zoom,
      pitch: 18,
      attributionControl: false,
      cooperativeGestures: true,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    const addOverlays = () => {
      const p = propsRef.current;
      // Highlight REAL OSM river & drain channels directly from the vector tiles
      if (map.getLayer('waterway')) {
        map.setPaintProperty('waterway', 'line-color', p.showOdaw ? p.drainColor : '#7dd3fc');
        map.setPaintProperty('waterway', 'line-width', [
          'interpolate',
          ['linear'],
          ['zoom'],
          10,
          p.showOdaw ? 2.4 : 1.2,
          14,
          p.showOdaw ? 5.0 : 2.5,
        ]);
        map.setPaintProperty('waterway', 'line-opacity', 0.92);
      }
      if (map.getLayer('water') && activeTheme === 'light') {
        map.setPaintProperty('water', 'fill-color', '#c7e0f0');
      }
      if (!map.getSource('mm-odaw')) {
        map.addSource('mm-odaw', { type: 'geojson', data: odawData() });
      }
      if (!map.getLayer('mm-lagoon')) {
        map.addLayer({
          id: 'mm-lagoon',
          type: 'fill',
          source: 'mm-odaw',
          filter: ['==', ['get', 'kind'], 'lagoon'],
          layout: { visibility: p.showOdaw ? 'visible' : 'none' },
          paint: { 'fill-color': p.drainColor, 'fill-opacity': 0.24 },
        });
      }
      if (!map.getSource('mm-route')) {
        map.addSource('mm-route', { type: 'geojson', data: routeData(p.routeStops) });
      }
      if (!map.getLayer('mm-route-line')) {
        map.addLayer({
          id: 'mm-route-line',
          type: 'line',
          source: 'mm-route',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#0d9488', 'line-width': 3.2, 'line-dasharray': [2, 1.5] },
        });
      }
    };

    map.on('style.load', addOverlays);
    mapRef.current = map;

    // Watch <html data-theme> so mini-maps switch light/dark automatically
    const mo = new MutationObserver(() => {
      const next = currentDocTheme();
      if (next !== activeTheme) {
        activeTheme = next;
        map.setStyle(next === 'dark' ? STYLE_DARK : STYLE_LIGHT);
      }
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(el);

    return () => {
      mo.disconnect();
      ro.disconnect();
      for (const m of markersRef.current) m.remove();
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update GeoJSON overlays
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const vis = showOdaw ? 'visible' : 'none';
    if (map.getLayer('waterway')) {
      map.setPaintProperty('waterway', 'line-color', showOdaw ? drainColor : '#7dd3fc');
    }
    if (map.getLayer('mm-lagoon')) {
      map.setLayoutProperty('mm-lagoon', 'visibility', vis);
      map.setPaintProperty('mm-lagoon', 'fill-color', drainColor);
    }
    const rSrc = map.getSource('mm-route') as GeoJSONSource | undefined;
    rSrc?.setData(routeData(routeStops));
  }, [routeStops, drainColor, showOdaw]);

  // Update HTML markers
  useEffect(() => {
    const map = mapRef.current;
    for (const m of markersRef.current) m.remove();
    markersRef.current = [];
    if (!map) return;

    const added: Marker[] = [];
    for (const pin of pins) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mm-pin mm-shape-${pin.shape}${pin.selected ? ' selected' : ''}`;
      btn.title = pin.title ?? `${pin.label}${pin.valueText ? `: ${pin.valueText}` : ''}`;
      btn.innerHTML = `
        <span class="mm-pin-mark" style="background:${pin.color}"></span>
        <span class="mm-pin-label">
          <strong>${pin.label}</strong>
          ${pin.valueText ? `<em>${pin.valueText}</em>` : ''}
        </span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        clickRef.current?.(pin);
      });
      const marker = new maplibregl.Marker({ element: btn, anchor: 'center' })
        .setLngLat([pin.lon, pin.lat])
        .addTo(map);
      added.push(marker);
    }
    markersRef.current = added;
  }, [pins]);

  return (
    <div
      ref={boxRef}
      className="mm-canvas-wrap"
      style={{ width: '100%', height, borderRadius: 12, overflow: 'hidden', position: 'relative' }}
      aria-label={ariaLabel}
    />
  );
}
