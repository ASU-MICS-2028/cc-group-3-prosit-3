---
title: ML and MLOps (map)
tags: [process]
source: index of the notes below
---

Baselines, forecasting, anomaly detection, MLflow, serving, drift, explainability.

**Taught or given**

- A GradientBoostingRegressor with hour, lag_1 and lag_2 is the lab forecasting starter

- A retraining script should promote a new model only if its MAE beats the deployed one

- Averaging two parties model weights may lose to a local model, and that is a legitimate result

- Beat "next reading equals last reading" (or a z-score rule) before any model ships

- Compare IsolationForest flags to the z-score baseline: same events, or noise?

- Data leakage, repeated runs and sanity-checking ML metrics

- Deadline-aware GPU scheduling across mixed GPU types

- Federated learning with edge-level averaging keeps data local

- Heavy ML inference belongs on the server, not on low-end devices

- If the model does not beat the baseline, report it and explain why; do not fabricate

- Keep a human approving high-stakes ML recommendations

- Log predictions, join to later actuals, plot rolling MAE against a retrain threshold line

- MLflow logs params, metrics and a registered model version the endpoint loads

- Route about 10% of requests to a second model version and compare errors

- Split time-series data by time (e.g. first 80% train), never by random shuffle

- Three ways to make synthetic data: LLM prompts with a schema, GANs, or distribution parameters

- Turn feature_importances_ into two or three plain sentences for an AMA official

- Wrap the registered model in FastAPI with /health and /predict

## Related
- Lectures by week (map)

- SmartCity Accra brief and our scope (map)

- Labs 0–14 (map)

- Course facts (map)
