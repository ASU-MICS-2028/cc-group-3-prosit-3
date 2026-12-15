---
issue: 136
title: Dashboard pages and overview cards for the 3D shell
date: 2026-12-15
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed

- `web/src/api.ts`:
  - New fetchers: `fetchPredictions`, `fetchAllAlerts`, `fetchReports` (admin token, #135), `fetchOpenData`, `fetchHourlyHistory`, plus `openDataUrl` and `toCsv`.
  - `fetchFlags` and `fetchReports` now share one admin request helper.
- `web/src/wasteRoute.ts`: `ml/waste.py` in TypeScript. It covers the fill rate, the 12-hour due rule and the shortest round trip from Makola, and gives the ordered stops as (lat, lon) for the map. Its tests are the script's own cases, plus the four-stop route and its 26.28 km checked against the script.
- `web/src/cards/`:
  - The three overview cards, and `OverviewCards`, which lays them out in a row.
  - Each card follows `selectedLocation`. A place with no sensor for that domain says so and offers the nearest place that has one. For example, Makola has no drain gauge, so it points to Asylum Down.
  - The air card switches between the last hour, the last 24 hours and the next 48 hours. It names the model behind each forecast, and says when a forecast starts from an old reading.
  - The flood card shows the 50 and 60 cm lines, the 15-minute trend, open flood alerts and the 24-hour rain forecast.
  - The waste card shows each bin's time to full and the route.
- `web/src/pages/`:
  - Pages for Air, Flood, Waste, Alerts, Sensors, Flags, Reports and SDG 11, and Settings.
  - `DomainPanel` moved here from `App.tsx` unchanged, so the Air, Flood and Waste pages reuse the same live panel. `App.tsx` only lost the moved code and gained one import.
- Tests: from 45 to 75.

## Why

This is Joseph's part (J2 to J6) of the 3D dashboard task plan. It also puts on the dashboard three things it was missing: citizen reports (human test problem 5), the PM2.5 forecast and the bin route.

## How to check
```bash
cd web && npm test && npm run build
```
- 75 tests pass, including the 45 from before.
- I ran the cards and pages in a temporary preview against the live API's public endpoints (`https://api-sc.agroconnect.space`, polling) at All Accra, Makola and Madina, in light and dark. The preview isn't committed. The empty states, the route (Makola → Jamestown → Makola, 3.5 km) and the 24 h and 48 h views all showed real data.

## AI use
- **Tool:** Claude Code
- **What it did:**
  - Wrote the fetchers, the route port, the cards, the tests, and the temporary preview used to check them.
  - A second Claude Code agent wrote the eight pages to a brief, and the main session reviewed them.
- **Prompts / session summary:** Joseph asked to complete his half (J1 to J6) of the 3D dashboard task plan; this PR is J2 to J6.
- **What the person checked or changed:** (Joseph to fill in)

## Decisions made
- None new. The cards follow the plan's coverage table, and the route follows `decisions/33-waste-routes.md`.

## Not done
- Wiring into Eugene's shell (integration step 2 of the plan). The props the shell passes:
  - `selectedLocation` and `onSelectLocation`.
  - `liveData` (`Record<Domain, LiveReadings>`).
  - `openAlerts`, `weather` and `plan` (from `useBinPlan`).
  - `onOpenDomain` and `onFocus`.
- Madina's position: this uses the station's real coordinates from `sensors/openaq.py` (5.6779, -0.17295), not the plan's 5.6800, -0.1680.
- Paging on the reports, alerts and sensors tables.
- Render tests: vitest here runs without a DOM, so only the logic is tested.
