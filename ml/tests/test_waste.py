"""#33: bin fill rate, due rule and route."""
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from waste import backtest, best_route, fill_rate, fills, hours_to_full, is_due, since_emptied, tour_km  # noqa: E402

T0 = datetime(2026, 12, 7, tzinfo=timezone.utc)


def series(start_fill, rate_h, hours, step_min=10):
    return [(T0 + timedelta(minutes=m), start_fill + rate_h * m / 60) for m in range(0, hours * 60, step_min)]


class FillTest(unittest.TestCase):
    def test_rate_is_the_slope_of_the_fill(self):
        rate, fitted = fill_rate(series(10, 6, 3))
        self.assertAlmostEqual(rate, 6, places=6)
        self.assertAlmostEqual(fitted, 10 + 6 * (170 / 60), places=6)

    def test_only_readings_since_the_last_emptying_count(self):
        readings = series(70, 6, 2) + [(T0 + timedelta(hours=2, minutes=m), 2 + m / 10) for m in range(0, 60, 10)]
        self.assertEqual(since_emptied(readings)[0][1], 2)

    def test_a_gap_or_a_restart_starts_a_new_fill(self):
        before = series(20, 3, 2)
        after_gap = [(t + timedelta(hours=5), f + 1) for t, f in series(26, 3, 2)]
        self.assertEqual(len(fills(before + after_gap)), 2)  # 5 h without readings
        jump = [(before[-1][0] + timedelta(minutes=1), before[-1][1] + 8)]
        self.assertEqual(len(fills(before + jump)), 2)  # +8 in one minute: a restart, not rubbish

    def test_backtest_is_exact_for_a_steady_fill(self):
        errors = backtest(series(0, 6, 17))  # reaches 90 % at 15 h
        self.assertTrue(errors)
        self.assertTrue(all(abs(e) < 0.2 for e in errors))

    def test_too_few_readings_give_no_rate(self):
        self.assertIsNone(fill_rate(series(10, 6, 1, step_min=10)[:5]))

    def test_due_now_or_within_one_shift(self):
        self.assertEqual(hours_to_full(92, 3), 0)
        self.assertTrue(is_due(hours_to_full(60, 3)))  # 10 h to 90 %
        self.assertFalse(is_due(hours_to_full(30, 3)))  # 20 h
        self.assertFalse(is_due(hours_to_full(50, 0)))  # not filling


class RouteTest(unittest.TestCase):
    PLACES = {"depot": (0.0, 0.0), "a": (0.0, 0.01), "b": (0.0, 0.02), "c": (0.0, 0.03)}

    def test_shortest_order_on_a_line(self):
        route = best_route(["c", "a", "b"], self.PLACES, "depot")
        self.assertIn(route, [("a", "b", "c"), ("c", "b", "a")])  # either direction is equally short

    def test_beats_the_given_order(self):
        given = tour_km(["c", "a", "b"], self.PLACES, "depot")
        best = tour_km(best_route(["c", "a", "b"], self.PLACES, "depot"), self.PLACES, "depot")
        self.assertLess(best, given)

    def test_depot_and_repeats_are_not_extra_stops(self):
        self.assertEqual(best_route(["depot", "a", "a"], self.PLACES, "depot"), ("a",))
        self.assertEqual(best_route([], self.PLACES, "depot"), ())


if __name__ == "__main__":
    unittest.main()
