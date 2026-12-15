# API

- **Owner:** Joseph
- **Purpose:** REST API for the web and mobile apps: readings, alerts, citizen reports, open data, and the prediction endpoint.
- **Builds against:** contracts/api, contracts/storage

## Run it (#31)

```bash
docker compose -f ingest/compose.yaml --env-file ingest/.env up -d   # TimescaleDB (see ingest/README.md)
pip install -r api/requirements.txt
set -a; . ingest/.env; set +a
DATABASE_URL="postgresql://smartcity:${POSTGRES_PASSWORD}@localhost:5432/smartcity" python3 api/app.py
curl 'http://localhost:8000/readings/latest?domain=air_quality'
```

For data, run the bridge and simulator (ingest/README.md). `--speed 0` fills two days in under a minute.

`app.py` serves every path in [`contracts/api.openapi.yaml`](../contracts/api.openapi.yaml), using Python's standard HTTP server plus psycopg. It reads the bridge's tables and creates its own (`schema.sql`: `alerts`, `alert_flags`, `citizen_reports`, `predictions`, `settings`) at start-up.

| Path | Notes |
|---|---|
| `GET /readings/latest` | one reading per device; `domain`, `neighbourhood` filters |
| `GET /readings` | `device_id`, `from`, `to` required; `interval=1h` for hourly aggregates, read from `<domain>_hourly` (#22) |
| `GET /alerts` | opened and closed by `alerts.py` (below); `status=closed` for history |
| `GET /predictions/pm25` | `station` = an `aq-` device, `horizon_h` 24 or 48 |
| `POST /reports` | checked against `CitizenReport`; unknown fields such as a phone number are refused |
| `GET /reports` | **admin token**; reports newest first, with `received_at` (#135) |
| `POST /alerts/{id}/flags` | a resident says an alert looks wrong; optional `comment` (500 chars), nothing else; 404 for an unknown alert. The alert itself is unchanged (#96) |
| `GET /alert-flags` | **admin token**; flags newest first with the alert's kind and neighbourhood; `alert_id` filter (#96) |
| `GET /settings/season`, `PUT` | the season every dashboard follows; `PUT` needs the **admin token** (#81) |
| `GET /open-data/{domain}` | public hourly figures per neighbourhood with their `sources`, by the open data rule (decisions 42, 108): completed hours only, thin device-hours dropped, no device ids; default last 7 days |
| `GET /open-data` | the public page about the datasets and their CC BY 4.0 licence (`api/open-data.html`) |

Errors are JSON `{"error": "..."}`: 400 bad input, 401 missing or wrong admin token (`Authorization: Bearer <ADMIN_TOKEN>`), 404 unknown device, alert or path, 503 database down.

**Forecast.** `/predictions/pm25` serves the PM2.5 model from [`ml/models/`](../ml/README.md) (#30, #104), with `model_version` like `pm25-hgb-v2`. Its error is 7.2 µg/m³, against 10.8 for the naive baseline. If the model can't load (no `ml/models/`, or no scikit-learn), the API serves the naive baseline instead and says `naive-seasonal-24h`. The start-up log line names the one in use. Each future hour gets the hourly mean from the same hour a day earlier, or two days earlier for the second day of a 48 h forecast. With no history that far back it uses the latest hour. `model_version` says `naive-seasonal-24h`. To switch to the real model, change `forecast()` and `MODEL_VERSION`. The response shape stays the same. Every point served goes into `predictions`, so the drift log (#32) can compare it with what was measured.

**Flood alerts (#25).** `alerts.py` runs next to the API (`python3 api/alerts.py`, every 30 s; `--once` for cron). It checks each drain gauge's latest reading:

- **Flood warning:** the water is at or above the **60 cm** warning line. It closes when the water is back below 50 cm, so a level hovering at the line doesn't flap.
- **Rising fast** (`anomaly`): the water rose **15 cm or more in 15 minutes**. It closes when the rise over 15 minutes is under 5 cm. This usually fires before the warning.

Each alert's `reason` is the sentence residents see, with the numbers, e.g. "Drain level 69 cm, at or above the 60 cm warning line". Times are the readings' own, so buffered data opens alerts at the moment it happened. The lines are one setting for every drain (`WARN_CM`, `RISE_CM` at the top of `alerts.py`); real drains need their own once real gauges are in.

Evidence: `PY=python3 bash evidence/lab12/25-alerts-run.sh` runs 24 simulated hours at 600×. Four storms each opened a rising-fast alert and then a warning, and all eight closed after the water drained. The rising-fast alert came 7 to 23 minutes before the warning.

**Before AWS (#35):** sign-in and a rate limit on `POST /reports` and `POST /alerts/{id}/flags` (auth is still open in the contract), CORS narrowed to the dashboard's domain, a connection pool if the load test asks for one.

Evidence: `PY=python3 bash evidence/lab13/31-api-run.sh` loads ~50 h of simulated readings, calls every endpoint plus the error cases, and stops the DB for the last call. Output in `evidence/lab13/31-*.txt`.

Tests: `python3 -m unittest discover api/tests -v` (forecast, report validation, alert rules; needs `contracts/requirements.txt`).
