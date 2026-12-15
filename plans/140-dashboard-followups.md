# Plan: small fixes on top of the 3D dashboard (#138)

- **Issue:** #140
- **Owner:** Joseph

## Goal
Bring the 3D dashboard in line with the rest of the repo before the presentation: bin times that follow `ml/waste.py`, Madina in its real place, a privacy doc that matches the API, and a forecast that says when it starts in the past.

## What gets built
- `web/src/wasteRoute.ts`: the rules of `assess()` in `ml/waste.py` (10 readings before a rate is trusted, 0.05 %/h counts as not filling, the previous fill's rate after a sensor restart, time to full counted from now).
- `web/src/accraPlaces.ts`: Madina at 5.6779, -0.17295 (`sensors/openaq.py`).
- `docs/privacy.md`: the reports row names `GET /reports` and its admin token.
- `web/src/api.ts`, `AirOverviewCard.tsx`, `AirQualityPage.tsx`: a note when the forecast starts more than an hour ago.

## Depends on
- #138 (this branch sits on it).

## Done when
- `npm test` and `npm run build` pass in `web/`; the two new tests give the same hours as `ml/waste.py` on the same readings.

## Evidence to capture
- Test output in the PR.

## Not doing
- Feeding the bin plan more than the live feed's one hour: a restart or silence longer than an hour still has no earlier fill to borrow from. Fine for the demo; a 24 h history fetch would fix it.
