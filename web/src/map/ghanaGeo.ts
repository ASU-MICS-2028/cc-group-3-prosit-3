// Geographic geometry and projection helpers for Ghana and the Greater Accra pilot basin.
// Coordinates are real WGS-84 [lat, lon] pairs projected onto the Three.js XZ plane
// (+X = East, -Z = North, +Z = South / Gulf of Guinea).
import { ACCRA_PLACES, type AccraPlaceId } from '../accraPlaces';

export type LatLon = readonly [lat: number, lon: number];

export interface AccraRoad {
  name: string;
  width: number;
  coords: ReadonlyArray<LatLon>;
}

// Greater Accra projection anchor near Makola / Asylum Down / Nima core.
export const ACCRA_ORIGIN_LAT = 5.585;
export const ACCRA_ORIGIN_LON = -0.19;
// 380 units/deg keeps all 6 pilot neighbourhoods cleanly within x ∈ [-15, 16], z ∈ [-36.5, 20].
export const ACCRA_SCALE = 380;
const ACCRA_COS_LAT = Math.cos((ACCRA_ORIGIN_LAT * Math.PI) / 180);

/** Project WGS-84 (lat, lon) into Greater Accra 3D world coordinates [x, z]. */
export function projectAccra(lat: number, lon: number): [number, number] {
  const x = (lon - ACCRA_ORIGIN_LON) * ACCRA_SCALE * ACCRA_COS_LAT;
  const z = -(lat - ACCRA_ORIGIN_LAT) * ACCRA_SCALE;
  return [x, z];
}

/** World-plane [x, z] position for one of the 6 canonical Accra pilot neighbourhoods. */
export function placeWorldPos(id: AccraPlaceId): [number, number] {
  const place = ACCRA_PLACES[id];
  return projectAccra(place.lat, place.lon);
}

// Ghana national overview projection (for the extruded Ghana silhouette base plate).
export const GHANA_ORIGIN_LAT = 7.95;
export const GHANA_ORIGIN_LON = -1.05;
export const GHANA_SCALE = 13.5;
const GHANA_COS_LAT = Math.cos((GHANA_ORIGIN_LAT * Math.PI) / 180);

/** Project WGS-84 (lat, lon) onto the Ghana national 3D silhouette plane [x, z]. */
export function projectGhana(lat: number, lon: number): [number, number] {
  const x = (lon - GHANA_ORIGIN_LON) * GHANA_SCALE * GHANA_COS_LAT;
  const z = -(lat - GHANA_ORIGIN_LAT) * GHANA_SCALE;
  return [x, z];
}

/**
 * Simplified real national outline of Ghana [lat, lon] (counter-clockwise from SW coast),
 * spanning Gulf of Guinea (~4.74°N at Cape Three Points to ~6.11°N at Aflao) up to the
 * northern Burkina Faso border (~11.14°N near Bawku), from -3.25°W to +1.20°E.
 */
