---
issue: 32
title: Drift log for the PM2.5 forecast, with a replay of the test period
date: 2026-12-06
pr: "(this PR)"
in_charge: Elise
reviewed_by: (whoever approves this PR)
---

## What changed

- `db/drift.sql`: views `prediction_errors` and `drift_daily`. Each logged forecast hour is joined to the hourly mean measured later; only the latest forecast for an hour in each range (1-24 h, 25-48 h ahead) counts.
- `ml/replay.py`: the served model, run over the last 6 weeks of real Madina data as the API would have at each hour, with only the hours known then. Logged as `pm25-hgb-v2 (replay)`. It refuses hours the model trained on.
- `ml/drift.py`: daily error, 7-day average, verdict, chart. Retrain when the 7-day average is above 10.8 µg/m³ (the naive baseline's error in #30) 3 days in a row.
- `ml/tests/test_replay.py` (5 tests: no future hours in a replay, gaps skipped, same features as the API, the 3-day rule); `matplotlib` in `ml/requirements.txt`; docs in `db/README.md` and `ml/README.md`.

## Why

Lab 13 Part E: know when the model needs retraining, with a line you can defend in one sentence.

## How to check

```bash
PY=.venv/bin/python bash evidence/lab13/30-backfill-run.sh   # real Madina data, if not loaded yet
bash evidence/lab13/32-drift-run.sh                          # views, replay, report, chart
ml/.venv/bin/python -m unittest discover ml/tests -v
```

Result, 21 Oct – 2 Dec 2026 (`evidence/lab13/32-drift-run.txt`, `32-drift.png`):
- 604 replayed forecasts, 603 and 586 scored hours. Mean daily error 8.2 µg/m³ (1-24 h ahead) and 8.0 (25-48 h), against 7.2 in #30's test.
- The 7-day average was above 10.8 on 23 Oct (only 3 days in its window) and 20–21 Nov, after an hour that measured 303.7. Never 3 days in a row: no retrain.

The view was also checked with two planted forecasts for the same hours, inside a transaction rolled back afterwards: the later one won.

## AI use
- **Tool:** Claude Code
- **What it did:** laid out the options and recommendations, wrote the views, replay, report, chart, tests and docs, set up the local data (Joseph's backfill) and ran everything. It caught its own errors in the first charts: a title saying the average "stayed under" the line when it had crossed it, a spike called "pollution" without evidence, and wrong dates for the crossing.
- **Prompts / session summary:** Elise chose all six options, asked for the dashboard panel to wait for #39, and reviewed each phase (view, replay, chart).
- **What the person checked or changed:**

## Decisions made
- [Drift log: latest forecast per hour, replay, retrain after 3 days above 10.8](../decisions/32-drift-log.md)

## Not done
- Scoring live forecasts: they need measured hours after them, and real Madina data ends on 2 Dec 2026.
- A model-health panel on the dashboard: #39.
- An origin column in `predictions` (the view infers it).
- `ml/tests` isn't in CI (CI doesn't install `ml/requirements.txt`).
