# Plan: PM2.5 forecast: data, baseline, model, MLflow

- **Issue:** #30
- **Owner:** Joseph (`josetseph`), taken over from Elise on 5 Dec 2026
- **Status:** done

## Goal
Forecast PM2.5 1 to 48 h ahead and evaluate it honestly against naive baselines, with the run logged and the model registered in MLflow.

## What gets built
- `sensors/openaq.py --days N`: backfill real history from the OpenAQ archive through the normal pipeline.
- `ml/train.py`: reads `air_quality_hourly` (#22), builds forecasts from what is known at each hour, trains a gradient-boosted model, compares it with three naive baselines on the latest 20% of time, logs and registers it in MLflow.
- `ml/requirements.txt` and `ml/tests/`.

## Depends on
- #22 (hourly rollups)

## Done when
- Training data pulled from the DB (real OpenAQ readings, not synthetic)
- Naive baseline MAE vs model MAE, reported honestly
- Run logged and model registered in MLflow

## Evidence to capture
- `evidence/lab13/30-backfill-run.sh` → `30-backfill-run.txt`
- `evidence/lab13/30-train-run.sh` → `30-train-run.txt`

## Not doing
- Serving the model from the API (a follow-up: the API keeps the naive baseline until then).
- Weather inputs (wind, rain): no free source wired in yet.