export const GHANA_OUTLINE_LATLON: ReadonlyArray<LatLon> = [
  // Gulf of Guinea coastline (west -> east)
  [5.09, -3.11], // Half Assini / New Town (Côte d'Ivoire border)
  [4.96, -2.59], // Axim Bay
  [4.74, -2.09], // Cape Three Points (southernmost tip)
  [4.88, -1.76], // Takoradi / Sekondi
  [5.08, -1.35], // Elmina
  [5.11, -1.24], // Cape Coast
  [5.20, -0.94], // Saltpond
  [5.34, -0.62], // Winneba
  [5.53, -0.21], // Accra / Jamestown
  [5.62, 0.0], // Tema
  [5.77, 0.63], // Ada Foah (Volta estuary)
  [5.91, 0.99], // Keta Spit
  [6.11, 1.2], // Aflao (Togo coastal border)
  // Eastern border with Togo (south -> north)
  [6.32, 0.91],
  [6.55, 0.65], // Ho / Akanu
  [6.88, 0.56],
  [7.15, 0.6], // Hohoe / Wli
  [7.62, 0.57],
  [8.18, 0.56], // Nkwanta
  [8.72, 0.48],
  [9.35, 0.42], // Saboba / Oti River
  [9.96, 0.31], // Chereponi
  [10.52, 0.04], // Bunkpurugu
  [10.88, -0.02],
  [11.14, -0.14], // Kulungugu / Bawku (NE corner)
  // Northern border with Burkina Faso (east -> west)
  [11.07, -0.65],
  [10.99, -1.11], // Paga / Bolgatanga
  [10.96, -1.62],
  [10.95, -2.04], // Tumu
  [11.0, -2.52],
  [10.99, -2.77], // Hamile (NW corner)
  // Western border (Black Volta & Côte d'Ivoire, north -> south)
  [10.55, -2.83], // Lawra
  [10.02, -2.78], // Wa west
  [9.42, -2.74],
  [8.95, -2.73], // Bole
  [8.42, -2.58],
  [7.95, -2.79], // Sampa
  [7.55, -2.92],
  [7.28, -3.02], // Dormaa Ahenkro
  [6.82, -3.14],
  [6.25, -3.25], // Dadieso (westernmost bulge)
  [5.86, -3.12], // Enchi
  [5.51, -2.87], // Jewi Wharf / Tano River
];

/**
 * Simplified Lake Volta reservoir polygon [lat, lon], from Akosombo Dam northwards
 * along the main stem and White Volta / Oti branches.
 */
export const VOLTA_LAKE_LATLON: ReadonlyArray<LatLon> = [
  [6.3, 0.06], // Akosombo Dam
  [6.55, 0.14],
  [6.86, 0.24], // Kpando
  [7.22, 0.21],
  [7.56, 0.11],
  [7.85, 0.13], // Oti arm east
  [8.38, 0.18],
  [8.46, 0.07],
  [8.02, -0.03],
  [8.32, -0.22], // Northern arm
  [8.72, -0.58],
  [8.92, -0.96], // White Volta confluence
  [8.78, -1.07],
  [8.35, -0.78], // Yeji
  [8.12, -0.45],
  [7.78, -0.15], // Kete Krachi west
  [7.48, -0.08], // Afram confluence
  [7.08, -0.26], // Afram Plains arm
  [6.96, -0.16],
  [7.15, 0.01],
  [6.74, -0.02],
  [6.44, -0.01],
];

/** Reference Ghana cities for national overview context. */
export const GHANA_CITIES_LATLON: ReadonlyArray<{ name: string; lat: number; lon: number; isPilot?: boolean }> = [
  { name: 'Greater Accra · Pilot', lat: 5.585, lon: -0.19, isPilot: true },
  { name: 'Kumasi', lat: 6.69, lon: -1.62 },
  { name: 'Tamale', lat: 9.4, lon: -0.84 },
  { name: 'Takoradi', lat: 4.89, lon: -1.75 },
];

/**
 * Real Greater Accra Gulf of Guinea coastline polyline [lat, lon] (west -> east):
 * Dansoman / Korle Gonno -> Jamestown -> Osu -> Labadi -> Teshie -> Nungua -> Tema.
 */
export const ACCRA_COAST_LATLON: ReadonlyArray<LatLon> = [
  [5.505, -0.34],
  [5.515, -0.295],
  [5.522, -0.258],
  [5.527, -0.236],
  [5.528, -0.224], // Korle Lagoon outfall
  [5.53, -0.213], // Jamestown
  [5.537, -0.201], // Ussher Town / Ministries
  [5.545, -0.188], // Independence Square
  [5.548, -0.178], // Osu / Christiansborg
  [5.556, -0.153], // Labadi Beach
  [5.566, -0.128],
  [5.575, -0.105], // Teshie
  [5.59, -0.072], // Nungua
  [5.608, -0.032], // Sakumono
  [5.622, 0.012], // Tema
  [5.635, 0.06],
];

