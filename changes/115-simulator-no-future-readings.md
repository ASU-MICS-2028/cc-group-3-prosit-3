---
issue: 115
title: Simulator never publishes readings dated in the future
date: 2026-12-10
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed
- `sensors/simulator.py` gains `start_time(now, ticks, speed)`:
  - A real-time run starts now, as before.
  - A run faster than real time (`--speed` above 1, or `--speed 0`) starts `ticks × 10 s` ago, so its last reading is stamped "now".
  - A fast run with no `--ticks` stops with a message instead of running into the future.
- `sensors/tests/test_simulator.py`: three tests.
  - A real-time run starts now.
  - A one-day run at 600× ends before now.
  - A fast run with no `--ticks` is refused.
- `sensors/README.md`: the `--speed 60` example now passes `--ticks 360`.

## Why
On 10 Dec the live API on AWS answered `/readings/latest` with readings dated **2 Jan 2027**. Simulated time started at "now" and ran ahead of the clock. Future-dated rows stay "latest", so the dashboard's last-hour chart and the open-data hours go wrong. That matters for the demo on 11 Dec.

## How to check
- `python3 -m unittest discover sensors/tests -v`: 11 tests pass.
- `python3 sensors/simulator.py --dry-run --ticks 360 --speed 0 | tail -1`: the last reading is stamped about now.
- `python3 sensors/simulator.py --speed 60` exits with the message.

## AI use
- **Tool:** Claude Code
- **What it did:** found the future timestamps on the live API, traced them to the simulator's clock, and wrote the guard, tests and README change.
- **Prompts / session summary:** Joseph asked to fix every outstanding issue we can fix before the final.
- **What the person checked or changed:** Joseph reviews the PR. The AWS clean-up is left to Eugene.

## Decisions made
- None. Readings still carry simulated time; a fast run now replays the past instead of running into the future.

## Not done
- **On AWS (Eugene):**
  - Delete the rows dated after now, then refresh the hourly rollups over those hours. For each of `air_quality`, `waste` and `flood`: `DELETE FROM air_quality WHERE ts > now();` then `CALL refresh_continuous_aggregate('air_quality_hourly', now() - interval '1 hour', NULL);`.
  - Restart the simulator at real time (no `--speed`).
