---
issue: 104
title: Serve the PM2.5 model from /predictions/pm25
date: 2026-12-05
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed

- **`ml/pm25.py` (new):** builds the model's 10 features from the hourly means, in plain Python, and loads and runs the saved model. Training and the API both use it.
- **`ml/train.py`:** takes its feature list from `ml/pm25.py` and saves the model to `ml/models/pm25-forecast.joblib`, with a JSON file naming its version and MLflow run (`pm25-hgb-v2`, 459 KB). Both files are committed.
- **`api/app.py` `/predictions/pm25`:**
  - It reads 7 days of hourly means, which the features need, and answers from the model.
  - `model_version` says which version answered, and every point is logged with it in `predictions`.
  - Without the model file or scikit-learn, it serves the naive baseline as before. The start-up log says which one is running.
- **The image:** `scikit-learn==1.7.2` in `api/requirements.txt` and `ml/requirements.txt`, the same version on both sides. `Dockerfile` and `.dockerignore` ship `ml/pm25.py` and `ml/models/`.
- **Tests:**
  - `ml/tests` checks that `pm25.features()` equals the training rows on 300 random examples, gaps included.
  - `api/tests` checks the features and the fallback. That part runs in CI, which has no scikit-learn.
- **Docs:** `api/README.md` and `ml/README.md`.

## Why

#104: the model from #30 is about a third more accurate than the baseline the API was serving (7.2 against 10.8 µg/m³).

## How to check
```bash
.venv/bin/python -m unittest discover api/tests -v
ml/.venv/bin/python -m unittest discover ml/tests -v
bash evidence/lab13/104-serve-run.sh   # Docker; after evidence/lab13/30-backfill-run.sh
```
- The image builds at 606 MB with scikit-learn 1.7.2, and the API logs `PM2.5 forecast: pm25-hgb-v2`.
- `/predictions/pm25?station=aq-madina-001&horizon_h=48` returns 48 points from `pm25-hgb-v2`, starting the hour after the latest real reading.
- The same image with an empty `ml/models` serves `naive-seasonal-24h`.
- `predictions` logs 48 rows for each version, so the drift log (#32) can tell them apart.

## AI use
- **Tool:** Claude Code
- **What it did:** wrote the shared feature module, the API change, the tests, the docs and the evidence script, then built the image and ran it locally.
- **Prompts / session summary:** after #30, Joseph said "yes" to serving the model from the API.
- **What the person checked or changed:** Joseph skims every file produced.

## Decisions made
- **Ship the model file in the image** rather than download it from MLflow. There's no MLflow server in AWS, and the file is small.
- **Use one model for every station.** It was trained on Madina, and the features are relative to each station's own history.

## Not done
- **Per-station models, and scheduled retraining.** For now, retrain with `ml/train.py` and commit `ml/models/`.
- **The image grew** by about 100 MB for scikit-learn.
- **Pickle safety:** the model file is a pickle. The API only loads the repo's own file, from a fixed path.
