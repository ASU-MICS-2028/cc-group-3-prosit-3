"""PM2.5 forecast 1-48 h ahead (#30): naive baselines vs a gradient-boosted model, logged and registered in MLflow.

Run:  ml/.venv/bin/python ml/train.py            # needs DATABASE_URL; data: evidence/lab13/30-backfill-run.sh
Reads the hourly rollups (air_quality_hourly, #22) of one station and evaluates on its most recent 20% of time,
which the model never saw. Every number is mean absolute error in ug/m3, lower is better.
"""
import argparse
import os

import numpy as np
import pandas as pd

from pm25 import DAY, FEATURES, HORIZON, save


def load(device):
    import psycopg
    with psycopg.connect(os.environ["DATABASE_URL"]) as c:
        rows = c.execute("SELECT hour, avg FROM air_quality_hourly WHERE device_id = %s ORDER BY hour", (device,)).fetchall()
    s = pd.Series({h: v for h, v in rows}, dtype=float)
    return s.reindex(pd.date_range(s.index.min(), s.index.max(), freq="h"))  # gaps become NaN


def examples(y):
    """One row per (forecast time t, hours ahead h) where the actual value at t+h is known. The vectorised twin of
    pm25.features(), which the API uses; ml/tests checks they agree.

    Uses only what is known at t. `seasonal` is the API's baseline (api/app.py forecast()): the same hour one day
    earlier for h <= 24, two days earlier for h 25-48, or the latest hour when that is missing. `persistence` is the
    latest hour; `day_mean` the mean of the last 24 h. They are features too, so the model starts from them.
    """
    v = y.to_numpy()
    n = len(v)
    s = pd.Series(v)
    mean24 = s.rolling(DAY, min_periods=6).mean().to_numpy()
    mean7d = s.rolling(7 * DAY, min_periods=DAY).mean().to_numpy()
    lag = lambda k: np.concatenate([np.full(k, np.nan), v[:-k]])  # noqa: E731  value k hours earlier
    at = lambda i: np.where(i >= 0, v[np.maximum(i, 0)], np.nan)  # noqa: E731  v[i], NaN before the data starts
    t = np.arange(n)
    parts = []
    for h in range(1, HORIZON + 1):
        target = t + h
        ok = (target < n) & ~np.isnan(v)
        ok[ok] &= ~np.isnan(v[target[ok]])
        tt, tg = t[ok], target[ok]
        back = tg - DAY * ((h + DAY - 1) // DAY)  # same hour 1 or 2 days earlier, always <= t
        seasonal = at(back)
        when = y.index[tg]
        parts.append(pd.DataFrame({
            "h": h, "hour": when.hour, "month": when.month,
            "now": v[tt], "lag1": lag(1)[tt], "lag2": lag(2)[tt], "mean24": mean24[tt], "mean7d": mean7d[tt],
            "same_hour_back": seasonal, "week_back": at(tg - 7 * DAY),
            "seasonal": np.where(np.isnan(seasonal), v[tt], seasonal), "persistence": v[tt],
            "day_mean": np.where(np.isnan(mean24[tt]), v[tt], mean24[tt]),
            "t": y.index[tt], "actual": v[tg]}))
    return pd.concat(parts, ignore_index=True)


NAIVE = ["seasonal", "persistence", "day_mean"]


def split(df, test_share=0.2):
    """Test = forecasts made in the last test_share of the time span. Train stops 48 h before, so no target overlaps."""
    cut = df["t"].min() + (df["t"].max() - df["t"].min()) * (1 - test_share)
    return df[df["t"] + pd.Timedelta(hours=HORIZON) < cut], df[df["t"] >= cut]


def mae(a, b):
    return float(np.mean(np.abs(np.asarray(a) - np.asarray(b))))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--device", default="aq-madina-001")
    ap.add_argument("--tracking-uri", default="sqlite:///ml/mlflow.db")
    a = ap.parse_args()

    import mlflow
    from mlflow.models import infer_signature
    from sklearn.ensemble import HistGradientBoostingRegressor

    y = load(a.device)
    train, test = split(examples(y))
    model = HistGradientBoostingRegressor(loss="absolute_error", max_iter=300, learning_rate=0.05, random_state=0)
    model.fit(train[FEATURES], train["actual"])
    test = test.assign(model=model.predict(test[FEATURES]))

    rows = []
    for name, part in [("1-48 h", test), ("1-24 h", test[test.h <= DAY]), ("25-48 h", test[test.h > DAY])]:
        rows.append({"horizon": name, "forecasts": len(part), **{k: round(mae(part[k], part["actual"]), 2)
                                                                 for k in NAIVE + ["model"]}})
    table = pd.DataFrame(rows).set_index("horizon")
    best = min(table.loc["1-48 h", NAIVE])
    gain = 100 * (best - table.loc["1-48 h", "model"]) / best

    mlflow.set_tracking_uri(a.tracking_uri)
    if mlflow.get_experiment_by_name("pm25-forecast") is None:
        mlflow.create_experiment("pm25-forecast", artifact_location=os.path.abspath("ml/mlruns"))
    mlflow.set_experiment("pm25-forecast")
    with mlflow.start_run(run_name="hgb-1-48h") as run:
        mlflow.log_params({"device": a.device, "model": "HistGradientBoostingRegressor", "loss": "absolute_error",
                           "max_iter": 300, "learning_rate": 0.05, "horizon_h": HORIZON, "features": ",".join(FEATURES),
                           "data_from": str(y.index[0]), "data_to": str(y.index[-1]),
                           "hours_with_data": int(y.notna().sum()), "test_from": str(test["t"].min()),
                           "train_rows": len(train), "test_rows": len(test)})
        mlflow.set_tags({"data": "real OpenAQ readings (location 3025587) via MQTT -> bridge -> TimescaleDB", "issue": "30"})
        for name, r in table.iterrows():
            key = name.replace(" ", "").replace("-", "_")
            mlflow.log_metrics({f"mae_{k}_{key}": r[k] for k in NAIVE + ["model"]})
        info = mlflow.sklearn.log_model(model, "model", registered_model_name="pm25-forecast",
                                        signature=infer_signature(test[FEATURES], test["model"]),
                                        input_example=test[FEATURES].head(3))

    print(f"Station {a.device}: {y.index[0]:%Y-%m-%d} .. {y.index[-1]:%Y-%m-%d}, "
          f"{int(y.notna().sum())} of {len(y)} hours have data ({100 * y.notna().mean():.0f}%)")
    print(f"Train: {len(train)} forecasts made before {train['t'].max():%Y-%m-%d %H:%M}. "
          f"Test: {len(test)} forecasts made from {test['t'].min():%Y-%m-%d %H:%M} (never seen in training)")
    print("\nMean absolute error on the test period, ug/m3 (lower is better):")
    print(table.to_string())
    print(f"\nModel vs the best naive baseline over 1-48 h: {gain:+.1f}% "
          f"({'model wins' if gain > 0 else 'baseline wins: keep serving the baseline'})")
    version = f"pm25-hgb-v{info.registered_model_version}"
    save(model, version, {"mlflow_run": run.info.run_id, "station": a.device, "data_to": str(y.index[-1]),
                          "test_mae_model": table.loc["1-48 h", "model"], "test_mae_best_naive": best,
                          "test_from": str(test["t"].min())})  # replay (#32) must not score hours before this
    print(f"\nMLflow run {run.info.run_id}, registered as pm25-forecast version {info.registered_model_version}")
    print(f"Saved for the API as ml/models/pm25-forecast.joblib ({version})")


if __name__ == "__main__":
    main()
