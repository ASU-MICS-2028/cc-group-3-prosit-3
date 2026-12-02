---
issue: 24
title: Citizen app shell with live readings
date: 2026-12-01
pr: "(this PR)"
in_charge: Perfect Elorm Avugla
reviewed_by: (whoever approves this PR)
---

## What changed

- `mobile/`: the citizen app, a PWA in React + TypeScript + Vite. A resident picks a neighbourhood and sees its PM2.5, drain level against the 60 cm warning line, bin fill and any open alert there, refreshed every 30 s. An Alerts tab lists every open alert with its plain-words reason. It uses the design system from #17.
- Data from `GET /readings/latest?neighbourhood=` and `GET /alerts`, checked against the contract before anything is drawn. Without `VITE_API_URL` it shows sample data and says so.
- Failure paths, each shown in plain words: server unreachable, too slow or database down (shows the last readings saved on the phone, with their time), a sensor gone quiet, items that break the contract, no sensor of a kind.
- Installable, with a small service worker that keeps the app shell for offline start.
- `npm run check` runs types, ESLint, Prettier and 26 unit tests. The contract test reads `contracts/examples/` directly.
- `decisions/24-mobile-stack.md`: why a PWA in the same stack as the dashboard.
- `design/components.css`: the bottom nav now styles `<button>`s as well as links.
- Evidence: `evidence/lab12/24-check.txt`, `24-build.txt`, `24-live-run.txt`.

## Why

Lab 12 Part D: the citizen app's first screen with live readings. Residents need to know what's happening in their own neighbourhood, and need to be told plainly when the app can't get fresh numbers rather than shown a blank screen or old numbers as if they were current.

## How to check
```bash
cd mobile && npm install
npm run check                 # types, lint, formatting, 26 tests pass
npm run dev                   # http://localhost:5173 with sample data
```
Live: start the stack as in `ingest/README.md` (Containers, #73) plus the simulator, then `VITE_API_URL=http://localhost:8000 npm run dev`. Stop the API (`docker stop ingest-api-1`) and reload: the app should say Offline, why, and keep the last readings.

## AI use
- **Tool:** Claude Code
- **What it did:** wrote the plan, the stack decision, the app (data layer, components, screens, service worker), the tests, lint and format setup, the README and this file; ran the backend in Docker and recorded the live, API-down and database-down runs. After I said the first version's code was messy, it restructured it into small modules and added ESLint and Prettier.
- **Prompts / session summary:** asked to continue with #24 after #17 merged; chose React + TypeScript + Vite to match the dashboard; asked whether it had pulled from main (it hadn't caught 6 newer merges until I asked, then updated the branch); asked for developer best practices.
- **What the person checked or changed:** I chose the stack and asked for the code to be restructured to proper practices. With the backend running in Docker I opened the app in Chrome and checked: each neighbourhood (Makola, Nima, Jamestown) shows only its own sensors and "no sensor yet" for missing ones; the Live status; the chosen neighbourhood is remembered after reload; the Alerts tab; 320 px width and larger text; stopping the API shows Offline with the reason and the saved readings, and starting it again goes back to Live; and that it matches the #17 design.

## Decisions made
- [decisions/24-mobile-stack.md](../decisions/24-mobile-stack.md): the citizen app is a PWA in React + TypeScript + Vite.

## Not done
- Reporting an issue (#34), questioning an alert (#41), languages (#43).
- "Use my location": the resident picks a neighbourhood instead.
- Hosting on AWS (Eugene).
- Not tested on a real low-end phone (needs a person).
- The JavaScript tests are not in CI yet (CI runs Python only); run `npm run check` locally.
