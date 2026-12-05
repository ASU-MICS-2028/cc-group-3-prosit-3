#!/usr/bin/env bash
# #30: train and evaluate the PM2.5 model on the hourly rollups, register it in MLflow, then load it back from the
# registry. Run from the repo root after 30-backfill-run.sh, with ml/.venv set up (ml/README.md) and ingest/.env present.
set -u
E=evidence/lab13; PY=ml/.venv/bin/python
set -a; . ingest/.env; set +a
export DATABASE_URL="postgresql://smartcity:${POSTGRES_PASSWORD}@localhost:5432/smartcity"
{
echo '$ ml/.venv/bin/python ml/train.py'
"$PY" ml/train.py 2>/dev/null
echo; echo "== Loaded back from the MLflow registry"
"$PY" - <<'PY' 2>/dev/null
import mlflow
from mlflow import MlflowClient
mlflow.set_tracking_uri("sqlite:///ml/mlflow.db")
for v in MlflowClient().search_model_versions("name = 'pm25-forecast'"):
    print(f"pm25-forecast version {v.version}: run {v.run_id}, status {v.status}")
    uri = f"models:/pm25-forecast/{v.version}"
    m = mlflow.pyfunc.load_model(uri)
    ex = m.metadata.load_input_example(mlflow.artifacts.download_artifacts(uri))
    print("input example:\n" + ex.to_string())
    print("predictions (ug/m3):", [round(float(p), 1) for p in m.predict(ex)])
PY
} > $E/30-train-run.txt 2>&1
cat $E/30-train-run.txt
