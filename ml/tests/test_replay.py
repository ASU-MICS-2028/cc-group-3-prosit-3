"""#32: the replay must never let the model see an hour after the one it forecasts from."""
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import pm25  # noqa: E402
from replay import history_until, origins  # noqa: E402

T0 = datetime(2026, 11, 1, tzinfo=timezone.utc)
HOURLY = {T0 + timedelta(hours=h): float(h) for h in range(0, 400) if h % 5 != 3}  # gaps, like the real sensor


class ReplayTest(unittest.TestCase):
    def test_history_stops_at_the_forecast_hour(self):
        t = T0 + timedelta(hours=250)
        hist = history_until(HOURLY, t)
        self.assertEqual(max(hist), t)  # the model starts from t, as the API would
        self.assertTrue(all(h <= t for h in hist))

    def test_history_is_only_as_long_as_the_features_need(self):
        t = T0 + timedelta(hours=300)
        self.assertGreaterEqual(min(history_until(HOURLY, t)), t - timedelta(hours=pm25.HISTORY_H))

    def test_origins_are_hours_with_data_in_the_window(self):
        got = origins(HOURLY, T0 + timedelta(hours=10), T0 + timedelta(hours=14))
        self.assertEqual(got, [T0 + timedelta(hours=h) for h in (10, 11, 12, 14)])  # 13 is a gap

    def test_same_features_as_the_api_for_that_hour(self):
        t = T0 + timedelta(hours=200)
        for h in (1, 24, 25, 48):  # the whole row, NaNs (gaps) included, at short and long horizons
            got, want = pm25.features(history_until(HOURLY, t), t, h), pm25.features(HOURLY, t, h)
            self.assertEqual(len(got), len(pm25.FEATURES))
            self.assertEqual([str(v) for v in got], [str(v) for v in want])


class ModelInfoTest(unittest.TestCase):
    """#32 review: the test-period start and the retrain line come from the served model's JSON, not the code."""

    def test_values_come_from_the_model_file(self):
        import tempfile
        from drift import retrain_mae
        from replay import test_from
        with tempfile.TemporaryDirectory() as d:
            info = Path(d) / "pm25-forecast.json"
            info.write_text('{"test_from": "2026-09-13 01:00:00+00:00", "test_mae_best_naive": 9.62}')
            self.assertEqual(test_from(Path(d)), datetime(2026, 9, 13, 1, tzinfo=timezone.utc))
            self.assertEqual(retrain_mae(info), 9.62)

    def test_the_committed_model_has_both(self):
        from drift import retrain_mae
        from replay import test_from
        self.assertLess(test_from(), datetime(2026, 10, 1, tzinfo=timezone.utc))
        self.assertAlmostEqual(retrain_mae(), 9.62)


class RetrainRuleTest(unittest.TestCase):
    """#32: retrain only when the 7-day average stays above the line 3 days in a row, not after one spike."""

    def test_spells_when_the_rule_fired(self):
        import pandas as pd
        from drift import runs_above
        days = pd.date_range("2026-11-10", periods=8, freq="D")
        series = pd.Series([9, 11, 11.3, 9, 11, 12, 13, 8], index=days)
        self.assertEqual([(a.day, b.day, n) for a, b, n, _ in runs_above(series, 10.8, 3)], [(14, 16, 3)])
        self.assertEqual(runs_above(series, 10.8, 4), [])

    def test_longest_run_above_the_line(self):
        from drift import longest_run_above
        self.assertEqual(longest_run_above([9, 11, 11.3, 9, 11, 12, 13, 8], 10.8), 3)
        self.assertEqual(longest_run_above([9, 11.4, 11.3, 9.7], 10.8), 2)  # the 20 Nov spike: no retrain
        self.assertEqual(longest_run_above([], 10.8), 0)


if __name__ == "__main__":
    unittest.main()
