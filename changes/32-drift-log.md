---
issue: 32
title: Drift log for the PM2.5 forecast, with a replay of the test period
date: 2026-12-06
pr: "(this PR)"
in_charge: Elise
reviewed_by: (whoever approves this PR)
---

## What changed

- `db/drift.sql`: views `prediction_errors` and `drift_daily`. Each logged forecast is joined to the hourly mean measured later and scored at every horizon it covers (1-48 h); repeats of the same forecast (same origin and target hour) count once.
- `ml/replay.py`: the served model, run over the last 6 weeks of real Madina data as the API would have at each hour, with only the hours known then. Logged as `pm25-hgb-v2 (replay)`. It refuses hours before the model's test period (`test_from`, now written by `ml/train.py` into `ml/models/pm25-forecast.json`).
- `ml/drift.py`: daily error, 7-day average, chart with the days the rule fired shaded. Retrain when the 7-day average is above the best naive baseline's test error (`test_mae_best_naive`, 9.62 µg/m³) 3 days in a row. It reports when the rule fired and the state now separately.
- `ml/tests/test_replay.py` (no future hours in a replay, gaps skipped, the full feature row matches the API's, values read from the model file, the 3-day rule and its spells); `matplotlib` in `ml/requirements.txt`; docs in `db/README.md` and `ml/README.md`.
- **After Joseph's review (9 Dec):** fixed the scoring (it kept only the newest forecast per range, so effectively 1 h and 25 h ahead); `test_from` and the retrain line come from the model file instead of the code; the line is the best naive baseline (9.62), not the seasonal one (10.8, which I had called "the naive baseline"); the chart's spike label is computed; `=` instead of `LIKE` in the example query; the evidence script sets `MQTT_PASSWORD`, which compose needs even for psql.

## Why

Lab 13 Part E: know when the model needs retraining, with a line you can defend in one sentence.

## How to check

```bash
PY=.venv/bin/python bash evidence/lab13/30-backfill-run.sh   # real Madina data, if not loaded yet
bash evidence/lab13/32-drift-run.sh                          # views, replay, report, chart
ml/.venv/bin/python -m unittest discover ml/tests -v
```

Result, 21 Oct – 2 Dec 2026 (`evidence/lab13/32-drift-run.txt`, `32-drift.png`):
- 604 replayed forecasts, 17,034 scored forecast hours. Mean error 7.73 µg/m³ (1-24 h ahead) and 7.80 (25-48 h), against 7.2 in #30's test.
- **The retrain rule fired** 14–18 Nov and 20–24 Nov (1-24 h; 15–18 Nov for 25-48 h), up to 5 days above 9.62, during a bad stretch that includes an hour measuring 303.7 on 20 Nov. By 2 Dec the 7-day average was back to 6.3: no retrain needed now.
- Error barely changes with horizon (8.1 for 1-6 h, 7.6 for 7-24 h, 7.7-7.9 for 25-48 h).

The view was also checked with two planted forecasts for the same hours, inside a transaction rolled back afterwards.

## AI use
- **Tool:** Claude Code
- **What it did:** laid out the options and recommendations, wrote the views, replay, report, chart, tests and docs, set up the local data (Joseph's backfill) and ran everything. It caught some of its own errors in the first charts (a false title, a spike called "pollution" without evidence, wrong dates). Joseph's review caught two more that changed the verdict: the scoring kept only 1 h and 25 h ahead, and 10.8 was mislabelled as the naive baseline.
- **Prompts / session summary:** Elise chose all six options, asked for the dashboard panel to wait for #39, and reviewed each phase (view, replay, chart).
- **What the person checked or changed:** Chose the scoring and replay options and the replay label; after Joseph's review chose the stricter 9.62 retrain line; reviewed each version of the chart and the corrected verdict (the rule fired 14–24 Nov, back to 6.3 by 2 Dec).

## Decisions made
- [Drift log: every horizon, replay, retrain after 3 days above the best naive baseline](../decisions/32-drift-log.md)

## Not done
- Scoring live forecasts: they need measured hours after them, and real Madina data ends on 2 Dec 2026.
- A model-health panel on the dashboard: #39.
- An origin column in `predictions` (the view infers it).
- `ml/tests` isn't in CI (CI doesn't install `ml/requirements.txt`).
