---
issue: 30
title: PM2.5 forecast on real data, honest baselines, registered in MLflow
date: 2026-12-05
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed

- **`sensors/openaq.py --days N`:** backfills N days of real readings from the OpenAQ archive through the normal pipeline. The default is still 1 day.
- **`ml/train.py`** reads the station's hourly rollups from the database and makes one example per forecast time and horizon (1–48 h), using only what was known at that time.
  - It trains a gradient-boosted regressor on the older 80%.
  - It compares it with three naive baselines on the newest 20%, which the model never saw.
  - It logs the run and registers the model `pm25-forecast` in MLflow.
- **`ml/tests/test_train.py`** checks three things: the baselines match the API's, no look-back reaches before the data or into gaps, and the training data stops 48 h before the test data.
- **`ml/requirements.txt`** gets its own venv, so the API image doesn't grow. `.gitignore` excludes the MLflow store.
- **Docs:** `ml/README.md`, plus the forecast note in `api/README.md` and `api/app.py`.

## Why

#30: replace the API's naive forecast with a model that has been checked fairly. The training data is real, not synthetic.

## How to check
```bash
PY=.venv/bin/python bash evidence/lab13/30-backfill-run.sh   # Docker, ingest/.env, ingest/device_credentials.csv
bash evidence/lab13/30-train-run.sh                          # needs ml/.venv (ml/README.md)
ml/.venv/bin/python -m unittest discover ml/tests -v
```

**Backfill:** 19,388 real readings, 27 Oct 2025 to 1 Dec 2026, stored through MQTT and the bridge. That's 6,328 hourly rollups covering 66% of hours. The output shown is from a re-run, so "before" is already 19,388 and the repeats were ignored. The harmattan shows: January averages 41.8 µg/m³, against about 25 in the rainy months.

**Test period** (13 Sep to 1 Dec 2026, 41,598 forecasts). These are mean absolute errors in µg/m³:

| Horizon | Same hour yesterday (what the API serves) | Latest hour | Last 24 h mean | Model |
| --- | --- | --- | --- | --- |
| 1–24 h | 10.41 | 12.14 | 9.48 | **7.20** |
| 1–48 h | 10.75 | 12.40 | 9.62 | **7.23** |

That's 25% better than the best naive baseline (the 24 h mean), and 33% better than what the API serves.

**Registry:** `pm25-forecast` version 1 is READY and loads back from the registry to make predictions.

## AI use
- **Tool:** Claude Code
- **What it did:**
  - Wrote the `--days` option, the training script, the tests, the docs and the evidence scripts.
  - Ran the backfill and the training locally.
  - Added the 24 h mean baseline after the first result looked too good. With it, the model's gain fell from 33% to 25%.
- **Prompts / session summary:** Joseph took #22 and #30 over from Elise and asked Claude to do both.
- **What the person checked or changed:** Joseph skims every file produced.

## Decisions made
- **Real OpenAQ history** over simulated data for training.
- **A gradient-boosted model** over a neural network: it handles the sensor's gaps natively, and the data is small.

## Not done
- **Serving the model from `/predictions/pm25`.** The API still serves the naive baseline. Serving the model needs scikit-learn in the API image, or a small separate service.
- **More data:** there's one station, and no weather inputs.
- **The test period** includes only the start of the harmattan.
- **`ml/tests` isn't in CI**, because CI doesn't install `ml/requirements.txt`.
