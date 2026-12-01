# Plan: Citizen mobile app shell with live readings (L12-D)

- **Issue:** #24
- **Owner:** Perfect (`PeaElorm`)
- **Milestone:** Lab 12
- **Status:** in progress

## Goal
Start the citizen app with live readings (Lab 12 Part D): a resident picks their neighbourhood and sees its air, drain and bin readings, and any open alert there, from the real API when it runs and from sample data when it doesn't.

## What gets built
- `decisions/24-mobile-stack.md`: the app is a PWA in React + TypeScript + Vite, the same stack as the dashboard (#23).
- `mobile/`: the app.
  - Home screen: neighbourhood picker (remembered on the phone), PM2.5 dial, drain level against the 60 cm warning line, bin fill, and an open-alert banner for that neighbourhood. Refreshes every 30 s.
  - Alerts screen: open alerts from `GET /alerts`, each with its plain-words `reason`.
  - Data from `GET /readings/latest?neighbourhood=` and `GET /alerts`. Without `VITE_API_URL` it uses built-in sample data shaped like `contracts/examples/`, and says so on screen.
  - Looks: the design system from #17 (`design/*.css`), not new styles.
  - Installable: web manifest and a small service worker that keeps the app shell for offline start.
- Failure paths, each shown on screen in plain words: API unreachable or 503 (show the last readings saved on the phone, with their time), a sensor with no recent reading (marked stale), a reading that doesn't match the contract (skipped and counted), a neighbourhood with no sensor of a kind.
- Unit tests (Vitest) for the data layer: contract check, staleness, fallback to saved readings.

## Depends on
- #2 (contracts, done), #17 (design system, done), #31 (API, done; needed only for live data).

## Done when
- The app shows live readings for a chosen neighbourhood when the API runs, and sample data without it.
- Every failure path above shows a plain message instead of a blank or broken screen.
- The stack is recorded in `decisions/24-mobile-stack.md`.
- Builds with `npm run build`; tests pass with `npm test`.

## Evidence to capture
- `evidence/lab12/24-*.txt`: build and test output, and API responses / app behaviour with the API up and down. Text only, no screenshots (team agreed to keep the repo small).

## Not doing
- Issue reporting (#34), questioning an alert (#41), languages and inclusion (#43): later issues; the shell leaves room for them.
- "Use my location": the resident picks a neighbourhood instead, so no location leaves or is even read on the phone (#40).
- Push notifications and full offline data sync.
- Hosting on AWS: Eugene's infrastructure work; the build is static files ready for it.
- A test on a real low-end phone: needs a person.
