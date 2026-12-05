import sys
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from train import examples, split  # noqa: E402


class ExamplesTest(unittest.TestCase):
    """Run: ml/.venv/bin/python -m unittest discover ml/tests -v (not in CI: it needs ml/requirements.txt)."""

    def setUp(self):
        self.y = pd.Series(np.arange(100, dtype=float), index=pd.date_range("2026-01-01", periods=100, freq="h"))
        self.y.iloc[50] = np.nan
        self.df = examples(self.y)

    def test_baselines_match_the_api(self):
        r = self.df[(self.df.t == self.y.index[30]) & (self.df.h == 25)].iloc[0]
        self.assertEqual(r.actual, 55)          # value at t+25
        self.assertEqual(r.seasonal, 55 - 48)   # 25-48 h ahead: same hour two days earlier
        self.assertEqual(r.persistence, 30)

    def test_no_peeking_before_the_start_or_into_gaps(self):
        r = self.df[(self.df.t == self.y.index[0]) & (self.df.h == 1)].iloc[0]
        self.assertTrue(np.isnan(r.same_hour_back) and np.isnan(r.week_back))  # no wrap-around to the end
        self.assertEqual(r.seasonal, 0)        # falls back to the latest hour, like the API
        self.assertFalse((self.df.actual.isna()).any())
        self.assertFalse((self.df.t == self.y.index[50]).any())  # no forecast from a missing hour

    def test_train_ends_48h_before_test(self):
        train, test = split(self.df)
        self.assertLess(train.t.max() + pd.Timedelta(hours=48), test.t.min())


if __name__ == "__main__":
    unittest.main()
