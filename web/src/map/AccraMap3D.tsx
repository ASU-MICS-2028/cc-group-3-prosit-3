import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import * as THREE from 'three';
import { ACCRA_PLACES, PLACE_IDS, placeIdOf, type AccraPlaceId, type SelectedLocation } from '../accraPlaces';
import type { Domain, Reading } from '../api';
import { DOMAINS, levelOf, type Level } from '../domains';
import { isStale } from '../readings';
import type { AllDomainsLive, MapLayer, MapReportPin } from '../shell/nav';
import {
  ACCRA_COAST_LATLON,
  ACCRA_ROADS_LATLON,
  GHANA_CITIES_LATLON,
  GHANA_OUTLINE_LATLON,
  KORLE_LAGOON_LATLON,
  NIMA_DRAIN_LATLON,
  ODAW_RIVER_LATLON,
  VOLTA_LAKE_LATLON,
  accraCoastZAtX,
  placeWorldPos,
  projectAccra,
  projectGhana,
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

type PlaceStatus = Level | 'stale' | 'muted';
type ViewMode = 'accra' | 'ghana';

interface PlaceVisualState {
  status: PlaceStatus;
  metricText: string;
}

interface ThemePalette {
  bg: number;
  ground: number;
  ocean: number;
  coastSand: number;
  riverNormal: number;
  road: number;
  clay: [number, number, number];
  ghanaTop: number;
  ghanaSide: number;
  ghanaBorder: number;
  voltaLake: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  fillColor: number;
  fillIntensity: number;
}

const PALETTES: Record<'light' | 'dark', ThemePalette> = {
  light: {
    bg: 0xe8ecef,
    ground: 0xe2e7ec,
    ocean: 0xc6dfee,
    coastSand: 0xdce4e9,
    riverNormal: 0x89c2e6,
    road: 0xcfd7df,
    clay: [0xf7f9fb, 0xedf1f5, 0xe4eaef],
    ghanaTop: 0xf1f4f7,
    ghanaSide: 0xd2dbe3,
    ghanaBorder: 0x94a3b8,
    voltaLake: 0x94c7e8,
    hemiSky: 0xffffff,
    hemiGround: 0xd6dde4,
    hemiIntensity: 0.9,
    sunColor: 0xfffaf2,
    sunIntensity: 0.74,
    fillColor: 0xeef5ff,
    fillIntensity: 0.28,
  },
  dark: {
    bg: 0x0f172a,
    ground: 0x172234,
    ocean: 0x0b2239,
    coastSand: 0x1e2e44,
    riverNormal: 0x225a88,
    road: 0x26354d,
    clay: [0x2c3c54, 0x243349, 0x1d2a3d],
    ghanaTop: 0x223148,
    ghanaSide: 0x131d2e,
    ghanaBorder: 0x475569,
    voltaLake: 0x1e5786,
    hemiSky: 0x9bb8e0,
    hemiGround: 0x121b2c,
    hemiIntensity: 0.88,
    sunColor: 0xe0eeff,
    sunIntensity: 0.72,
    fillColor: 0x38bdf8,
    fillIntensity: 0.24,
  },
};

const STATUS_HEX: Record<PlaceStatus, string> = {
  normal: '#66bb6a',
  watch: '#f59e0b',
  danger: '#ef5350',
  stale: '#94a3b8',
  muted: '#94a3b8',
};

const STATUS_RANK: Record<PlaceStatus, number> = {
  muted: 0,
  stale: 1,
  normal: 2,
  watch: 3,
  danger: 4,
};

const SAGE_SELECTED = '#4ade80';
const ROUTE_EMERALD = 0x10b981;
const REPORT_VIOLET = 0x8b5cf6;

const ACCRA_DEFAULT_TARGET = new THREE.Vector3(1.5, 0, -4);
const ACCRA_DEFAULT_CAM = { theta: Math.PI * 0.2, phi: Math.PI * 0.3, radius: 64 };
const GHANA_DEFAULT_CAM = { theta: Math.PI * 0.06, phi: Math.PI * 0.26, radius: 132 };

const SENSOR_DOMAINS: Domain[] = ['flood', 'air_quality', 'waste'];

/** Convert geographic polygon into a Three.js Shape that aligns to XZ when rotated -PI/2 around X. */
function shapeFromLatLon(
  coords: ReadonlyArray<LatLon>,
  projector: (lat: number, lon: number) => [number, number],
): THREE.Shape {
  const shape = new THREE.Shape();
  coords.forEach(([lat, lon], idx) => {
    const [x, z] = projector(lat, lon);
    // Rotation -PI/2 around X maps local (x, y, z) -> world (x, z, -y), so y = -wz.
    if (idx === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

/** Build a flat ribbon strip geometry along a polyline on the XZ plane at height y. */
function buildRibbonGeometry(points: ReadonlyArray<[number, number]>, width: number, y: number): THREE.BufferGeometry {
  const halfW = width * 0.5;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < points.length; i++) {
    const [cx, cz] = points[i];
    const [px, pz] = points[Math.max(0, i - 1)];
    const [nx, nz] = points[Math.min(points.length - 1, i + 1)];

    let dx = nx - px;
    let dz = nz - pz;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;

    // Perpendicular vector in XZ plane
    const perpX = -dz;
    const perpZ = dx;

    positions.push(cx - perpX * halfW, y, cz - perpZ * halfW);
    positions.push(cx + perpX * halfW, y, cz + perpZ * halfW);
    normals.push(0, 1, 0, 0, 1, 0);

    if (i < points.length - 1) {
      const base = i * 2;
      indices.push(base, base + 2, base + 1);
      indices.push(base + 1, base + 2, base + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

/** Minimum distance from point (px, pz) to any segment of a world-space polyline. */
function distToPolyline(px: number, pz: number, line: ReadonlyArray<[number, number]>): number {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [x0, z0] = line[i];
    const [x1, z1] = line[i + 1];
    const vx = x1 - x0;
    const vz = z1 - z0;
    const lenSq = vx * vx + vz * vz;
    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, ((px - x0) * vx + (pz - z0) * vz) / lenSq));
    }
    const d = Math.hypot(px - (x0 + vx * t), pz - (z0 + vz * t));
    if (d < best) best = d;
  }
  return best;
}

/** Create a soft radial alpha-gradient texture for neighbourhood status heatmaps. */
function createHeatmapDiscTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const grad = ctx.createRadialGradient(cx, cx, 8, cx, cx, cx);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.72)');
    grad.addColorStop(0.38, 'rgba(255,255,255,0.44)');
    grad.addColorStop(0.72, 'rgba(255,255,255,0.16)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Draw a crisp pill badge texture for 3D map labels. */
function createPillLabelTexture(
  title: string,
  subtitle: string,
  dotColor: string,
  theme: 'light' | 'dark',
  selected: boolean,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const fontMain = '600 28px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
    const fontSub = '500 24px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.font = fontMain;
    const titleW = ctx.measureText(title).width;
    ctx.font = fontSub;
    const subW = subtitle ? ctx.measureText(subtitle).width + 18 : 0;

    const pillH = 68;
    const pillW = Math.min(488, Math.max(150, 58 + titleW + subW + 30));
    const x = (canvas.width - pillW) / 2;
    const y = (canvas.height - pillH) / 2;
    const r = pillH / 2;

    // Soft drop shadow
    ctx.save();
    ctx.shadowColor = theme === 'dark' ? 'rgba(0, 0, 0, 0.45)' : 'rgba(15, 23, 42, 0.16)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;

    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + pillW - r, y);
    ctx.quadraticCurveTo(x + pillW, y, x + pillW, y + r);
    ctx.quadraticCurveTo(x + pillW, y + pillH, x + pillW - r, y + pillH);
    ctx.lineTo(x + r, y + pillH);
    ctx.quadraticCurveTo(x, y + pillH, x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();

    ctx.fillStyle = theme === 'dark' ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.96)';
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = selected ? 4 : 2;
    ctx.strokeStyle = selected
      ? SAGE_SELECTED
      : theme === 'dark'
        ? 'rgba(148, 163, 184, 0.35)'
        : 'rgba(226, 232, 240, 0.95)';
    ctx.stroke();

    // Status dot
    ctx.beginPath();
    ctx.arc(x + 30, y + pillH / 2, 10, 0, Math.PI * 2);
    ctx.fillStyle = dotColor;
    ctx.fill();

    // Title
    ctx.font = fontMain;
    ctx.fillStyle = theme === 'dark' ? '#f8fafc' : '#111827';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, x + 52, y + pillH / 2 + 1);

    // Optional live reading value
    if (subtitle) {
      ctx.font = fontSub;
      ctx.fillStyle = theme === 'dark' ? '#cbd5e1' : '#4b5563';
      ctx.fillText(`· ${subtitle}`, x + 52 + titleW + 10, y + pillH / 2 + 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Dispose unique geometries, materials, and textures in an Object3D subtree. */
function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      geometries.add(mesh.geometry);
    }
    const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
    if (mat) {
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        materials.add(m);
        const textured = m as THREE.MeshBasicMaterial;
        if (textured.map) textures.add(textured.map);
      }
    }
  });

  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
  geometries.forEach((g) => g.dispose());
}

