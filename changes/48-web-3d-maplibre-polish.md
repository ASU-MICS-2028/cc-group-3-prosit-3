---
issue: 48
title: MapLibre 3D Accra skyline, per-domain layer toggles, frosted glass UI, cross-page alert clearing, and Ghanaian silhouette footer
date: 2026-12-15
pr: "(this PR)"
in_charge: Eugene Sewor
reviewed_by: pending
---

## What changed
- **Real 3D Greater Accra & Ghana Map (`web/src/map/AccraMap3D.tsx`, `AccraMiniMap.tsx`, `maplibreSetup.ts`, `web/package.json`, `web/vite.config.ts`):**
  - Migrated from synthetic Three.js terrain to `maplibre-gl` + free OpenFreeMap (`positron` light) / CARTO Dark Matter (dark) vector tiles with Vite worker setup (`maplibre-gl-worker.mjs?url`), exposing real Accra roads, Gulf of Guinea coastline, exact winding OSM Odaw River & Korle Lagoon waterways, sculpted 3D architectural clay building skyline (`fill-extrusion` + directional sunlight), and Ghana national border highlight (`GH`/`ACC`).
  - Added per-domain 3D sensor beacons (hexagonal for Air/Drains, square for Waste Bins) and multi-domain neighbourhood callout pills strictly aligned to `domains.ts` thresholds, plus a dynamic threshold legend pill and deterministic source updates (avoiding `isStyleLoaded()` tile-streaming races).
  - Replaced schematic SVG maps on `Flood & drains` (`Odaw channel & drain corridor`) and `Waste bins` (`Bin map`) with interactive real MapLibre maps (`AccraMiniMap`).
- **Interactive Layer Toggles & Docked KPI Ribbon (`web/src/shell/TopBar.tsx`, `FloatingBubbles.tsx`, `nav.ts`):**
  - Replaced free-floating mid-map circular bubbles with a docked frosted KPI summary ribbon (`Air PM2.5`, `Drain Level`, `Waste Bins`, `24h Rain`) beneath the top bar so the 3D Accra skyline stays unobstructed.
  - Added interactive layer toggles (`Air PM2.5`, `Drains`, `Bins`, `Route`, `Districts`, `3D`, `Reports`) on both `Overview` and `Live map`, including status-tinted Accra district boundary zones.
- **Cross-Page Alert Clearing, Frosted Glass Shell & Ghana Silhouette Footer (`web/src/App.tsx`, `web/src/app.css`, `web/src/shell/Sidebar.tsx`, `web/src/pages/`, `web/public/ghana-silhouette.png`):**
  - Lifted alert acknowledgement into shared `App.tsx` state so acknowledging alerts on `Air quality`, `Flood & drains`, `Waste bins`, or `Alerts` immediately updates sidebar red count badges and syncs with the `Alerts` queue.
  - Refined borderless frosted glass styling (`backdrop-filter: blur(26px) saturate(1.65)`) for the floating sidebar and Overview bottom metric cards, removed the `AMA Digital Twin` subtitle, harmonized the borderless `Network health` widget, and anchored the Ghanaian landscape silhouette (`web/public/ghana-silhouette.png`) subtly along the bottom of detail pages.

## Why
- Combines real Greater Accra geography (exact roads, Odaw River, Korle Lagoon) with a sculpted 3D architectural skyline and unmistakable per-domain threshold visual encoding while polishing the glassmorphism, sidebar badge clearing, and Ghanaian visual identity for presentation day.

## How to check
```bash
cd web && npm ci && npm test && npm run build
curl -sSI https://dashboard-sc.agroconnect.space | head -n 5
```

## AI use
- **Tool:** Antigravity (Google DeepMind coding agent)
- **What it did:** Implemented the MapLibre GL 3D Accra skyline & mini-maps, per-domain threshold beacons/district overlays, docked KPI ribbon, borderless frosted glass styling, shared cross-page alert acknowledgement, Ghanaian silhouette footer integration, local headless Brave visual QA, and live S3/CloudFront deployment.
- **Prompts / session summary:** Eugene directed all visual/UX refinements iteratively on `localhost:5174` (true 3D buildings over real Accra geography, per-domain threshold consistency, borderless frosted cards/sidebar, borderless neutral Network Health card, cross-page badge clearing, and the Ghanaian landscape silhouette asset) before approving final deployment.
- **What the person checked or changed:** Eugene reviewed every iteration live on `localhost:5174` and provided the Ghanaian landscape silhouette asset; peer review required before merging into `main`.

## Decisions made
- Used `maplibre-gl` directly (the engine behind MapCN) instead of installing Tailwind/shadcn, keeping zero styling regressions in the existing CSS architecture while bundling the worker cleanly via `maplibre-gl/dist/maplibre-gl-worker.mjs?url`.
- Kept `three` uninstalled once `AccraMap3D.tsx` migrated fully to MapLibre WebGL `fill-extrusion`.

## Not done
- None — both the updated dashboard (`https://dashboard-sc.agroconnect.space`) and the updated API image (`smartcity-dev-app:9182e87`, launch template v5, live `GET /reports` returning `401` unauthenticated / `200` with `ADMIN_TOKEN`) are deployed and verified live.
