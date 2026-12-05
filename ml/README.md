# ML

- **Owner:** Joseph for the PM2.5 forecast (#30, taken over from Elise); Elise for waste routes (#33) and the drift log (#32)
- **Purpose:** Training data, baselines, models, MLflow tracking, drift log.
- **Builds against:** [contracts/storage](../contracts/storage.md), [contracts/api](../contracts/api.openapi.yaml) (predictions)

## PM2.5 forecast (`train.py`, #30)

Forecasts PM2.5 1 to 48 h ahead for one station, from its hourly rollups (`air_quality_hourly`, #22).

**Data:** 13 months of real readings from OpenAQ station 3025587 (Madina Zongo Junction), backfilled through the normal pipeline (MQTT → bridge → TimescaleDB). The sensor has gaps: 66% of hours have data.

**Result** on the latest 20% of time (Sep to Dec 2026), which the model never saw. These are mean absolute errors in µg/m³:

| Horizon | Same hour yesterday (what the API serves) | Latest hour | Last 24 h mean | Model |
| --- | --- | --- | --- | --- |
| 1–24 h | 10.41 | 12.14 | 9.48 | **7.20** |
| 25–48 h | 11.11 | 12.66 | 9.76 | **7.27** |

The model is 25% better than the best naive baseline. It's a gradient-boosted regressor (`HistGradientBoostingRegressor`, absolute-error loss) on what is known at forecast time: the latest hours, the 24 h and 7-day means, the same hour 1–2 days and a week earlier, the hour, the month and the horizon. Full output: [`evidence/lab13/30-train-run.txt`](../evidence/lab13/30-train-run.txt).

### Run it

```bash
uv venv --python 3.12 ml/.venv && uv pip install --python ml/.venv/bin/python -r ml/requirements.txt
PY=.venv/bin/python bash evidence/lab13/30-backfill-run.sh   # real history into the DB (Docker, ingest/.env)
bash evidence/lab13/30-train-run.sh                          # train, evaluate, register, load back
ml/.venv/bin/python -m unittest discover ml/tests -v         # not in CI: needs ml/requirements.txt
ml/.venv/bin/mlflow ui --backend-store-uri sqlite:///ml/mlflow.db   # browse runs at http://localhost:5000
```

MLflow keeps its runs and the registered model `pm25-forecast` in `ml/mlflow.db` and `ml/mlruns/`, both gitignored.

### How the API serves it (#104)

`train.py` also saves the model to `ml/models/pm25-forecast.joblib`, with `pm25-forecast.json` naming its version and MLflow run. Both are committed and copied into the container image. The API builds the features with `pm25.features()`, the same function the tests check against the training rows, so training and serving can't drift apart. **After retraining, commit `ml/models/`** so the API serves the new version.

**Limits:**
- There's one station, and the test period has only the start of the harmattan.
- There are no weather inputs.
