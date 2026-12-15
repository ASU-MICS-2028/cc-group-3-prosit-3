---
issue: 48
title: 3D Ghana/Accra web dashboard with 10 sidebar views, location-reactive 3-domain cards, forecast, waste route, and GET /reports
date: 2026-12-15
pr: "(this PR)"
in_charge: Eugene Sewor
reviewed_by: pending
---

## What changed
- **3D Greater Accra & Ghana Map (`web/src/map/AccraMap3D.tsx`, `AccraMiniMap.tsx`, `maplibreSetup.ts`, `ghanaGeo.ts`):**
  - Powered by `maplibre-gl` + free OpenFreeMap (`positron` light) / CARTO Dark Matter (dark) vector tiles mounted continuously across views, displaying real OpenStreetMap Accra roads, Gulf of Guinea coastline, exact winding Odaw River & Korle Lagoon waterways, Ghana national border (`GH`/`ACC` flyTo), sculpted 3D architectural clay building skyline (`fill-extrusion` + directional sunlight), and per-domain 3D sensor beacons strictly coloured by each domain's thresholds (`domains.ts`).
  - Interactive map layer toggles (`Air PM2.5`, `Drains`, `Bins`, `Route`, `Districts`, `3D`, `Reports`) available on both `Overview` and `Live map`, synced with an active threshold legend pill, citizen report pins, and `2D`/`3D`/Recenter/Fullscreen controls; reusable `AccraMiniMap` also powers the real geographic maps on `Flood & drains` and `Waste bins`.
- **Dual-Mode Frosted App Shell (`web/src/shell/Sidebar.tsx`, `TopBar.tsx`, `FloatingBubbles.tsx`, `nav.ts`, `web/src/accraPlaces.ts`, `web/src/App.tsx`, `web/src/app.css`, `web/public/ghana-silhouette.png`):**
  - Borderless frosted floating sidebar (`60 px` compact icon rail with hover tooltips ↔ `244 px` expanded panel) across all 10 views with live red count badges (clearable across `Air quality`, `Flood & drains`, `Waste bins`, and `Alerts` via shared acknowledgement state), a live `Network health` widget (`11 / 12 live`), and `AMA Officer · Environment desk` footer.
  - Top-left Accra location selector pill + map layer toggles + docked frosted KPI summary ribbon on Overview; subtle full-width Ghanaian landscape silhouette anchored cleanly at the bottom of the detail workspaces.
- **Location-Reactive 3-Domain Overview Cards (`web/src/cards/`):**
  - Replaced generic prototype widgets with SmartCity Accra's 3 real monitored domains (`AirOverviewCard`, `FloodOverviewCard`, `WasteOverviewCard` + `overviewFilter.ts` & tests), updating dynamically per selected Accra neighbourhood with honest empty states and "View nearest" shortcuts where a neighbourhood has no sensor for a domain.
- **All 8 Editorial Detail & Operations Pages (`web/src/pages/` + `pageHelpers.ts`):**
  - Clean warm-editorial workspace (`#f6f7f5` canvas, crisp 16 px white cards, light/dark/system themes) with a shared editorial top bar (`Search districts, sensors, drains, bins… ⌘K` quick-jump palette, live Open-Meteo weather + rain-likely pill, alert bell) and page headers (`Live | 24 h | 7 d | 30 d` timeframe switcher, `All districts` filter, and `Export report` JSON download).
  - `AirQualityPage`: EPA-banded multi-district PM2.5 chart (`fetchHourlyHistory` for 24 h / 7 d / 30 d, WHO 15 µg/m³ guideline, clickable district chips), focused inspector (EPA gauge bar, 2×2 stats, health advice, Compare toggle), worst-first sensors table, and 8-tile 24 h/48 h ML outlook (`GET /predictions/pm25` `pm25-hgb-v2`).
  - `FloodPage`: 4 live KPI cards, Odaw drain level chart (`50 cm` watch / `60 cm` warning lines), focused drain inspector, open/closed flood alerts table, and interactive SVG Odaw channel corridor map.
  - `WastePage`: 4 live KPI cards, `Bin fill levels` table with 70%/90% threshold ticks & `To 90%` ETA (`web/src/wasteRoute.ts`, pure TS port of `ml/waste.py`), `Collection route` card (`Plan route on 3D map` + `Copy crew brief`), and interactive SVG `Bin map` with layer toggles.
  - `SensorsPage`: 4 truthful KPI cards, honest telemetry notice (battery reported on simulated devices; RSSI not yet in payload), filterable 12-device table with `Simulated` vs `Real station` badges, battery, status, Accra GMT timestamps, and `Details` / `Map` shortcuts.
  - `AlertsPage`: live `Alert queue` combining `GET /alerts` + real live threshold & device-health advisories, sticky selected-alert inspector with timeline and session acknowledge, and `Alert rules` summary.
  - `FlagsPage`: centered zero-persistence `ADMIN_TOKEN` lock hero calling `GET /alert-flags`, real flag cards when unlocked, and clearly marked `Example layout` preview while locked.
  - `ReportsSdgPage`: 3 live KPI cards (`PM2.5 now`, `2 of 5`, `13 months`), `SDG 11` coverage card with `Export PDF` (`window.print()`), `To close the gaps` 1–2–3 card, `Citizen reports (GET /reports)` unlock + 3D pins, and `Open data portal (CC BY 4.0)` explorer.
  - `SettingsPage`: 4 horizontal `Season` radio cards, read-only 3-row `Thresholds` reference (`domains.ts` & `STALE_MS`), `Appearance & live feed` (`Light | Dark | System`), and zero-persistence `Save changes` (`PUT /settings/season`).
