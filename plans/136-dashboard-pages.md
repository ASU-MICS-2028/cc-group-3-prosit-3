# Plan: Dashboard pages and overview cards for the 3D shell

- **Issue:** #136
- **Owner:** Joseph (`josetseph`)
- **Status:** done (wiring into the shell is joint work with Eugene)

## Goal
Joseph's half (J2 to J6) of the 3D dashboard task plan: the content that goes inside Eugene's new shell. Every overview card follows the place picked on the map and says so when that place has no sensor for its domain.

## What gets built
- `web/src/api.ts`: forecasts, all alerts, reports, open data and hourly history.
- `web/src/wasteRoute.ts`: a port of `ml/waste.py`.
- `web/src/cards/`: the Air, Flood and Waste overview cards, the place helpers and the bin plan hook.
- `web/src/pages/`: eight pages, and `DomainPanel` moved out of `App.tsx` so the pages can reuse it.

## Depends on
- #135 (`GET /reports`) for the reports tab to work on AWS.
- Eugene's shell (E2 to E4) to show the cards and pages.

## Done when
- `npm test` and `npm run build` pass; the 45 tests from before still pass.
- `wasteRoute.ts` gives the same route and distance as `ml/waste.py`.
- Each card shows the coverage table's empty states (Makola has no drain gauge, Madina has no bin sensor).

## Evidence to capture
- The tests, and a check of the cards and pages against the live API.

## Not doing
- The shell, the map and the shared live feed (Eugene).
- Paging on the long tables.
