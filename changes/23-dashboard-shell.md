---
issue: 23
title: AMA dashboard with a live chart that explains itself
date: 2026-12-05
pr: "#75"
in_charge: Elise
reviewed_by: See PR approvals
---

## What changed

`web/` is now a working dashboard for AMA officials, built on the team's real pipeline (simulator → broker → bridge → TimescaleDB → API):

- **Live data:** loads the last hour from the API, then adds readings the moment the broker pushes them (MQTT over WebSockets, read-only `dashboard` login, #80). If the socket drops it polls the API every 5 s until it reconnects. Repeat deliveries are ignored by `(device_id, ts)`.
- **Flood · Air · Bins tabs.** Each shows one plain sentence ("3 air sensors are unhealthy for everyone. See the list."), a list of sensors worst first (value, level icon, coloured trend arrow), and a chart: the picked sensor as a bold 5-minute-average line, the others faint, on normal / watch / danger zones.
- **Which tab opens first:** open flood alert → the season an admin set → rain likely (≥ 60 %) and ≥ 5 mm in 24 h → the season by month. The footer says why.
- **Admin season setting** (`PUT /settings/season`, #81/#83): the admin pastes the token for each save; it is never stored.
- **Flood-alert banner** when an alert opens while an official is on another tab.
- **Honest failure states:** API down (amber note if live data still arrives, red banner if nothing can), silent sensors (last value greyed with "30 h ago"), no data in the last hour (when the last reading was).
- **Weather corner:** Makola's weather from Open-Meteo as a small animated sky, with when rain is likely.
- Light and dark themes (sunrise/sunset toggle), Perfect's design system (#17), Accra time throughout.
- 39 unit tests (Vitest) for the rules: levels, trend, smoothing, merging, stale data, tab choice, weather, token clean-up.
- **After Joseph's review (9 Dec):** in live mode a failed API call is retried every 5 s, so the "API unreachable" note clears and the hour's history loads; every device is trimmed to the last hour every 30 s, so a silent sensor ages out and "No readings in the last hour" can show; API replies are merged by `(device_id, ts)` instead of replacing the data, so newer live readings survive. `npm test`, a `web` CI job (`npm ci && npm test && npm run build`), and `web/README.md` with the `VITE_*` settings (`https`/`wss` on AWS).

## Why

Lab 12 Part D asks for a chart that updates as readings arrive. Reviews along the way made it answer "is anything wrong, and where?" before showing raw lines, and never hide missing data.

## How to check

```sh
# 1. The pipeline (see ingest/README.md): broker, DB, bridge, API, alert checker, then the simulator in real time
python3 ingest/devices.py init
export MQTT_PASSWORD="$(awk -F, '$1=="bridge" {print $2}' ingest/device_credentials.csv)"
docker compose -f ingest/compose.yaml --env-file ingest/.env --profile app up -d --build --wait
docker run -d --name sim --network ingest_default -v "$PWD/ingest/device_credentials.csv:/run/creds.csv:ro" \
  smartcity:local python sensors/simulator.py --host mosquitto --creds /run/creds.csv --speed 1

# 2. The dashboard. web/.env.local (gitignored) needs VITE_MQTT_URL=ws://localhost:9001 and VITE_MQTT_PASSWORD
#    from the `dashboard` row of ingest/device_credentials.csv; without them it polls the API instead.
cd web && npm ci && npx vitest run && npm run build && npm run dev
```

- Badge says "Live, instant"; values change every minute without a reload.
- `docker stop ingest-api-1`: amber note, page keeps working. `docker stop sim` for 3 min: sensors go grey with a clock.
- `?sky=storm` (or rain, clear, cloudy, fog, `&night`) previews the weather animations.

Evidence in `evidence/lab12/`: `23-live-chart.png`, `23-live-chart-air.png`, `23-api-down.png`, `23-stale.png`, `23-flood-banner.png` (planted alert, labelled TEST), `23-season-admin.png` (token field empty), `23-dark.png`.

## AI use

- **Tools:** Codex (scaffold, 24 Nov); Claude Code (everything after).
- **What it did:** Claude Code proposed designs and options, wrote the plan, the decision files and all the code and tests in `web/src`, ran the checks, and set up local test data (a TEST flood alert, since removed). Elise chose every option, reviewed each phase in the browser and asked for most of the design changes: calmer type, the sky toggle, the worst-first list and focus chart, place names without numbers, shorter summary, showing stale readings, the seasonal default, the shared admin season, the weather corner and the stricter rain rule.
- **Prompts / session summary:** phased build (A live chart, B WebSockets, C admin season, D weather, E evidence) with a review and go-ahead after each; decisions logged in Elise's decision journal and in `decisions/23-*`.
- **What the person checked or changed:** Reviewed each phase in the browser; tested API down, broker port blocked, silent sensors, the flood banner and the admin season with my token; asked for the design changes listed above.

## Decisions made

- [Dashboard web stack](../decisions/23-dashboard-web-stack.md)
- [Live chart: flood first, seasonal default tab, polling then WebSockets](../decisions/23-live-chart-seasonal-default.md)
- [Shared admin season override and weather signals](../decisions/23-season-override-and-weather-signals.md) (agreed with Joseph on this PR)
- [Normal, watch and danger zones](../decisions/23-chart-status-zones.md)
- [Weather from Open-Meteo, fetched by the browser](../decisions/23-weather-signal.md)

## Not done

- A live screenshot of a drain crossing the warning line: the simulator makes a storm about every 7 h per drain, so it couldn't be caught on demand and wasn't faked. Covered by tests (`domains.test.ts`) and by Joseph's storm evidence (#25).
- PM2.5-forecast rule (Phase F): waits for the model (#30).
- Weather is fetched by each browser; fetching it once in the API would hide officials' IP addresses from Open-Meteo and cache for everyone.
- Officials' sign-in; deploying to AWS (#35).
