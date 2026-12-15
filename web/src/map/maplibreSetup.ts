// Shared MapLibre GL v6 bootstrap — points MapLibre's Web Worker to the Vite-bundled worker asset
// so vector tiles & 3D buildings render reliably in both local Vite dev and CloudFront builds.
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

maplibregl.setWorkerUrl(workerUrl);

export { maplibregl };
