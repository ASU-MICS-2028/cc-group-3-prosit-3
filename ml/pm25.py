"""The PM2.5 model's features and serving (#30, #104), shared by training (ml/train.py) and the API (api/app.py).

Plain Python, so the API needs scikit-learn only to run the model, not pandas. ml/tests checks that features()
gives exactly the rows train.py trained on.
"""
import json
import math
from datetime import timedelta
from pathlib import Path

DAY = 24
HORIZON = 48
FEATURES = ["h", "hour", "month", "now", "lag1", "lag2", "mean24", "mean7d", "same_hour_back", "week_back"]
HISTORY_H = 7 * DAY  # hours before the forecast time the features look at
MODEL_DIR = Path(__file__).resolve().parent / "models"
NAN = float("nan")


def features(hourly, t, h):
    """{hour: mean pm25}, forecast time t (the latest hour with data), hours ahead h -> one row in FEATURES order.

    Missing hours are NaN; the model handles them.
    """
    def ago(k):  # the hourly mean k hours before t
        return hourly.get(t - timedelta(hours=k), NAN)

    def mean(n, min_n):  # mean of the n hours up to and including t, if at least min_n have data
        vals = [v for v in map(ago, range(n)) if not math.isnan(v)]
        return sum(vals) / len(vals) if len(vals) >= min_n else NAN

    target = t + timedelta(hours=h)
    back = DAY * ((h + DAY - 1) // DAY)  # same hour 1 day earlier for h <= 24, 2 days for 25-48
    return [h, target.hour, target.month, ago(0), ago(1), ago(2), mean(DAY, 6), mean(7 * DAY, DAY),
            ago(back - h), ago(7 * DAY - h)]


def save(model, version, meta):
    """Write the model the API serves: ml/models/pm25-forecast.joblib plus a JSON note of where it came from."""
    import joblib
    MODEL_DIR.mkdir(exist_ok=True)
    joblib.dump(model, MODEL_DIR / "pm25-forecast.joblib", compress=3)
    (MODEL_DIR / "pm25-forecast.json").write_text(json.dumps({"model_version": version, **meta}, indent=2) + "\n")


class Forecaster:
    def __init__(self, model, version):
        self.model, self.version = model, version

    @classmethod
    def load(cls, folder=MODEL_DIR):
        """The saved model, or None when it can't run here (no file, or scikit-learn not installed)."""
        try:
            import joblib
            meta = json.loads((folder / "pm25-forecast.json").read_text())
            # joblib is pickle: only ever load this repo's own file, never one from a user or the network.
            return cls(joblib.load(folder / "pm25-forecast.joblib"), meta["model_version"])
        except (ImportError, OSError):
            return None

    def forecast(self, hourly, horizon_h):
        """{hour: mean pm25} -> [(hour, pm25)] for the next horizon_h hours after the latest hour."""
        import warnings
        t = max(hourly)
        rows = [features(hourly, t, h) for h in range(1, horizon_h + 1)]
        with warnings.catch_warnings():  # fitted on a DataFrame, given a plain list: same columns, same order
            warnings.filterwarnings("ignore", message="X does not have valid feature names")
            preds = self.model.predict(rows)
        return [(t + timedelta(hours=h), round(max(0.0, float(p)), 1)) for h, p in zip(range(1, horizon_h + 1), preds)]
