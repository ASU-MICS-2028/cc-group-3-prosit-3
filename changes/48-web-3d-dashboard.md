---
issue: 48
title: 3D Ghana/Accra web dashboard with 10 sidebar views, location-reactive 3-domain cards, forecast, waste route, and GET /reports
date: 2026-12-15
pr: "(this PR)"
in_charge: Eugene Sewor
reviewed_by: pending
---

## What changed
- **3D Ghana & Greater Accra Map (`web/src/map/ghanaGeo.ts`, `web/src/map/AccraMap3D.tsx`):**
  - Added Three.js (`three` + `@types/three`) architectural clay 3D scene mounted continuously across views (no WebGL teardown on tab switch), with real Ghana national outline + Lake Volta (`GH`/`ACC` toggle), Greater Accra Gulf of Guinea coastline, Odaw River & Korle Lagoon flood corridor, arterial roads, Jamestown Lighthouse, and ~500 instanced clay buildings around the 6 Accra neighbourhoods (`Makola`, `Jamestown`, `Nima`, `Asylum Down`, `East Legon`, `Madina`).
  - Live status-coloured 3D sensor beacons & heatmap halos driven by real MQTT `wss://` + API readings, clickable via raycasting to focus any neighbourhood, plus 3D waste collection route `TubeGeometry` and citizen report pins, with smooth damped orbit/pan/zoom, `2D`/`3D`, Recenter, and Fullscreen controls.
- **Dual-Mode App Shell (`web/src/shell/Sidebar.tsx`, `TopBar.tsx`, `FloatingBubbles.tsx`, `nav.ts`, `web/src/accraPlaces.ts`, `web/src/App.tsx`, `web/src/app.css`):**
  - Collapsible floating sidebar (`60 px` compact icon rail with hover tooltips ↔ `244 px` expanded panel) across all 10 views under `MONITOR` (`Overview`, `Live map`, `Air quality`, `Flood & drains`, `Waste bins`) and `OPERATIONS` (`Alerts`, `Sensors & devices`, `Resident flags`, `Reports & SDG 11`, `Thresholds & settings`) with live red count badges.
  - Top-left Accra location selector pill synced to the 3D map camera, floating metric bubbles, and all 3 bottom Overview cards; top-right live `wss://` status pill, real Accra Open-Meteo weather pill, and Light/Dark `SkyToggle`.
- **Location-Reactive 3-Domain Overview Cards (`web/src/cards/`):**
  - Replaced generic prototype widgets with SmartCity Accra's 3 real monitored domains (`AirOverviewCard`, `FloodOverviewCard`, `WasteOverviewCard` + `overviewFilter.ts` & tests), updating dynamically per selected Accra neighbourhood with honest empty states and "View nearest" shortcuts where a neighbourhood has no sensor for a domain.
- **All 8 Detail & Operations Pages (`web/src/pages/`):**
  - `AirQualityPage`: live `LiveChart` + worst-first monitors + **24–48 h PM2.5 Forecast chart** (`GET /predictions/pm25`).
  - `FloodPage`: live drain `LiveChart` + open/closed flood alert feed.
  - `WastePage`: live bin `LiveChart` + **Bin Fill ETA & Collection Route** (`web/src/wasteRoute.ts`, pure TS port of `ml/waste.py`, wired to the 3D map route polyline).
  - `AlertsPage`, `SensorsPage` (all 12 devices health/battery/source/stale), `FlagsPage` (zero-persistence `ADMIN_TOKEN`), `ReportsSdgPage` (Citizen Reports via `GET /reports` + SDG 11 + Open Data Explorer & JSON export), and `SettingsPage` (`SeasonControl`, theme, thresholds, MQTT status).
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
- **What it did:** Mapped `air_quality_3d_city_dashboard.html` onto the React/Vite codebase, built the Three.js Ghana/Accra 3D map, two-stage multi-domain live MQTT hook, pure-TS waste route estimator, 3 location-reactive Overview domain cards, all 8 detail/operations pages, admin-only `GET /reports` API + OpenAPI schema + tests, ran headless Brave WebGL visual QA, fixed the initial 4 s API timeout race, and deployed `web/dist` to S3/CloudFront.
- **Prompts / session summary:** Eugene provided the 3D HTML prototype, requested a real Ghana/Accra Three.js map, directed that the 3 bottom Overview cards map strictly to SmartCity Accra's 3 real domains (Air, Flood, Bins) and update dynamically by selected location, and asked the agent to execute at full speed using parallel subagents.
- **What the person checked or changed:** Eugene defined the architecture and location-reactive 3-domain card mapping; peer review required before merging into `main`.

## Decisions made
- Kept `web/src/wasteRoute.ts` as a pure TypeScript port of `ml/waste.py` so bin fill ETAs and the 3D collection route run live in the browser without adding another API dependency.
- Kept `GET /reports` behind `ADMIN_TOKEN` (`ADMIN_GET`), matching `GET /alert-flags` and `docs/privacy.md`.

## Not done
- Deploying the updated API container image with `GET /reports` to ECR + rolling `smartcity-dev-api-asg` (the dashboard gracefully handles `404` until the updated API image rolls out).
