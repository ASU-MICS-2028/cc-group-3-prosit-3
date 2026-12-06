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
        self.assertEqual(pm25.features(history_until(HOURLY, t), t, 5)[:4], pm25.features(HOURLY, t, 5)[:4])


class RetrainRuleTest(unittest.TestCase):
    """#32: retrain only when the 7-day average stays above the line 3 days in a row, not after one spike."""

    def test_longest_run_above_the_line(self):
        from drift import longest_run_above
        self.assertEqual(longest_run_above([9, 11, 11.3, 9, 11, 12, 13, 8], 10.8), 3)
        self.assertEqual(longest_run_above([9, 11.4, 11.3, 9.7], 10.8), 2)  # the 20 Nov spike: no retrain
        self.assertEqual(longest_run_above([], 10.8), 0)


if __name__ == "__main__":
    unittest.main()
