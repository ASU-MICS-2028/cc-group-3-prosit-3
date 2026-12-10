# Plan: Simulator never publishes readings dated in the future

- **Issue:** #115
- **Owner:** Joseph (`josetseph`)
- **Status:** done

## Goal
A simulator run faster than real time stops filling the database with future-dated readings.

## What gets built
- `sensors/simulator.py`: `start_time()`. A fast run (`--speed` above 1, or 0) replays the last `--ticks` of city, ending now. A fast run with no `--ticks` is refused.
- Three unit tests, and the README example updated.

## Depends on
- #18

## Done when
- No reading from a fast run is dated after the run started
- `python3 -m unittest discover sensors/tests` passes

## Evidence to capture
- The unit tests

## Not doing
- Cleaning the future-dated rows already on AWS, and restarting the AWS simulator. Both are live changes, so they're Eugene's.