/**
 * Odaw River main channel [lat, lon] from Madina/Legon watershed through Alajo,
 * Nima confluence, Asylum Down & Kwame Nkrumah Circle into Korle Lagoon & Gulf of Guinea.
 */
export const ODAW_RIVER_LATLON: ReadonlyArray<LatLon> = [
  [5.676, -0.175], // Madina / Legon upper catchment
  [5.654, -0.185],
  [5.63, -0.193],
  [5.607, -0.2], // Dzorwulu / Alajo
  [5.591, -0.205],
  [5.58, -0.208], // Nima tributary confluence
  [5.569, -0.21], // Asylum Down / Odaw main channel
  [5.559, -0.214], // Kwame Nkrumah Circle
  [5.548, -0.218], // Adabraka / Agbogbloshie
  [5.539, -0.221], // Korle Lagoon
  [5.533, -0.223],
  [5.528, -0.224], // Gulf of Guinea outfall
];

/** Nima Gutter drainage tributary joining the Odaw River. */
export const NIMA_DRAIN_LATLON: ReadonlyArray<LatLon> = [
  [5.589, -0.187],
  [5.585, -0.194], // Nima dense corridor
  [5.582, -0.201],
  [5.58, -0.208], // Joins Odaw River
];

/** Korle Lagoon basin outline [lat, lon] just inland of Jamestown. */
export const KORLE_LAGOON_LATLON: ReadonlyArray<LatLon> = [
  [5.532, -0.225],
  [5.537, -0.226],
  [5.543, -0.223],
  [5.545, -0.219],
  [5.54, -0.217],
  [5.534, -0.219],
  [5.53, -0.222],
];

/** Major Accra arterial roads for spatial orientation on the 3D clay base. */
export const ACCRA_ROADS_LATLON: ReadonlyArray<AccraRoad> = [
  {
    name: 'N1 Highway',
    width: 0.72,
    coords: [
      [5.596, -0.295],
      [5.604, -0.252],
      [5.61, -0.215],
      [5.613, -0.184],
      [5.618, -0.152],
      [5.629, -0.108],
      [5.642, -0.055],
    ],
  },
  {
    name: 'Ring Road',
    width: 0.62,
    coords: [
      [5.541, -0.237],
      [5.556, -0.224],
      [5.563, -0.213],
      [5.569, -0.201],
      [5.566, -0.188],
      [5.56, -0.177],
      [5.551, -0.174],
    ],
  },
  {
    name: 'Liberation Road (N4)',
    width: 0.66,
    coords: [
      [5.546, -0.203],
      [5.561, -0.195],
      [5.582, -0.187],
      [5.607, -0.181],
      [5.635, -0.178],
      [5.661, -0.173],
      [5.686, -0.167],
    ],
  },
  {
    name: 'High Street',
    width: 0.56,
    coords: [
      [5.534, -0.217],
      [5.541, -0.207],
      [5.547, -0.194],
      [5.551, -0.178],
      [5.56, -0.151],
      [5.578, -0.107],
    ],
  },
  {
    name: 'East Legon Link',
    width: 0.5,
    coords: [
      [5.614, -0.182],
      [5.626, -0.167],
      [5.636, -0.153],
      [5.649, -0.132],
    ],
  },
];

/** Interpolated coastline Z in Accra world space at a given world X (points with z > coastZ are ocean). */
export function accraCoastZAtX(x: number): number {
  const pts = ACCRA_COAST_LATLON.map(([lat, lon]) => projectAccra(lat, lon));
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[i + 1];
    if (x >= x0 && x <= x1) {
      const t = x1 === x0 ? 0 : (x - x0) / (x1 - x0);
      return z0 + (z1 - z0) * t;
    }
  }
  return pts[pts.length - 1][1];
}