function formatMetricShort(domain: Domain, reading: Reading): string {
  const val = Math.round(reading.value * 10) / 10;
  if (domain === 'flood') return `${Math.round(val)} cm`;
  if (domain === 'waste') return `${Math.round(val)}%`;
  return `${val} µg/m³`;
}

/** Compute live status & primary metric text for each of the 6 Accra neighbourhoods. */
function computePlaceVisuals(
  live: AllDomainsLive,
  activeLayers: Set<MapLayer>,
  now: number,
): Record<AccraPlaceId, PlaceVisualState> {
  const enabledDomains = SENSOR_DOMAINS.filter((d) => activeLayers.has(d));
  const result = {} as Record<AccraPlaceId, PlaceVisualState>;

  for (const placeId of PLACE_IDS) {
    if (enabledDomains.length === 0) {
      result[placeId] = { status: 'muted', metricText: '' };
      continue;
    }

    let worstStatus: PlaceStatus = 'stale';
    let bestReading: { domain: Domain; reading: Reading; rank: number } | null = null;
    let sawAnyReading = false;

    for (const domain of enabledDomains) {
      const domainMap = live.lastSeenByDomain[domain] ?? {};
      for (const [deviceId, reading] of Object.entries(domainMap)) {
        if (placeIdOf(deviceId) !== placeId) continue;
        sawAnyReading = true;
        if (isStale(reading, now)) continue;

        const lvl = levelOf(DOMAINS[domain], reading.value);
        const rank = STATUS_RANK[lvl];
        if (rank > STATUS_RANK[worstStatus]) {
          worstStatus = lvl;
        }
        if (!bestReading || rank > bestReading.rank) {
          bestReading = { domain, reading, rank };
        }
      }
    }

    if (!sawAnyReading || !bestReading) {
      result[placeId] = { status: 'stale', metricText: '' };
    } else {
      result[placeId] = {
        status: worstStatus,
        metricText: formatMetricShort(bestReading.domain, bestReading.reading),
      };
    }
  }

  return result;
}

/** Compute highest active flood severity across all non-stale flood drains. */
function computeFloodChannelStatus(live: AllDomainsLive, activeLayers: Set<MapLayer>, now: number): Level {
  if (!activeLayers.has('flood')) return 'normal';
  const floodMap = live.lastSeenByDomain.flood ?? {};
  let worst: Level = 'normal';
  for (const reading of Object.values(floodMap)) {
    if (isStale(reading, now)) continue;
    const lvl = levelOf(DOMAINS.flood, reading.value);
    if (lvl === 'danger') return 'danger';
    if (lvl === 'watch') worst = 'watch';
  }
  return worst;
}

interface PlaceBeaconRig {
  placeId: AccraPlaceId;
  group: THREE.Group;
  heatmapMat: THREE.MeshBasicMaterial;
  heatmapMesh: THREE.Mesh;
  stemMat: THREE.MeshLambertMaterial;
  orbMesh: THREE.Mesh;
  orbMat: THREE.MeshStandardMaterial;
  baseRingMat: THREE.MeshBasicMaterial;
  selectedHaloMesh: THREE.Mesh;
  selectedHaloMat: THREE.MeshBasicMaterial;
  labelSprite: THREE.Sprite;
  labelMat: THREE.SpriteMaterial;
  hitMesh: THREE.Mesh;
  lastLabelSig: string;
  baseOrbY: number;
}