- **Live Data & Backend Gap Fix (`web/src/useLiveReadings.ts`, `web/src/api.ts`, `web/src/weather.ts`, `contracts/api.openapi.yaml`, `api/app.py`, `api/tests/test_app.py`):**
  - Added two-stage `useAllDomainsLive()` (instant `fetchLatest` render + non-blocking `Promise.allSettled` 1-hour history backfill + single `accra/#` MQTT `wss://` subscription with explicit `keepalive: 30` and 5 s polling backup).
  - Added admin-only `GET /reports` (`Bearer ADMIN_TOKEN`, newest first, zero PII) in `contracts/api.openapi.yaml` and `api/app.py` (closing Human Test Problem #5 from `changes/48-human-test-fixes.md`).

## Why
- Upgrades the AMA web dashboard to the 3D Ghana/Accra Digital Twin UI requested for the presentation while closing every remaining gap from the human test session (`GET /reports` on the dashboard, 24–48 h PM2.5 forecast, waste bin fill ETA & collection routes, Open Data explorer, and explicit MQTT `keepalive: 30`).

## How to check
```bash
# 1. Web unit tests (9 files, 67 tests) and TypeScript + Vite production build
cd web && npm ci && npm test && npm run build

# 2. API unit tests (23 tests, including GET /reports admin guard)
cd .. && docker run --rm -v "$PWD:/app" -w /app smartcity:local python -m unittest discover api/tests -v

# 3. Live deployment check
curl -sSI https://dashboard-sc.agroconnect.space | head -n 5
```

## AI use
- **Tool:** Antigravity (Google DeepMind coding agent, with 4 parallel subagents)
- **What it did:** Mapped `air_quality_3d_city_dashboard.html` onto the React/Vite codebase, built the Three.js Ghana/Accra 3D map, two-stage multi-domain live MQTT hook, pure-TS waste route estimator, 3 location-reactive Overview domain cards, redesigned all 8 detail/operations pages and the editorial `⌘K` top bar to match the AMA design mockups with 100% live AWS data, added admin-only `GET /reports` API + OpenAPI schema + tests, ran headless Brave visual QA across all 9 views, and deployed `web/dist` to S3/CloudFront.
- **Prompts / session summary:** Eugene provided the 3D HTML prototype, requested a real Ghana/Accra Three.js map, directed that the 3 bottom Overview cards map strictly to SmartCity Accra's 3 real domains (Air, Flood, Bins) and update dynamically by selected location, and asked the agent to execute at full speed using parallel subagents.
- **What the person checked or changed:** Eugene defined the architecture and location-reactive 3-domain card mapping; peer review required before merging into `main`.

## Decisions made
- Kept `web/src/wasteRoute.ts` as a pure TypeScript port of `ml/waste.py` so bin fill ETAs and the 3D collection route run live in the browser without adding another API dependency.
- Kept `GET /reports` behind `ADMIN_TOKEN` (`ADMIN_GET`), matching `GET /alert-flags` and `docs/privacy.md`.

## Not done
- Deploying the updated API container image with `GET /reports` to ECR + rolling `smartcity-dev-api-asg` (the dashboard gracefully handles `404` until the updated API image rolls out).
