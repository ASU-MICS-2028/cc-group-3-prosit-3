# Web dashboard

- **Owner:** Elise (UI/UX with Perfect)
- **Purpose:** AMA officials' dashboard: live readings, alerts, forecasts, open data, SDG 11 view.
- **Builds against:** [API contract](../contracts/api.openapi.yaml), [MQTT topics](../contracts/mqtt-topics.md) ("Dashboard over WebSockets")

React, TypeScript and Vite, styled with the design system in [`design/`](../design/) (#17). Flood, Air and Bins tabs, each with a one-line verdict, the sensors worst first, and a focus chart on normal / watch / danger zones. Live readings arrive over MQTT WebSockets; if the socket drops, the page polls the API every 5 s. Decisions: `decisions/23-*.md`.

## Run locally

Node.js 22.12+ (CI uses 22). Start the pipeline first (`ingest/README.md`), then from the repo root:

```sh
cd web
npm ci
npm test        # vitest: rules, merging, stale data, weather, tab choice
npm run dev     # http://localhost:5173
npm run build   # type-check and production build
```

## Settings (`web/.env.local`, gitignored)

| Variable | Local value | On AWS | Notes |
|---|---|---|---|
| `VITE_API_URL` | `http://localhost:8000` | **`https://…`** | The admin token for `PUT /settings/season` travels over it, so it must be HTTPS outside a laptop. |
| `VITE_MQTT_URL` | `ws://localhost:9001` | **`wss://…`** (#91) | Leave unset to poll the API only. |
| `VITE_MQTT_USERNAME` | `dashboard` | `dashboard` | Read-only broker login (decision 80). |
| `VITE_MQTT_PASSWORD` | the `dashboard` row of `ingest/device_credentials.csv` | from Secrets Manager at build time | Ends up in the browser code, so it is public by design: the login can only read. |

The admin token is never a setting: the admin pastes it into the Season panel for each save (decision 81).

## Previews and checks

- `?sky=rain` (or `clear`, `cloudy`, `fog`, `drizzle`, `storm`) and `&night` preview the weather corner.
- Stop the API (`docker stop ingest-api-1`): an amber note while live readings still arrive, retrying every 5 s until it answers.
- Change `VITE_MQTT_URL` to a dead port: the badge says "Live, every 5 s (backup)".

Evidence: `evidence/lab12/23-*.png`.