interface SceneHandle {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  hemiLight: THREE.HemisphereLight;
  sunLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  groundMat: THREE.MeshLambertMaterial;
  oceanMat: THREE.MeshLambertMaterial;
  coastSandMat: THREE.MeshLambertMaterial;
  riverMat: THREE.MeshStandardMaterial;
  roadMat: THREE.MeshLambertMaterial;
  clayMats: [THREE.MeshLambertMaterial, THREE.MeshLambertMaterial, THREE.MeshLambertMaterial];
  ghanaTopMat: THREE.MeshLambertMaterial;
  ghanaSideMat: THREE.MeshLambertMaterial;
  ghanaBorderMat: THREE.LineBasicMaterial;
  voltaMat: THREE.MeshLambertMaterial;
  accraGroup: THREE.Group;
  ghanaGroup: THREE.Group;
  routeGroup: THREE.Group;
  reportGroup: THREE.Group;
  routeCurve: THREE.CatmullRomCurve3 | null;
  routeBeads: THREE.Mesh[];
  reportMeshes: THREE.Object3D[];
  beacons: Record<AccraPlaceId, PlaceBeaconRig>;
  ghanaPilotRings: THREE.Mesh[];
  ghanaPilotLabel: THREE.Sprite;
  ghanaPilotLabelMat: THREE.SpriteMaterial;
  ghanaCityLabels: Array<{ name: string; mat: THREE.SpriteMaterial }>;
  ghanaHitMesh: THREE.Mesh;
  clickables: THREE.Object3D[];
  camState: {
    theta: number;
    phi: number;
    radius: number;
    target: THREE.Vector3;
    goalTheta: number;
    goalPhi: number;
    goalRadius: number;
    goalTarget: THREE.Vector3;
  };
  floodStatus: Level;
  selectedLocation: SelectedLocation;
  viewMode: ViewMode;
  is2D: boolean;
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
  controlsBottomPx = 274,
}: AccraMap3DProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<SceneHandle | null>(null);
  const onSelectRef = useRef(onSelectLocation);
  onSelectRef.current = onSelectLocation;

  const [webglError, setWebglError] = useState<string | null>(null);
  const [is2D, setIs2D] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('accra');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hoveringClickable, setHoveringClickable] = useState(false);

  // Sync viewMode React state cleanly from animation loop / controls
  const setViewModeBoth = useCallback((next: ViewMode) => {
    const h = handleRef.current;
    if (h) {
      h.viewMode = next;
      h.accraGroup.visible = next === 'accra';
      h.ghanaGroup.visible = next === 'ghana';
    }
    setViewMode(next);
  }, []);

  // Build Three.js scene once on mount
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglError('WebGL is unavailable in this browser context.');
      return;
    }

    const pal = PALETTES[theme];
    const width = host.clientWidth || window.innerWidth;
    const height = host.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(pal.bg);
    scene.fog = new THREE.Fog(pal.bg, 95, 250);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.5, 420);

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    // Soft architectural lighting
    const hemiLight = new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, pal.hemiIntensity);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(pal.sunColor, pal.sunIntensity);
    sunLight.position.set(36, 58, 28);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 190;
    const shadowBound = 62;
    sunLight.shadow.camera.left = -shadowBound;
    sunLight.shadow.camera.right = shadowBound;
    sunLight.shadow.camera.top = shadowBound;
    sunLight.shadow.camera.bottom = -shadowBound;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(pal.fillColor, pal.fillIntensity);
    fillLight.position.set(-34, 24, -26);
    scene.add(fillLight);

    // Shared materials (updated in-place when theme toggles)
    const groundMat = new THREE.MeshLambertMaterial({ color: pal.ground });
    const oceanMat = new THREE.MeshLambertMaterial({ color: pal.ocean });
    const coastSandMat = new THREE.MeshLambertMaterial({ color: pal.coastSand });
    const riverMat = new THREE.MeshStandardMaterial({
      color: pal.riverNormal,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      roughness: 0.45,
      metalness: 0.05,
    });
    const roadMat = new THREE.MeshLambertMaterial({ color: pal.road });
    const clayMats: [THREE.MeshLambertMaterial, THREE.MeshLambertMaterial, THREE.MeshLambertMaterial] = [
      new THREE.MeshLambertMaterial({ color: pal.clay[0] }),
      new THREE.MeshLambertMaterial({ color: pal.clay[1] }),
      new THREE.MeshLambertMaterial({ color: pal.clay[2] }),
    ];
    const ghanaTopMat = new THREE.MeshLambertMaterial({ color: pal.ghanaTop });
    const ghanaSideMat = new THREE.MeshLambertMaterial({ color: pal.ghanaSide });
    const ghanaBorderMat = new THREE.LineBasicMaterial({ color: pal.ghanaBorder, transparent: true, opacity: 0.7 });
    const voltaMat = new THREE.MeshLambertMaterial({ color: pal.voltaLake });

    // =========================================================================
    // GROUP 1: GREATER ACCRA 3D PILOT CITY
    // =========================================================================
    const accraGroup = new THREE.Group();
    scene.add(accraGroup);

    // Base ground plane
    const groundGeo = new THREE.PlaneGeometry(320, 320);
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.receiveShadow = true;
    accraGroup.add(groundMesh);

    // Gulf of Guinea coastal ocean polygon (south of real Accra coastline)
    const coastPointsWorld = ACCRA_COAST_LATLON.map(([lat, lon]) => projectAccra(lat, lon));
    const oceanShape = new THREE.Shape();
    coastPointsWorld.forEach(([x, z], idx) => {
      if (idx === 0) oceanShape.moveTo(x, -z);
      else oceanShape.lineTo(x, -z);
    });
    const lastCoast = coastPointsWorld[coastPointsWorld.length - 1];
    const firstCoast = coastPointsWorld[0];
    oceanShape.lineTo(lastCoast[0] + 80, -lastCoast[1]);
    oceanShape.lineTo(lastCoast[0] + 80, -150);
    oceanShape.lineTo(firstCoast[0] - 80, -150);
    oceanShape.lineTo(firstCoast[0] - 80, -firstCoast[1]);
    oceanShape.closePath();

    const oceanMesh = new THREE.Mesh(new THREE.ShapeGeometry(oceanShape), oceanMat);
    oceanMesh.rotation.x = -Math.PI / 2;
    oceanMesh.position.y = 0.03;
    oceanMesh.receiveShadow = true;
    accraGroup.add(oceanMesh);

    // Subtle coastal sand/shoreline ribbon
    const coastSandMesh = new THREE.Mesh(buildRibbonGeometry(coastPointsWorld, 1.35, 0.04), coastSandMat);
    coastSandMesh.receiveShadow = true;
    accraGroup.add(coastSandMesh);

    // Odaw River + Nima Drain + Korle Lagoon
    const odawWorld = ODAW_RIVER_LATLON.map(([lat, lon]) => projectAccra(lat, lon));
    const nimaDrainWorld = NIMA_DRAIN_LATLON.map(([lat, lon]) => projectAccra(lat, lon));
    const odawMesh = new THREE.Mesh(buildRibbonGeometry(odawWorld, 1.05, 0.055), riverMat);
    odawMesh.receiveShadow = true;
    accraGroup.add(odawMesh);

    const nimaDrainMesh = new THREE.Mesh(buildRibbonGeometry(nimaDrainWorld, 0.65, 0.055), riverMat);
    nimaDrainMesh.receiveShadow = true;
    accraGroup.add(nimaDrainMesh);

    const korleShape = shapeFromLatLon(KORLE_LAGOON_LATLON, projectAccra);
    const korleMesh = new THREE.Mesh(new THREE.ShapeGeometry(korleShape), riverMat);
    korleMesh.rotation.x = -Math.PI / 2;
    korleMesh.position.y = 0.055;
    korleMesh.receiveShadow = true;
    accraGroup.add(korleMesh);

    // Major Accra Arterial Roads
    const allRoadWorldLines: [number, number][][] = [];
    for (const road of ACCRA_ROADS_LATLON) {
      const pts = road.coords.map(([lat, lon]) => projectAccra(lat, lon));
      allRoadWorldLines.push(pts);
      const roadMesh = new THREE.Mesh(buildRibbonGeometry(pts, road.width, 0.065), roadMat);
      roadMesh.receiveShadow = true;
      accraGroup.add(roadMesh);
    }

    // Deterministic Architectural Clay Buildings clustered realistically around the 6 neighbourhoods
    let seed = 1957;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    interface BuildingSpec {
      x: number;
      z: number;
      w: number;
      h: number;
      d: number;
      rotY: number;
      tone: 0 | 1 | 2;
    }

    const buildings: BuildingSpec[] = [];
    const placeCoords = Object.fromEntries(
      PLACE_IDS.map((id) => [id, placeWorldPos(id)]),
    ) as Record<AccraPlaceId, [number, number]>;

    const canPlaceBuilding = (px: number, pz: number, margin: number): boolean => {
      // Keep north of the Gulf of Guinea coastline
      const coastZ = accraCoastZAtX(px);
      if (pz > coastZ - 1.35) return false;
      // Keep clear of Odaw River and Nima Drain
      if (distToPolyline(px, pz, odawWorld) < 1.35) return false;
      if (distToPolyline(px, pz, nimaDrainWorld) < 0.95) return false;
      // Keep clear of major road centerlines
      for (const roadPts of allRoadWorldLines) {
        if (distToPolyline(px, pz, roadPts) < 0.85) return false;
      }
      // Keep a tiny clearance directly under each beacon stem so the pin stands proud
      for (const id of PLACE_IDS) {
        const [bx, bz] = placeCoords[id];
        if (Math.hypot(px - bx, pz - bz) < margin) return false;
      }
      return true;
    };

    // Neighbourhood cluster recipes matching real Accra urban form
    const clusterSpecs: Array<{
      id: AccraPlaceId;
      count: number;
      radiusX: number;
      radiusZ: number;
      minW: number;
      maxW: number;
      minH: number;
      maxH: number;
      gridSnap: number;
    }> = [
      // Makola: dense central market & mid-rise CBD
      { id: 'makola', count: 68, radiusX: 6.2, radiusZ: 5.2, minW: 0.95, maxW: 1.9, minH: 1.4, maxH: 4.4, gridSnap: 0.4 },
      // Jamestown: dense low-rise coastal quarter
      { id: 'jamestown', count: 48, radiusX: 5.2, radiusZ: 3.6, minW: 0.85, maxW: 1.5, minH: 0.9, maxH: 2.6, gridSnap: 0.3 },
      // Asylum Down / Circle: commercial mid-rise near Odaw & Ring Road
      { id: 'asylum-down', count: 62, radiusX: 6.4, radiusZ: 5.5, minW: 1.0, maxW: 2.1, minH: 1.5, maxH: 4.8, gridSnap: 0.5 },
      // Nima: dense low-rise residential corridor
      { id: 'nima', count: 66, radiusX: 5.8, radiusZ: 5.0, minW: 0.78, maxW: 1.35, minH: 0.9, maxH: 2.3, gridSnap: 0.25 },
      // East Legon: airy contemporary residential villas & compounds
      { id: 'east-legon', count: 52, radiusX: 8.5, radiusZ: 7.5, minW: 1.15, maxW: 2.0, minH: 1.0, maxH: 2.5, gridSnap: 0.6 },
      // Madina: active northern transit & market node
      { id: 'madina', count: 54, radiusX: 6.8, radiusZ: 6.0, minW: 0.9, maxW: 1.75, minH: 1.1, maxH: 3.2, gridSnap: 0.4 },
    ];

    for (const c of clusterSpecs) {
      const [cx, cz] = placeCoords[c.id];
      let placed = 0;
      let attempts = 0;
      while (placed < c.count && attempts < c.count * 5) {
        attempts++;
        const angle = rand() * Math.PI * 2;
        const r = Math.sqrt(rand());
        const px = cx + Math.cos(angle) * r * c.radiusX;
        const pz = cz + Math.sin(angle) * r * c.radiusZ;
        if (!canPlaceBuilding(px, pz, 1.05)) continue;

        const w = c.minW + rand() * (c.maxW - c.minW);
        const d = c.minW + rand() * (c.maxW - c.minW);
        const centerBoost = 1 - r * 0.45;
        const h = (c.minH + rand() * (c.maxH - c.minH)) * (0.7 + centerBoost * 0.55);
        const rotY = rand() < 0.7 ? (Math.floor(rand() * 4) * Math.PI) / 2 : (rand() - 0.5) * 0.5;
        const tone = Math.floor(rand() * 3) as 0 | 1 | 2;
        buildings.push({ x: px, z: pz, w, h, d, rotY, tone });
        placed++;
      }
    }

    // Subtle urban infill across Osu, Labadi, Airport City, Cantonments, Adabraka, Dzorwulu
    const infillZones: Array<{ lat: number; lon: number; count: number; spread: number; maxH: number }> = [
      { lat: 5.556, lon: -0.181, count: 38, spread: 5.8, maxH: 3.4 }, // Osu / Oxford St
      { lat: 5.603, lon: -0.177, count: 34, spread: 6.2, maxH: 4.9 }, // Airport City / Roman Ridge
      { lat: 5.573, lon: -0.172, count: 30, spread: 6.0, maxH: 2.6 }, // Cantonments
      { lat: 5.565, lon: -0.145, count: 28, spread: 6.5, maxH: 2.3 }, // Labadi
      { lat: 5.606, lon: -0.212, count: 28, spread: 6.0, maxH: 2.5 }, // Dzorwulu / Abelemkpe
      { lat: 5.652, lon: -0.184, count: 26, spread: 6.5, maxH: 2.8 }, // Legon campus
    ];

    for (const z of infillZones) {
      const [cx, cz] = projectAccra(z.lat, z.lon);
      let placed = 0;
      let attempts = 0;
      while (placed < z.count && attempts < z.count * 4) {
        attempts++;
        const angle = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * z.spread;
        const px = cx + Math.cos(angle) * r;
        const pz = cz + Math.sin(angle) * r;
        if (!canPlaceBuilding(px, pz, 1.2)) continue;
        const w = 0.9 + rand() * 1.4;
        const d = 0.9 + rand() * 1.4;
        const h = 0.9 + rand() * (z.maxH - 0.9);
        const tone = Math.floor(rand() * 3) as 0 | 1 | 2;
        buildings.push({ x: px, z: pz, w, h, d, rotY: (rand() - 0.5) * 0.25, tone });
        placed++;
      }
    }

    // Render all clay buildings via 3 InstancedMeshes (one per clay tone)
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const dummy = new THREE.Object3D();
    for (let tone = 0; tone < 3; tone++) {
      const subset = buildings.filter((b) => b.tone === tone);
      const inst = new THREE.InstancedMesh(boxGeo, clayMats[tone], subset.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      subset.forEach((b, idx) => {
        dummy.position.set(b.x, b.h / 2, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      accraGroup.add(inst);
    }

    // Iconic Jamestown Lighthouse subtle architectural landmark
    const [lhX, lhZ] = projectAccra(5.5332, -0.2152);
    const lighthouseGeo = new THREE.CylinderGeometry(0.28, 0.42, 4.4, 12);
    const lighthouseMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const lighthouse = new THREE.Mesh(lighthouseGeo, lighthouseMat);
    lighthouse.position.set(lhX, 2.2, lhZ);
    lighthouse.castShadow = true;
    accraGroup.add(lighthouse);

    const lanternGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.65, 12);
    const lanternMat = new THREE.MeshLambertMaterial({ color: 0xd9534f });
    const lantern = new THREE.Mesh(lanternGeo, lanternMat);
    lantern.position.set(lhX, 4.65, lhZ);
    accraGroup.add(lantern);

    // =========================================================================
    // 6 LIVE ACCRA NEIGHBOURHOOD HEATMAP DISCS + 3D SENSOR BEACONS
    // =========================================================================
    const heatmapTex = createHeatmapDiscTexture();
    const clickables: THREE.Object3D[] = [];
    const beacons = {} as Record<AccraPlaceId, PlaceBeaconRig>;

    const discGeo = new THREE.PlaneGeometry(11.2, 11.2);
    const stemGeo = new THREE.CylinderGeometry(0.11, 0.14, 3.6, 10);
    const orbGeo = new THREE.OctahedronGeometry(0.72, 1);
    const baseRingGeo = new THREE.RingGeometry(0.85, 1.25, 32);
    const selectedHaloGeo = new THREE.RingGeometry(1.75, 2.35, 40);
    const hitSphereGeo = new THREE.SphereGeometry(2.6, 12, 12);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    for (const placeId of PLACE_IDS) {
      const place = ACCRA_PLACES[placeId];
      const [px, pz] = placeWorldPos(placeId);

      const group = new THREE.Group();
      group.position.set(px, 0, pz);
      accraGroup.add(group);

      // Soft radial heatmap disc on ground
      const heatmapMat = new THREE.MeshBasicMaterial({
        map: heatmapTex,
        color: new THREE.Color(STATUS_HEX.stale),
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      });
      const heatmapMesh = new THREE.Mesh(discGeo, heatmapMat);
      heatmapMesh.rotation.x = -Math.PI / 2;
      heatmapMesh.position.y = 0.085;
      heatmapMesh.userData = { placeId };
      group.add(heatmapMesh);

      // Base status ring
      const baseRingMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(STATUS_HEX.stale),
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
      baseRing.rotation.x = -Math.PI / 2;
      baseRing.position.y = 0.11;
      group.add(baseRing);

      // Selected sage-green pulsing halo ring
      const selectedHaloMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(SAGE_SELECTED),
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const selectedHaloMesh = new THREE.Mesh(selectedHaloGeo, selectedHaloMat);
      selectedHaloMesh.rotation.x = -Math.PI / 2;
      selectedHaloMesh.position.y = 0.13;
      selectedHaloMesh.visible = false;
      group.add(selectedHaloMesh);

      // Vertical beacon stem
      const stemMat = new THREE.MeshLambertMaterial({ color: STATUS_HEX.stale });
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.y = 1.9;
      stem.castShadow = true;
      group.add(stem);

      // Glowing 3D beacon head
      const orbMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(STATUS_HEX.stale),
        emissive: new THREE.Color(STATUS_HEX.stale),
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.15,
      });
      const orbMesh = new THREE.Mesh(orbGeo, orbMat);
      const baseOrbY = 4.05;
      orbMesh.position.y = baseOrbY;
      orbMesh.castShadow = true;
      orbMesh.userData = { placeId };
      group.add(orbMesh);

      // Forgiving invisible hit volume for effortless clicking
      const hitMesh = new THREE.Mesh(hitSphereGeo, hitMat);
      hitMesh.position.y = 2.6;
      hitMesh.userData = { placeId };
      group.add(hitMesh);

      // Crisp floating pill label
      const initTex = createPillLabelTexture(place.name, '', STATUS_HEX.stale, theme, false);
      const labelMat = new THREE.SpriteMaterial({
        map: initTex,
        transparent: true,
        depthTest: false,
      });
      const labelSprite = new THREE.Sprite(labelMat);
      labelSprite.position.set(0, 6.25, 0);
      labelSprite.scale.set(9.4, 2.05, 1);
      labelSprite.renderOrder = 10;
      labelSprite.userData = { placeId };
      group.add(labelSprite);

      clickables.push(hitMesh, orbMesh, heatmapMesh, labelSprite);

      beacons[placeId] = {
        placeId,
        group,
        heatmapMat,
        heatmapMesh,
        stemMat,
        orbMesh,
        orbMat,
        baseRingMat,
        selectedHaloMesh,
        selectedHaloMat,
        labelSprite,
        labelMat,
        hitMesh,
        lastLabelSig: `${place.name}||${STATUS_HEX.stale}|${theme}|false`,
        baseOrbY,
      };
    }

    // Dynamic groups for Waste Route & Citizen Report Pins
    const routeGroup = new THREE.Group();
    accraGroup.add(routeGroup);

    const reportGroup = new THREE.Group();
    accraGroup.add(reportGroup);

    // =========================================================================
    // GROUP 2: REAL GHANA NATIONAL SILHOUETTE BASE PLATE
    // =========================================================================
    const ghanaGroup = new THREE.Group();
    ghanaGroup.visible = false;
    scene.add(ghanaGroup);

    // Soft ocean shelf around Ghana
    const ghanaFloorGeo = new THREE.PlaneGeometry(320, 320);
    const ghanaFloor = new THREE.Mesh(ghanaFloorGeo, oceanMat);
    ghanaFloor.rotation.x = -Math.PI / 2;
    ghanaFloor.position.y = -0.05;
    ghanaFloor.receiveShadow = true;
    ghanaGroup.add(ghanaFloor);

    // Extruded real Ghana outline slab
    const ghanaShape = shapeFromLatLon(GHANA_OUTLINE_LATLON, projectGhana);
    const ghanaExtrudeGeo = new THREE.ExtrudeGeometry(ghanaShape, {
      depth: 2.8,
      bevelEnabled: true,
      bevelThickness: 0.28,
      bevelSize: 0.24,
      bevelSegments: 2,
    });
    const ghanaPlate = new THREE.Mesh(ghanaExtrudeGeo, [ghanaTopMat, ghanaSideMat]);
    ghanaPlate.rotation.x = -Math.PI / 2;
    ghanaPlate.castShadow = true;
    ghanaPlate.receiveShadow = true;
    ghanaGroup.add(ghanaPlate);

    // Crisp rim outline around Ghana border
    const ghanaBorderPts = GHANA_OUTLINE_LATLON.map(([lat, lon]) => {
      const [x, z] = projectGhana(lat, lon);
      return new THREE.Vector3(x, 3.12, z);
    });
    const ghanaBorderGeo = new THREE.BufferGeometry().setFromPoints(ghanaBorderPts);
    const ghanaBorderLine = new THREE.LineLoop(ghanaBorderGeo, ghanaBorderMat);
    ghanaGroup.add(ghanaBorderLine);

    // Lake Volta inlaid cleanly onto the Ghana plate
    const voltaShape = shapeFromLatLon(VOLTA_LAKE_LATLON, projectGhana);
    const voltaMesh = new THREE.Mesh(new THREE.ShapeGeometry(voltaShape), voltaMat);
    voltaMesh.rotation.x = -Math.PI / 2;
    voltaMesh.position.y = 3.13;
    voltaMesh.receiveShadow = true;
    ghanaGroup.add(voltaMesh);

    // Ghana reference cities + glowing Greater Accra pilot highlight
    const ghanaPilotRings: THREE.Mesh[] = [];
    const ghanaCityLabels: Array<{ name: string; mat: THREE.SpriteMaterial }> = [];
    const [accraGhX, accraGhZ] = projectGhana(5.585, -0.19);

    for (const city of GHANA_CITIES_LATLON) {
      const [cx, cz] = projectGhana(city.lat, city.lon);
      if (city.isPilot) continue;
      const dot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 0.35, 16),
        new THREE.MeshLambertMaterial({ color: 0x64748b }),
      );
      dot.position.set(cx, 3.25, cz);
      ghanaGroup.add(dot);

      const cityTex = createPillLabelTexture(city.name, '', '#94a3b8', theme, false);
      const cityMat = new THREE.SpriteMaterial({ map: cityTex, transparent: true, depthTest: false });
      const cityLabel = new THREE.Sprite(cityMat);
      cityLabel.position.set(cx, 6.2, cz);
      cityLabel.scale.set(14, 3.1, 1);
      ghanaGroup.add(cityLabel);
      ghanaCityLabels.push({ name: city.name, mat: cityMat });
    }

    // Glowing Greater Accra pilot marker on Ghana coast
    const pilotGroup = new THREE.Group();
    pilotGroup.position.set(accraGhX, 3.14, accraGhZ);
    ghanaGroup.add(pilotGroup);

    const pilotCore = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.55, 24),
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 0.65,
      }),
    );
    pilotCore.position.y = 0.28;
    pilotGroup.add(pilotCore);

    const pilotBeaconOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.35, 1),
      new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        emissive: 0x10b981,
        emissiveIntensity: 0.75,
        roughness: 0.2,
      }),
    );
    pilotBeaconOrb.position.y = 4.2;
    pilotGroup.add(pilotBeaconOrb);

    const pilotStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 3.8, 10),
      new THREE.MeshLambertMaterial({ color: 0x10b981 }),
    );
    pilotStem.position.y = 2.1;
    pilotGroup.add(pilotStem);

    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.9, 2.6, 36),
        new THREE.MeshBasicMaterial({
          color: 0x4ade80,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.14 + i * 0.03;
      pilotGroup.add(ring);
      ghanaPilotRings.push(ring);
    }

    const ghanaPilotTex = createPillLabelTexture('Greater Accra · Pilot', 'Click to zoom', '#10b981', theme, true);
    const ghanaPilotLabelMat = new THREE.SpriteMaterial({ map: ghanaPilotTex, transparent: true, depthTest: false });
    const ghanaPilotLabel = new THREE.Sprite(ghanaPilotLabelMat);
    ghanaPilotLabel.position.set(0, 8.6, 0);
    ghanaPilotLabel.scale.set(22, 4.8, 1);
    ghanaPilotLabel.userData = { action: 'enter-accra' };
    pilotGroup.add(ghanaPilotLabel);

    const ghanaHitMesh = new THREE.Mesh(new THREE.SphereGeometry(5.5, 12, 12), hitMat);
    ghanaHitMesh.position.y = 3.2;
    ghanaHitMesh.userData = { action: 'enter-accra' };
    pilotGroup.add(ghanaHitMesh);

    // =========================================================================
    // CAMERA STATE & INTERACTION (SMOOTH VANILLA SPHERICAL ORBIT)
    // =========================================================================
    const camState = {
      theta: ACCRA_DEFAULT_CAM.theta,
      phi: ACCRA_DEFAULT_CAM.phi,
      radius: ACCRA_DEFAULT_CAM.radius,
      target: ACCRA_DEFAULT_TARGET.clone(),
      goalTheta: ACCRA_DEFAULT_CAM.theta,
      goalPhi: ACCRA_DEFAULT_CAM.phi,
      goalRadius: ACCRA_DEFAULT_CAM.radius,
      goalTarget: ACCRA_DEFAULT_TARGET.clone(),
    };

    const handle: SceneHandle = {
      scene,
      camera,
      renderer,
      hemiLight,
      sunLight,
      fillLight,
      groundMat,
      oceanMat,
      coastSandMat,
      riverMat,
      roadMat,
      clayMats,
      ghanaTopMat,
      ghanaSideMat,
      ghanaBorderMat,
      voltaMat,
      accraGroup,
      ghanaGroup,
      routeGroup,
      reportGroup,
      routeCurve: null,
      routeBeads: [],
      reportMeshes: [],
      beacons,
      ghanaPilotRings,
      ghanaPilotLabel,
      ghanaPilotLabelMat,
      ghanaCityLabels,
      ghanaHitMesh,
      clickables,
      camState,
      floodStatus: 'normal',
      selectedLocation,
      viewMode: 'accra',
      is2D: false,
    };
    handleRef.current = handle;

    // Pointer / Touch / Wheel / Raycaster controls
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    let isDragging = false;
    let isPanning = false;
    let downX = 0;
    let downY = 0;
    let prevX = 0;
    let prevY = 0;
    let draggedDist = 0;
    let lastPinchDist = 0;

    const getRaycastHit = (clientX: number, clientY: number): THREE.Intersection | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const targets = handle.viewMode === 'ghana' ? [ghanaHitMesh, ghanaPilotLabel] : clickables;
      const hits = raycaster.intersectObjects(targets, false);
      return hits.length > 0 ? hits[0] : null;
    };

    const clampTarget = () => {
      const limit = handle.viewMode === 'ghana' ? 46 : 48;
      camState.goalTarget.x = Math.max(-limit, Math.min(limit, camState.goalTarget.x));
      camState.goalTarget.z = Math.max(-limit, Math.min(limit, camState.goalTarget.z));
    };

    const syncZoomViewThreshold = () => {
      if (handle.viewMode === 'accra' && camState.goalRadius >= 116) {
        handle.viewMode = 'ghana';
        handle.accraGroup.visible = false;
        handle.ghanaGroup.visible = true;
        camState.goalTarget.set(0, 1.4, 0);
        setViewMode('ghana');
      } else if (handle.viewMode === 'ghana' && camState.goalRadius <= 98) {
        handle.viewMode = 'accra';
        handle.accraGroup.visible = true;
        handle.ghanaGroup.visible = false;
        if (handle.selectedLocation !== 'all') {
          const [px, pz] = placeWorldPos(handle.selectedLocation);
          camState.goalTarget.set(px, 0, pz);
        } else {
          camState.goalTarget.copy(ACCRA_DEFAULT_TARGET);
        }
        setViewMode('accra');
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onMouseDown = (e: MouseEvent) => {
      isDragging = true;
      isPanning = e.button === 2 || e.shiftKey;
      downX = e.clientX;
      downY = e.clientY;
      prevX = e.clientX;
      prevY = e.clientY;
      draggedDist = 0;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!isDragging) {
        // Lightweight hover cursor feedback
        const hit = getRaycastHit(e.clientX, e.clientY);
        setHoveringClickable(Boolean(hit));
        return;
      }

      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      draggedDist += Math.hypot(dx, dy);

      if (isPanning) {
        const panSpeed = camState.goalRadius * 0.0015;
        const forward = new THREE.Vector3(-Math.sin(camState.goalTheta), 0, -Math.cos(camState.goalTheta));
        const right = new THREE.Vector3(Math.cos(camState.goalTheta), 0, -Math.sin(camState.goalTheta));
        camState.goalTarget.addScaledVector(right, -dx * panSpeed);
        camState.goalTarget.addScaledVector(forward, dy * panSpeed);
        clampTarget();
      } else {
        camState.goalTheta -= dx * 0.006;
        camState.goalPhi = Math.max(0.1, Math.min(Math.PI * 0.45, camState.goalPhi - dy * 0.005));
        if (handle.is2D && camState.goalPhi > 0.24) {
          handle.is2D = false;
          setIs2D(false);
        }
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (!isDragging) return;
      const wasClick = draggedDist < 5 && Math.hypot(e.clientX - downX, e.clientY - downY) < 6;
      isDragging = false;
      isPanning = false;

      if (wasClick && e.button === 0) {
        const hit = getRaycastHit(e.clientX, e.clientY);
        if (hit) {
          const { placeId, action } = hit.object.userData as { placeId?: AccraPlaceId; action?: string };
          if (action === 'enter-accra') {
            handle.viewMode = 'accra';
            handle.accraGroup.visible = true;
            handle.ghanaGroup.visible = false;
            setViewMode('accra');
            camState.goalRadius = ACCRA_DEFAULT_CAM.radius;
            camState.goalTheta = ACCRA_DEFAULT_CAM.theta;
            camState.goalPhi = handle.is2D ? 0.1 : ACCRA_DEFAULT_CAM.phi;
            camState.goalTarget.copy(ACCRA_DEFAULT_TARGET);
          } else if (placeId) {
            onSelectRef.current(placeId);
          }
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camState.goalRadius = Math.max(16, Math.min(162, camState.goalRadius + e.deltaY * 0.045));
      syncZoomViewThreshold();
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        isDragging = true;
        isPanning = false;
        downX = e.touches[0].clientX;
        downY = e.touches[0].clientY;
        prevX = downX;
        prevY = downY;
        draggedDist = 0;
      } else if (e.touches.length === 2) {
        isDragging = false;
        lastPinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY,
        );
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1 && isDragging) {
        const dx = e.touches[0].clientX - prevX;
        const dy = e.touches[0].clientY - prevY;
        prevX = e.touches[0].clientX;
        prevY = e.touches[0].clientY;
        draggedDist += Math.hypot(dx, dy);
        camState.goalTheta -= dx * 0.007;
        camState.goalPhi = Math.max(0.1, Math.min(Math.PI * 0.45, camState.goalPhi - dy * 0.006));
      } else if (e.touches.length === 2) {
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY,
        );
        const delta = lastPinchDist - dist;
        lastPinchDist = dist;
        camState.goalRadius = Math.max(16, Math.min(162, camState.goalRadius + delta * 0.1));
        syncZoomViewThreshold();
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (isDragging && draggedDist < 8 && e.changedTouches.length === 1) {
        const t = e.changedTouches[0];
        const hit = getRaycastHit(t.clientX, t.clientY);
        if (hit) {
          const { placeId, action } = hit.object.userData as { placeId?: AccraPlaceId; action?: string };
          if (action === 'enter-accra') {
            handle.viewMode = 'accra';
            handle.accraGroup.visible = true;
            handle.ghanaGroup.visible = false;
            setViewMode('accra');
            camState.goalRadius = ACCRA_DEFAULT_CAM.radius;
            camState.goalTarget.copy(ACCRA_DEFAULT_TARGET);
          } else if (placeId) {
            onSelectRef.current(placeId);
          }
        }
      }
      isDragging = false;
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('contextmenu', onContextMenu);
    domEl.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    domEl.addEventListener('wheel', onWheel, { passive: false });
    domEl.addEventListener('touchstart', onTouchStart, { passive: true });
    domEl.addEventListener('touchmove', onTouchMove, { passive: true });
    domEl.addEventListener('touchend', onTouchEnd);

    // Responsive container resize observer
    const handleResize = () => {
      const w = host.clientWidth || window.innerWidth;
      const h = host.clientHeight || window.innerHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(host);

    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);

    // Animation Loop
    let rafId = 0;
    const startTime = performance.now();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const elapsed = (performance.now() - startTime) * 0.001;

      // Smooth spherical camera damping
      const damp = 0.1;
      camState.theta += (camState.goalTheta - camState.theta) * damp;
      camState.phi += (camState.goalPhi - camState.phi) * damp;
      camState.radius += (camState.goalRadius - camState.radius) * damp;
      camState.target.lerp(camState.goalTarget, damp);

      const sinPhi = Math.sin(camState.phi);
      camera.position.x = camState.target.x + camState.radius * sinPhi * Math.sin(camState.theta);
      camera.position.y = camState.target.y + camState.radius * Math.cos(camState.phi);
      camera.position.z = camState.target.z + camState.radius * sinPhi * Math.cos(camState.theta);
      camera.lookAt(camState.target);

      // Animate Accra beacons, selected pulsing sage halo, Odaw flood glow, waste beads, report pins
      if (handle.viewMode === 'accra') {
        for (let idx = 0; idx < PLACE_IDS.length; idx++) {
          const id = PLACE_IDS[idx];
          const rig = beacons[id];
          const isSel = handle.selectedLocation === id;
          const bob = Math.sin(elapsed * 2.4 + idx * 1.1) * 0.16;
          const lift = isSel ? 0.7 : 0;
          rig.orbMesh.position.y = rig.baseOrbY + lift + bob;
          rig.orbMesh.rotation.y = elapsed * (isSel ? 1.4 : 0.6) + idx;
          rig.labelSprite.position.y = 6.25 + lift + bob * 0.5;

          // Subtle heatmap breathing
          rig.heatmapMat.opacity = (isSel ? 0.72 : 0.54) + Math.sin(elapsed * 1.8 + idx) * 0.06;

          // Pulsing sage-green halo on selected neighbourhood
          rig.selectedHaloMesh.visible = isSel;
          if (isSel) {
            const pulse = 1 + ((elapsed * 0.75) % 1) * 0.65;
            rig.selectedHaloMesh.scale.set(pulse, pulse, 1);
            rig.selectedHaloMat.opacity = 0.9 * (1 - ((elapsed * 0.75) % 1) * 0.78);
          }
        }

        // Flood drain pulse when watch/danger
        if (handle.floodStatus === 'danger') {
          riverMat.emissiveIntensity = 0.48 + Math.sin(elapsed * 4.2) * 0.24;
        } else if (handle.floodStatus === 'watch') {
          riverMat.emissiveIntensity = 0.28 + Math.sin(elapsed * 2.4) * 0.12;
        } else {
          riverMat.emissiveIntensity = 0;
        }

        // Animate directional waste collection beads along curve
        if (handle.routeCurve && handle.routeBeads.length > 0) {
          const count = handle.routeBeads.length;
          for (let i = 0; i < count; i++) {
            const t = (elapsed * 0.08 + i / count) % 1;
            const pt = handle.routeCurve.getPointAt(t);
            handle.routeBeads[i].position.copy(pt);
          }
        }

        // Gently bob & spin citizen report violet diamonds
        for (let i = 0; i < handle.reportMeshes.length; i++) {
          const m = handle.reportMeshes[i];
          m.rotation.y = elapsed * 1.5 + i;
          m.position.y = 2.75 + Math.sin(elapsed * 2.8 + i * 0.9) * 0.22;
        }
      } else {
        // Animate Greater Accra pilot pulsing rings on Ghana map
        pilotBeaconOrb.rotation.y = elapsed * 1.2;
        pilotBeaconOrb.position.y = 4.2 + Math.sin(elapsed * 2.6) * 0.3;
        ghanaPilotRings.forEach((ring, idx) => {
          const phase = (elapsed * 0.6 + idx * 0.5) % 1;
          const s = 1 + phase * 1.9;
          ring.scale.set(s, s, 1);
          const mat = ring.material as THREE.MeshBasicMaterial;
          mat.opacity = 0.85 * (1 - phase);
        });
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      domEl.removeEventListener('contextmenu', onContextMenu);
      domEl.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      domEl.removeEventListener('wheel', onWheel);
      domEl.removeEventListener('touchstart', onTouchStart);
      domEl.removeEventListener('touchmove', onTouchMove);
      domEl.removeEventListener('touchend', onTouchEnd);

      disposeObjectTree(scene);
      heatmapTex.dispose();
      renderer.dispose();
      if (domEl.parentNode === host) {
        host.removeChild(domEl);
      }
      handleRef.current = null;
    };
    // Scene initializes once; theme/live/layers/route/selection sync via dedicated effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 1. Update theme colors in-place (instant light/dark switching)
  useEffect(() => {
    const h = handleRef.current;
    if (!h) return;
    const pal = PALETTES[theme];

    h.scene.background = new THREE.Color(pal.bg);
    h.scene.fog = new THREE.Fog(pal.bg, 95, 250);
    h.hemiLight.color.setHex(pal.hemiSky);
    h.hemiLight.groundColor.setHex(pal.hemiGround);
    h.hemiLight.intensity = pal.hemiIntensity;
    h.sunLight.color.setHex(pal.sunColor);
    h.sunLight.intensity = pal.sunIntensity;
    h.fillLight.color.setHex(pal.fillColor);
    h.fillLight.intensity = pal.fillIntensity;

    h.groundMat.color.setHex(pal.ground);
    h.oceanMat.color.setHex(pal.ocean);
    h.coastSandMat.color.setHex(pal.coastSand);
    h.roadMat.color.setHex(pal.road);
    h.clayMats[0].color.setHex(pal.clay[0]);
    h.clayMats[1].color.setHex(pal.clay[1]);
    h.clayMats[2].color.setHex(pal.clay[2]);
    h.ghanaTopMat.color.setHex(pal.ghanaTop);
    h.ghanaSideMat.color.setHex(pal.ghanaSide);
    h.ghanaBorderMat.color.setHex(pal.ghanaBorder);
    h.voltaMat.color.setHex(pal.voltaLake);

    if (h.floodStatus === 'normal') {
      h.riverMat.color.setHex(pal.riverNormal);
    }

    // Refresh Ghana pilot and reference city labels for new theme
    const oldTex = h.ghanaPilotLabelMat.map;
    h.ghanaPilotLabelMat.map = createPillLabelTexture('Greater Accra · Pilot', 'Click to zoom', '#10b981', theme, true);
    h.ghanaPilotLabelMat.needsUpdate = true;
    oldTex?.dispose();

    for (const entry of h.ghanaCityLabels) {
      const prev = entry.mat.map;
      entry.mat.map = createPillLabelTexture(entry.name, '', '#94a3b8', theme, false);
      entry.mat.needsUpdate = true;
      prev?.dispose();
    }
  }, [theme]);

  // 2. Smooth automatic camera fly-to whenever selectedLocation changes
  useEffect(() => {
    const h = handleRef.current;
    if (!h) return;
    h.selectedLocation = selectedLocation;

    if (selectedLocation === 'all') {
      if (h.viewMode === 'accra') {
        h.camState.goalTarget.copy(ACCRA_DEFAULT_TARGET);
        h.camState.goalRadius = ACCRA_DEFAULT_CAM.radius;
        h.camState.goalTheta = ACCRA_DEFAULT_CAM.theta;
        h.camState.goalPhi = h.is2D ? 0.1 : ACCRA_DEFAULT_CAM.phi;
      }
    } else {
      // Selecting a specific neighbourhood always brings the user into Accra pilot view
      if (h.viewMode !== 'accra') {
        setViewModeBoth('accra');
      }
      const [px, pz] = placeWorldPos(selectedLocation);
      h.camState.goalTarget.set(px, 0, pz);
      h.camState.goalRadius = 27;
      h.camState.goalPhi = h.is2D ? 0.1 : Math.PI * 0.28;
    }
  }, [selectedLocation, setViewModeBoth]);

  // 3. Sync live sensor readings, heatmap colours, beacon colours, and Odaw River flood glow
  useEffect(() => {
    const h = handleRef.current;
    if (!h) return;

    const now = Date.now();
    const visuals = computePlaceVisuals(live, activeLayers, now);
    const floodStatus = computeFloodChannelStatus(live, activeLayers, now);
    h.floodStatus = floodStatus;

    // Update Odaw River + Korle Lagoon appearance
    const pal = PALETTES[theme];
    if (floodStatus === 'danger') {
      h.riverMat.color.set('#ef5350');
      h.riverMat.emissive.set('#ef5350');
    } else if (floodStatus === 'watch') {
      h.riverMat.color.set('#f59e0b');
      h.riverMat.emissive.set('#f59e0b');
    } else {
      h.riverMat.color.setHex(pal.riverNormal);
      h.riverMat.emissive.setHex(0x000000);
      h.riverMat.emissiveIntensity = 0;
    }

    // Update each of the 6 Accra neighbourhood beacons & heatmap discs
    for (const id of PLACE_IDS) {
      const rig = h.beacons[id];
      const vis = visuals[id];
      const hex = STATUS_HEX[vis.status];
      const isSel = selectedLocation === id;

      rig.heatmapMat.color.set(hex);
      rig.heatmapMesh.visible = vis.status !== 'muted';
      rig.stemMat.color.set(isSel ? SAGE_SELECTED : hex);
      rig.orbMat.color.set(hex);
      rig.orbMat.emissive.set(hex);
      rig.orbMat.emissiveIntensity = vis.status === 'danger' ? 0.72 : vis.status === 'watch' ? 0.55 : 0.32;
      rig.baseRingMat.color.set(isSel ? SAGE_SELECTED : hex);

      const placeName = ACCRA_PLACES[id].name;
      const sig = `${placeName}|${vis.metricText}|${hex}|${theme}|${isSel}`;
      if (rig.lastLabelSig !== sig) {
        const prevTex = rig.labelMat.map;
        rig.labelMat.map = createPillLabelTexture(placeName, vis.metricText, hex, theme, isSel);
        rig.labelMat.needsUpdate = true;
        prevTex?.dispose();
        rig.lastLabelSig = sig;
      }
    }
  }, [live, activeLayers, selectedLocation, theme]);

  // 4. Sync 3D Waste Collection Route polyline + directional flow beads
  useEffect(() => {
    const h = handleRef.current;
    if (!h) return;

    // Clean previous route meshes cleanly
    disposeObjectTree(h.routeGroup);
    h.routeGroup.clear();
    h.routeCurve = null;
    h.routeBeads = [];

    if (!activeLayers.has('route') || routeStops.length < 2) return;

    // Build arched 3D path connecting stops in order
    const controlPoints: THREE.Vector3[] = [];
    for (let i = 0; i < routeStops.length; i++) {
      const [x, z] = placeWorldPos(routeStops[i]);
      controlPoints.push(new THREE.Vector3(x, 1.05, z));
      if (i < routeStops.length - 1) {
        const [nx, nz] = placeWorldPos(routeStops[i + 1]);
        const midX = (x + nx) * 0.5;
        const midZ = (z + nz) * 0.5;
        // Slight lateral curve offset so out-and-back legs remain visually distinct
        const dx = nx - x;
        const dz = nz - z;
        const dist = Math.hypot(dx, dz) || 1;
        const lateral = Math.min(2.2, dist * 0.12);
        controlPoints.push(new THREE.Vector3(midX - (dz / dist) * lateral, 1.9, midZ + (dx / dist) * lateral));
      }
    }

    const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'catmullrom', 0.35);
    const segments = Math.max(48, routeStops.length * 24);

    // Core glowing emerald route tube
    const tubeGeo = new THREE.TubeGeometry(curve, segments, 0.24, 10, false);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: ROUTE_EMERALD,
      emissive: ROUTE_EMERALD,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
    h.routeGroup.add(tubeMesh);

    // Soft outer halo tube
    const haloGeo = new THREE.TubeGeometry(curve, segments, 0.46, 10, false);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    h.routeGroup.add(new THREE.Mesh(haloGeo, haloMat));

    // Animated directional beads flowing along the collection route
    const beadGeo = new THREE.SphereGeometry(0.38, 12, 12);
    const beadMat = new THREE.MeshBasicMaterial({ color: 0xecfdf5 });
    const beadCount = Math.min(14, Math.max(6, routeStops.length * 2));
    const beads: THREE.Mesh[] = [];
    for (let i = 0; i < beadCount; i++) {
      const bead = new THREE.Mesh(beadGeo, beadMat);
      bead.position.copy(curve.getPointAt(i / beadCount));
      h.routeGroup.add(bead);
      beads.push(bead);
    }

    h.routeCurve = curve;
    h.routeBeads = beads;
  }, [activeLayers, routeStops]);

  // 5. Sync Citizen Report pins (violet diamonds at projectAccra(lat, lon))
  useEffect(() => {
    const h = handleRef.current;
    if (!h) return;

    disposeObjectTree(h.reportGroup);
    h.reportGroup.clear();
    h.reportMeshes = [];

    if (!activeLayers.has('reports') || reportPins.length === 0) return;

    const diamondGeo = new THREE.OctahedronGeometry(0.62, 0);
    const stemGeo = new THREE.CylinderGeometry(0.07, 0.09, 2.2, 8);
    const ringGeo = new THREE.RingGeometry(0.55, 0.9, 24);

    const diamondMat = new THREE.MeshStandardMaterial({
      color: REPORT_VIOLET,
      emissive: REPORT_VIOLET,
      emissiveIntensity: 0.5,
      roughness: 0.25,
    });
    const stemMat = new THREE.MeshLambertMaterial({ color: 0x7c3aed });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xa78bfa,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const animatedDiamonds: THREE.Object3D[] = [];
    for (const pin of reportPins) {
      const [px, pz] = projectAccra(pin.lat, pin.lon);
      const pinGroup = new THREE.Group();
      pinGroup.position.set(px, 0, pz);

      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.y = 1.1;
      pinGroup.add(stem);

      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.1;
      pinGroup.add(ring);

      const diamond = new THREE.Mesh(diamondGeo, diamondMat);
      diamond.position.y = 2.75;
      diamond.scale.set(0.9, 1.35, 0.9);
      diamond.castShadow = true;
      pinGroup.add(diamond);

      h.reportGroup.add(pinGroup);
      animatedDiamonds.push(diamond);
    }

    h.reportMeshes = animatedDiamonds;
  }, [activeLayers, reportPins]);

  // Control button handlers
  const handleZoomIn = () => {
    const h = handleRef.current;
    if (!h) return;
    h.camState.goalRadius = Math.max(16, h.camState.goalRadius - (h.viewMode === 'ghana' ? 22 : 10));
    if (h.viewMode === 'ghana' && h.camState.goalRadius <= 98) {
      setViewModeBoth('accra');
      h.camState.goalTarget.copy(ACCRA_DEFAULT_TARGET);
    }
  };

  const handleZoomOut = () => {
    const h = handleRef.current;
    if (!h) return;
    h.camState.goalRadius = Math.min(162, h.camState.goalRadius + (h.viewMode === 'ghana' ? 18 : 12));
    if (h.viewMode === 'accra' && h.camState.goalRadius >= 116) {
      setViewModeBoth('ghana');
      h.camState.goalTarget.set(0, 1.4, 0);
    }
  };

  const handleRecenter = () => {
    const h = handleRef.current;
    if (!h) return;
    if (h.viewMode === 'ghana') {
      h.camState.goalTarget.set(0, 1.4, 0);
      h.camState.goalRadius = GHANA_DEFAULT_CAM.radius;
      h.camState.goalTheta = GHANA_DEFAULT_CAM.theta;
      h.camState.goalPhi = h.is2D ? 0.1 : GHANA_DEFAULT_CAM.phi;
    } else if (selectedLocation !== 'all') {
      const [px, pz] = placeWorldPos(selectedLocation);
      h.camState.goalTarget.set(px, 0, pz);
      h.camState.goalRadius = 27;
      h.camState.goalTheta = ACCRA_DEFAULT_CAM.theta;
      h.camState.goalPhi = h.is2D ? 0.1 : Math.PI * 0.28;
    } else {
      h.camState.goalTarget.copy(ACCRA_DEFAULT_TARGET);
      h.camState.goalRadius = ACCRA_DEFAULT_CAM.radius;
      h.camState.goalTheta = ACCRA_DEFAULT_CAM.theta;
      h.camState.goalPhi = h.is2D ? 0.1 : ACCRA_DEFAULT_CAM.phi;
    }
  };

  const handleToggle2D = () => {
    const h = handleRef.current;
    if (!h) return;
    const next2D = !h.is2D;
    h.is2D = next2D;
    setIs2D(next2D);
    if (next2D) {
      h.camState.goalPhi = 0.1;
      h.camState.goalTheta = 0;
    } else {
      h.camState.goalPhi = h.viewMode === 'ghana' ? GHANA_DEFAULT_CAM.phi : ACCRA_DEFAULT_CAM.phi;
      h.camState.goalTheta = h.viewMode === 'ghana' ? GHANA_DEFAULT_CAM.theta : ACCRA_DEFAULT_CAM.theta;
    }
  };

  const handleToggleGhana = () => {
    const h = handleRef.current;
    if (!h) return;
    const nextMode: ViewMode = h.viewMode === 'accra' ? 'ghana' : 'accra';
    setViewModeBoth(nextMode);
    if (nextMode === 'ghana') {
      h.camState.goalTarget.set(0, 1.4, 0);
      h.camState.goalRadius = GHANA_DEFAULT_CAM.radius;
      h.camState.goalTheta = h.is2D ? 0 : GHANA_DEFAULT_CAM.theta;
      h.camState.goalPhi = h.is2D ? 0.1 : GHANA_DEFAULT_CAM.phi;
    } else if (selectedLocation !== 'all') {
      const [px, pz] = placeWorldPos(selectedLocation);
      h.camState.goalTarget.set(px, 0, pz);
      h.camState.goalRadius = 27;
      h.camState.goalTheta = h.is2D ? 0 : ACCRA_DEFAULT_CAM.theta;
      h.camState.goalPhi = h.is2D ? 0.1 : Math.PI * 0.28;
    } else {
      h.camState.goalTarget.copy(ACCRA_DEFAULT_TARGET);
      h.camState.goalRadius = ACCRA_DEFAULT_CAM.radius;
      h.camState.goalTheta = h.is2D ? 0 : ACCRA_DEFAULT_CAM.theta;
      h.camState.goalPhi = h.is2D ? 0.1 : ACCRA_DEFAULT_CAM.phi;
    }
  };

  const handleFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        const target = rootRef.current ?? document.documentElement;
        void target.requestFullscreen?.();
      } else {
        void document.exitFullscreen?.();
      }
    } catch {
      // Fullscreen may be disallowed in sandboxed iframes
    }
  };

  // Glass pill button styling adapting cleanly to light & dark theme (self-contained, no Tailwind dependency)
  const pillStyle = (active = false): CSSProperties => ({
    width: 36,
    height: 36,
    borderRadius: 9999,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    padding: 0,
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '-0.01em',
    transition: 'background-color 0.18s ease, color 0.18s ease, transform 0.14s ease',
    background: active
      ? theme === 'dark'
        ? '#10b981'
        : '#111827'
      : theme === 'dark'
        ? 'rgba(15, 23, 42, 0.88)'
        : 'rgba(255, 255, 255, 0.96)',
    color: active ? '#ffffff' : theme === 'dark' ? '#e2e8f0' : '#374151',
    border: active
      ? '1px solid transparent'
      : theme === 'dark'
        ? '1px solid rgba(148, 163, 184, 0.26)'
        : '1px solid #ffffff',
    backdropFilter: 'blur(14px)',
    WebkitBackdropFilter: 'blur(14px)',
    boxShadow:
      theme === 'dark'
        ? '0 8px 24px rgba(0, 0, 0, 0.35), 0 2px 6px rgba(0, 0, 0, 0.2)'
        : '0 8px 24px rgba(15, 23, 42, 0.08), 0 2px 6px rgba(15, 23, 42, 0.04)',
  });

  if (webglError) {
    return (
      <div
        ref={rootRef}
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          background: theme === 'dark' ? '#0f172a' : '#e8ecef',
          color: theme === 'dark' ? '#e2e8f0' : '#111827',
        }}
      >
        <div
          style={{
            maxWidth: 420,
            padding: 20,
            borderRadius: 16,
            background: theme === 'dark' ? 'rgba(30, 41, 59, 0.92)' : 'rgba(255, 255, 255, 0.95)',
            border: theme === 'dark' ? '1px solid rgba(148,163,184,0.2)' : '1px solid #e2e8f0',
            textAlign: 'center',
          }}
        >
          <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6 }}>3D Map Unavailable</div>
          <div style={{ fontSize: 13, opacity: 0.78, marginBottom: 14 }}>{webglError}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {PLACE_IDS.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onSelectLocation(id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 9999,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: selectedLocation === id ? '1px solid #10b981' : '1px solid rgba(148,163,184,0.4)',
                  background: selectedLocation === id ? '#10b981' : 'transparent',
                  color: selectedLocation === id ? '#ffffff' : 'inherit',
                }}
              >
                {ACCRA_PLACES[id].name}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        userSelect: 'none',
      }}
    >
      <div
        ref={canvasHostRef}
        aria-label="3D Greater Accra & Ghana Environmental Map"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          cursor: hoveringClickable ? 'pointer' : 'grab',
          touchAction: 'none',
        }}
      />

      {showControls && (
        <div
          style={{
            position: 'absolute',
            right: 16,
            bottom: controlsBottomPx,
            zIndex: 30,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: 10,
            pointerEvents: 'auto',
          }}
        >
          {/* Vertical Zoom + / - */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button
              type="button"
              className="glass-pill"
              onClick={handleZoomIn}
              title="Zoom In"
              aria-label="Zoom In"
              style={{ ...pillStyle(), fontSize: 16, fontWeight: 600 }}
            >
              +
            </button>
            <button
              type="button"
              className="glass-pill"
              onClick={handleZoomOut}
              title="Zoom Out"
              aria-label="Zoom Out"
              style={{ ...pillStyle(), fontSize: 16, fontWeight: 600 }}
            >
              &minus;
            </button>
          </div>

          {/* Horizontal Recenter, 2D/3D, GH/ACC, Fullscreen */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="glass-pill"
              onClick={handleRecenter}
              title="Recenter Map"
              aria-label="Recenter Map"
              style={pillStyle()}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
            </button>

            <button
              type="button"
              className="glass-pill"
              onClick={handleToggle2D}
              title={is2D ? 'Switch to 3D Isometric View' : 'Switch to 2D Top-Down View'}
              aria-label={is2D ? 'Switch to 3D View' : 'Switch to 2D View'}
              style={pillStyle(is2D)}
            >
              {is2D ? '3D' : '2D'}
            </button>

            <button
              type="button"
              className="glass-pill"
              onClick={handleToggleGhana}
              title={viewMode === 'ghana' ? 'Return to Greater Accra Pilot' : 'View Ghana National Map'}
              aria-label={viewMode === 'ghana' ? 'Switch to Accra View' : 'Switch to Ghana National View'}
              style={pillStyle(viewMode === 'ghana')}
            >
              {viewMode === 'ghana' ? 'ACC' : 'GH'}
            </button>

            <button
              type="button"
              className="glass-pill"
              onClick={handleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Toggle Fullscreen'}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Toggle Fullscreen'}
              style={pillStyle(isFullscreen)}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {isFullscreen ? (
                  <>
                    <polyline points="4 14 10 14 10 20" />
                    <polyline points="20 10 14 10 14 4" />
                    <line x1="14" y1="10" x2="21" y2="3" />
                    <line x1="3" y1="21" x2="10" y2="14" />
                  </>
                ) : (
                  <>
                    <polyline points="15 3 21 3 21 9" />
                    <polyline points="9 21 3 21 3 15" />
                    <line x1="21" y1="3" x2="14" y2="10" />
                    <line x1="3" y1="21" x2="10" y2="14" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default AccraMap3D;
