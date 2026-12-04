import json
import os
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import ADMIN_GET, FLAG, SEASON, HttpError, as_uuid, check_admin, check_body, check_report, flag, forecast  # noqa: E402

T0 = datetime(2026, 11, 23, tzinfo=timezone.utc)


class ForecastTest(unittest.TestCase):
    def test_repeats_the_same_hour_a_day_earlier(self):
        hourly = {T0 + timedelta(hours=h): float(h) for h in range(48)}  # last hour is T0+47h
        points = forecast(hourly, 24)
        self.assertEqual(len(points), 24)
        self.assertEqual(points[0], (T0 + timedelta(hours=48), 24.0))  # same hour yesterday
        self.assertEqual(points[-1], (T0 + timedelta(hours=71), 47.0))

    def test_48h_uses_two_days_back_then_falls_back_to_latest(self):
        hourly = {T0 + timedelta(hours=h): float(h) for h in range(30)}  # 30 h of history, last T0+29h
        points = dict(forecast(hourly, 48))
        self.assertEqual(points[T0 + timedelta(hours=30)], 6.0)    # 1 day back
        self.assertEqual(points[T0 + timedelta(hours=60)], 12.0)   # 2 days back
        self.assertEqual(points[T0 + timedelta(hours=77)], 29.0)   # nothing that far back: latest


class ReportTest(unittest.TestCase):
    good = {"category": "flooding", "description": "Drain blocked", "lat": 5.55, "lon": -0.21}

    def test_valid_report_passes(self):
        self.assertEqual(check_report(json.dumps(self.good)), self.good)

    def test_rejects_bad_reports(self):
        for bad in ["not json", {**self.good, "lat": 200}, {**self.good, "phone": "024..."},
                    {k: v for k, v in self.good.items() if k != "category"}]:
            with self.subTest(bad=bad), self.assertRaises(HttpError) as e:
                check_report(bad if isinstance(bad, str) else json.dumps(bad))
            self.assertEqual(e.exception.status, 400)


class SeasonTest(unittest.TestCase):
    def test_accepts_the_four_seasons_only(self):
        for ok in ["auto", "rainy", "harmattan", "dry"]:
            self.assertEqual(check_body(json.dumps({"season": ok}), SEASON), {"season": ok})
        for bad in ['{"season": "winter"}', '{}', '{"season": "dry", "by": "me"}', "dry"]:
            with self.subTest(bad=bad), self.assertRaises(HttpError) as e:
                check_body(bad, SEASON)
            self.assertEqual(e.exception.status, 400)

    def test_put_needs_the_admin_token(self):
        os.environ["ADMIN_TOKEN"] = "t0ken"
        self.addCleanup(os.environ.pop, "ADMIN_TOKEN")
        check_admin("Bearer t0ken")  # no exception
        for bad in [None, "", "t0ken", "Bearer wrong", "Bearer t0ken "]:
            with self.subTest(bad=bad), self.assertRaises(HttpError) as e:
                check_admin(bad)
            self.assertEqual(e.exception.status, 401)

    def test_no_token_configured_means_nobody_is_admin(self):
        os.environ.pop("ADMIN_TOKEN", None)
        for header in ["Bearer ", "Bearer None", None]:
            with self.subTest(header=header), self.assertRaises(HttpError):
                check_admin(header)


class FlagTest(unittest.TestCase):
    """#96, decision 41-alert-flags. The database half is in evidence/lab13/96-flags-run.txt."""

    def test_flag_body_is_an_optional_short_comment_only(self):
        for ok in ['{}', '{"comment": "The drain is dry"}']:
            check_body(ok, FLAG)  # no exception
        for bad in ['{"comment": "' + "x" * 501 + '"}', '{"phone": "024..."}', '{"lat": 5.5, "lon": -0.2}', "dry"]:
            with self.subTest(bad=bad[:30]), self.assertRaises(HttpError) as e:
                check_body(bad, FLAG)
            self.assertEqual(e.exception.status, 400)

    def test_alert_ids_must_be_uuids(self):
        u = "0b6f8a3e-5c1d-4b2a-9e7f-1a2b3c4d5e6f"
        self.assertEqual(as_uuid(u.upper()), u)
        for bad in ["", "42", "nima", "0b6f8a3e-5c1d", None]:
            self.assertIsNone(as_uuid(bad))

    def test_malformed_alert_id_is_404_before_the_database(self):
        with self.assertRaises(HttpError) as e:
            flag(None, "not-an-alert", "{}")  # cur=None: it must not be touched
        self.assertEqual(e.exception.status, 404)

    def test_only_officials_read_flags(self):
        self.assertIn("/alert-flags", ADMIN_GET)


if __name__ == "__main__":
    unittest.main()
