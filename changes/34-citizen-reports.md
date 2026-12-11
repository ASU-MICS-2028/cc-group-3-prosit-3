---
issue: 34
title: Residents report problems from the app, offline first
date: 2026-12-01
pr: "(this PR)"
in_charge: Perfect Elorm Avugla
reviewed_by: (whoever approves this PR)
---

## What changed

- `mobile/`: a **Report** screen (the **+** in the bottom nav). Category, description (up to 1,000 characters) and one location, checked before saving with a plain message per field.
- Location is chosen by the resident for each report: "Use my location" (asked only when tapped, rounded to about 11 m) or the neighbourhood's approximate centre. Only the `CitizenReport` fields are sent (#40).
- An **outbox**: each report is saved on the phone, then sent with `POST /reports`. Waiting reports go when the phone is back online, when the app opens, every minute, or with "Send now", from any screen. A refused report (400) is marked "Not accepted" with the server's reason and isn't retried. A sent one shows its report number, which residents need to ask AMA to delete it (#40).
- Design system (`design/`), small fixes found while checking the app at 320 px, which the dashboard gets too: native controls follow the light/dark theme (`color-scheme`); a themed dropdown (`<span class="select">` around a `<select>`); the drain gauge's "60 cm line" label stays on one line; a new `i-refresh` icon. The app's Refresh button is now that icon, so the header fits at 320 px. Contrast check: 0 failures; design page: 0 px overflow at 100% and 200% text.
- `mobile/src/api/http.ts` can now POST and tells "try again later" (anything but 400, 413 and 422) from "refused" (400, 413, 422 only).
- Tests: report checks, outbox storage and sending (sent, offline, 503, too slow, refused, a 200 that is not the API, 401/403/404/408 kept waiting, 413/422 refused, sent reports forget their text, sample mode), and a check that the app's report matches `CitizenReport` in the contract. 41 pass. `src/reports/live.test.ts` runs against a real API only when `LIVE_API_URL` is set.
- `mobile/package.json` scripts and `mobile/scripts/backend.sh`: `npm run dev:sample`, `backend:up`, `backend:sim`, `dev:live`, `backend:status`, `backend:down`, so the app and its local backend start with one command each.
- After Joseph's review (11 Dec): a 2xx answer without the API's `id` (e.g. a Wi-Fi login page) keeps the report waiting; only 400, 413 and 422 mark it "Not accepted"; once sent, a report keeps only its id, category and dates (older saved ones are cleaned when the app opens); the location text now says the phone forgets it once the report is sent.
- Evidence: `evidence/lab13/34-check.txt`, and `34-live-run.sh` with its output `34-live-run.txt`.

## Why

Residents see blocked drains and overflowing bins before any sensor does. Many are on weak signal, so a report must never be lost because the network dropped at the wrong moment.

## How to check
```bash
cd mobile && npm install && npm run check      # 41 tests pass
npm run dev                                     # tap +, make a report
```
Live (backend from `ingest/README.md` running): `bash evidence/lab13/34-live-run.sh`. In the browser, stop the API (`docker stop ingest-api-1`), make a report (it says "Waiting to send"), start the API again: it changes to "Sent" with a number on its own.

## AI use
- **Tool:** Claude Code
- **What it did:** wrote the plan, the Report screen, outbox, location choice, sending, tests and the live-run script, ran it against the API in Docker, and updated the README and this file.
- **Prompts / session summary:** asked to continue with my next task after #24; Claude proposed #34 and the approach (outbox, per-report location, no photos until the API has an upload endpoint).
- **What the person checked or changed:** Perfect said they checked everything in this change before approval (told to Claude in the session on 11 Dec 2026). No specific changes were reported.

## Decisions made
- none

## Not done
- **Photos.** The contract only takes a `photo_url` and the API has no upload endpoint, so the issue's "optional photo" isn't met. Needs a contract change, storage and a privacy check (#40). Suggested as a follow-up issue.
- Duplicate protection: if the server stores a report but the answer is lost in transit, the retry sends it again. The contract has no client id field.
- The neighbourhood centres in `mobile/src/config.ts` are approximate (about 500 m); check on a map before a real pilot.
- Sign-in and rate limiting on `POST /reports` (API, before #35). Real low-end phone test (needs a person).
