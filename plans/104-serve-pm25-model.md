# Plan: Serve the PM2.5 model from /predictions/pm25

- **Issue:** #104
- **Owner:** Joseph (`josetseph`)
- **Status:** done

## Goal
The API answers PM2.5 forecasts from the model registered in #30, not the naive baseline.

## What gets built
- `ml/pm25.py`: the model's features in plain Python, plus loading and running the saved model.
- `ml/train.py` saves the model to `ml/models/` for the API.
- `api/app.py` serves the model and falls back to the naive baseline. The Dockerfile ships `ml/pm25.py` and `ml/models/`, and `api/requirements.txt` adds scikit-learn.

## Depends on
- #30

## Done when
- `/predictions/pm25` answers from the model with its `model_version`, and the baseline answers when the model can't run
- One feature function for training and serving, with a test that they agree
- The container image runs it

## Evidence to capture
- `evidence/lab13/104-serve-run.sh` → `104-serve-run.txt`

## Not doing
- Per-station models (one model, trained on Madina, serves every station).
- Retraining on a schedule.
