---
issue: 135
title: Dashboard picks up new citizen reports on its own
date: 2026-12-15
pr: "#146"
in_charge: Eugene Sewor
reviewed_by: Joseph (approved #146, 15 Dec)
---

## What changed
- `web/src/pages/ReportsSdgPage.tsx`: once an official has unlocked citizen reports with the admin token, the page asks `GET /reports` again every 20 seconds. It only updates the table and the map pins when the list changed (a new newest report or a different count), so the reports layer is not switched back on every 20 seconds. A failed poll keeps the last list; the Refresh button still shows errors.

## Why
A report sent from the citizen app showed up straight away in the phone's "My reports" (that list is kept on the phone), but not on the dashboard. The API had it: `GET /reports` with the token returned all 5 reports sent from the app. The dashboard only fetched the list once, when the token was entered, so anything sent after that stayed hidden until someone pressed Refresh or entered the token again.

## How to check
- `cd web && npx tsc -b --noEmit && npx vitest run && npm run build` — clean, 69 tests pass.
- On the dashboard, open Reports & SDG 11 and unlock with the admin token. Send a report from https://app-sc.agroconnect.space. Within 20 seconds it is at the top of the table and pinned on the 3D map, with no Refresh.

## Not done
- Polling, not push. A new report could also go out on MQTT so the dashboard gets it at once; 20 seconds is fine for a city official's queue.

## AI use
- **Tool:** Claude Code
- **What it did:** checked the API and CORS with curl, found the one-time fetch, added the poll, ran the web checks.
- **Prompts / session summary:** Eugene said reports from the citizen app did not show on the dashboard and asked to fix it.
- **What the person checked or changed:** not filled in by Eugene before merge. Joseph's approval on #146 lists what was checked.
