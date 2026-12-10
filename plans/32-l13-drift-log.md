# Plan: Drift log: predictions vs later actuals (L13-E)

- **Issue:** #32
- **Owner:** Elise (`Elise-Oyi`)
- **Milestone:** Lab 13
- **Status:** done

## Goal
Seed production drift monitoring (Lab 13 Part E, 10%): know when the PM2.5 model has become no better than a simple guess, and should be retrained.

## What gets built
- `db/drift.sql`: views `prediction_errors` (each forecast hour, at every horizon, next to the measured hourly mean) and `drift_daily` (mean absolute error per day, station, model version, 1-24 h or 25-48 h ahead).
- `ml/replay.py`: runs the served model over the last 6 weeks of real data, as the API would have at each hour; logged as `pm25-hgb-v2 (replay)`.
- `ml/drift.py`: daily error, 7-day average, retrain verdict, chart.
- Tests in `ml/tests/test_replay.py`; docs in `db/README.md` and `ml/README.md`; `decisions/32-drift-log.md`.

## Depends on
- #31 API and #104 (model served, forecasts logged), #22 (hourly rollups), #30 (model, test period).

## Done when
- Every prediction logged with its later actual; a query shows error over time (`SELECT * FROM drift_daily`).
- A chart of the daily error against the retrain line, with the verdict.

## Evidence to capture
- `evidence/lab13/32-drift-run.sh`, `32-drift-run.txt`, `32-drift.png`.

## Not doing
- A dashboard panel for model health: #39.
- Automatic retraining or an alert when the rule trips: the report says "RETRAIN"; someone acts on it.
- Scoring live forecasts yet: they need measured hours after them, and real Madina data ends on 2 Dec 2026.
