"""Replay the served PM2.5 model over past hours, so the drift log (#32) has scored forecasts today.

For every hour of real data in the window, run the model exactly as the API would have at that hour, with only the
hours known by then, and log its 48 forecast points in `predictions` as "<model_version> (replay)", never confused
with live forecasts. served_at is set to that hour, which is also the forecast's origin in db/drift.sql.

The window must lie inside the model's test period (`test_from` in ml/models/pm25-forecast.json, written by
ml/train.py), which the model never trained on, or the errors would flatter it. After a retrain the file moves the
line with the model. Running again replaces the earlier replay.

  ml/.venv/bin/python ml/replay.py --weeks 6
"""
import argparse
import json
import os
import sys
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pm25  # noqa: E402  the same features and model file the API serves

def test_from(model_dir=pm25.MODEL_DIR):
    """First forecast time in the served model's test period: the replay must not start before it."""
    meta = json.loads((model_dir / "pm25-forecast.json").read_text())
    if "test_from" not in meta:
        sys.exit("ml/models/pm25-forecast.json has no test_from: retrain with ml/train.py, which records it")
    return datetime.fromisoformat(meta["test_from"])


def history_until(hourly, t):
    """The hourly means the model may use for a forecast made at hour t: nothing after t."""
    first = t - timedelta(hours=pm25.HISTORY_H)
    return {h: v for h, v in hourly.items() if first <= h <= t}


def origins(hourly, start, end):
    """Forecast times: every hour with data from start to end. The model starts from the latest hour it has."""
    return sorted(h for h in hourly if start <= h <= end)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--station", default="aq-madina-001")
    ap.add_argument("--weeks", type=int, default=6, help="replay the last N weeks of data (default 6)")
    a = ap.parse_args()

    import psycopg
    forecaster = pm25.Forecaster.load()
    if forecaster is None:
        sys.exit("No model in ml/models (or scikit-learn missing): nothing to replay")
    version = f"{forecaster.version} (replay)"

    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        rows = conn.execute("SELECT hour, avg FROM air_quality_hourly WHERE device_id = %s ORDER BY hour", (a.station,)).fetchall()
        hourly = {h: float(v) for h, v in rows}
        if not hourly:
            sys.exit(f"No hourly readings for {a.station}: run evidence/lab13/30-backfill-run.sh first")
        end = max(hourly)
        start = end - timedelta(weeks=a.weeks)
        first = test_from()
        if start < first:
            sys.exit(f"--weeks {a.weeks} reaches back to {start:%Y-%m-%d %H:%M}, before the test period ({first:%Y-%m-%d %H:%M}): "
                     "those hours were in the training data")

        batches = 0
        with conn.transaction():
            conn.execute("DELETE FROM predictions WHERE station = %s AND model_version = %s", (a.station, version))
            for t in origins(hourly, start, end):
                points = forecaster.forecast(history_until(hourly, t), pm25.HORIZON)
                with conn.cursor() as cur:
                    cur.executemany("INSERT INTO predictions (served_at, station, model_version, target_ts, pm25) "
                                    "VALUES (%s, %s, %s, %s, %s)", [(t, a.station, version, ts, v) for ts, v in points])
                batches += 1

    print(f"{a.station}: replayed {version} from {start:%Y-%m-%d %H:%M} to {end:%Y-%m-%d %H:%M} UTC")
    print(f"{batches} forecasts of {pm25.HORIZON} hours each ({batches * pm25.HORIZON} points) logged in predictions")


if __name__ == "__main__":
    main()
