# Plan: AMA web dashboard shell with live chart (L12-D)

- **Issue:** #23
- **Owner:** Elise (`Elise-Oyi`)
- **Milestone:** Lab 12
- **Status:** done (Phases A–E); Phase F waits for #30

## Goal
Give AMA officials a dashboard with a live chart of sensor readings (Lab 12 Part D, 20%), built on the team's real pipeline rather than fake data.

## What gets built
- `web/`: React + TypeScript + Vite app (scaffold already in this branch), styled with Perfect's `design/tokens.css` and `design/components.css`.
- Tabs: **Flood | Air | Bins**, one per domain.
- Live line chart (Recharts), one line per device, last hour of readings:
  - Flood: drain water level in cm, with the **60 cm warning line** from `api/alerts.py` (#25).
  - Air: PM2.5 in µg/m³. Bins: fill in %.
- **Seasonal default tab** (see `decisions/23-live-chart-seasonal-default.md`): Flood in Apr–Jul and Sep–Nov, Air in Dec–Feb, Bins in Mar and Aug. An open flood alert always opens Flood first.
- **Live updates, stage 1:** poll the API every 5 s.
  - `GET /readings/latest?domain=…` to find the devices.
  - `GET /readings?device_id=…&from=…&to=…` for each device's last hour.
  - `GET /alerts` for the flood override.
- API address from an environment variable (`VITE_API_URL`, default `http://localhost:8000`).
- Light and dark themes with a toggle (Perfect's `data-theme`).

## Phases (Elise reviews and gives the go-ahead after each)

| Phase | What | Default-tab rules it adds |
|---|---|---|
| **A** | Live chart with 5 s polling, tabs, light/dark toggle, "API unreachable, retrying" banner | 1 open flood alert, 5 month |
| **B** | WebSockets (`contracts/mqtt-topics.md` "Dashboard over WebSockets"): last hour from the API, then live MQTT readings, back to polling if the socket drops | none |
| **C** | Season setting: read `GET /settings/season`; admin field to `PUT` it with a pasted token kept in memory only (`decisions/81-season-setting-admin-token.md`) | 2 admin season |
| **D** | Rain forecast for Accra from a public weather service (provider chosen at the start of the phase), plus a small weather corner that animates the current sky: rain falling when it rains, sun shining when it's clear | 3 rain in the next 24 h |
| **E** | Evidence screenshots, change file, PR ready for review | none |
| **F** | After #30 ships: use the PM2.5 forecast | 4 PM2.5 forecast high |

Rule order (agreed with Joseph on PR #75): open flood alert → admin season → rain forecast → PM2.5 forecast → month.

## Depends on
- #2 contracts (done), #31 API (merged), #20 bridge and #18 simulator (merged) for live data.
- #17 design system (merged).

## Done when
- With the pipeline running locally (simulator → broker → bridge → TimescaleDB → API), the Flood chart adds new points every few seconds without a page reload.
- The warning line shows. Crossing it is covered by tests and by #25's storm evidence; a live screenshot is added if a storm happens during the demo (storms are about every 7 h per drain, and a crossing is never faked).
- Tabs switch domains; the default tab follows the season rule and the flood-alert override.
- API down: the chart keeps the last data and shows "API unreachable, retrying" instead of crashing.
- `npm run build` passes (type-check and build).

## Evidence to capture
- `evidence/lab12/23-live-chart.png` (Flood) and `23-live-chart-air.png`: live chart; `23-stale.png`, `23-flood-banner.png` (planted TEST alert); `23-season-admin.png`, `23-dark.png`.
- `evidence/lab12/23-api-down.png`: the "unreachable" state when the API is stopped.
- The commands used to start the pipeline, in the change file.

## Not doing (yet)
- Phase F waits for the PM2.5 model (#30).
- Forecast chart (#30/#31), open data (#38), SDG 11 view (#39), sign-in for officials.
- Deploying to AWS (#35, Eugene).
