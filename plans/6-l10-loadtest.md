# Plan: k6 ramp load test with scale-out evidence (L10-C)

- **Issue:** #6
- **Owner:** Eugene (`eugene-sew`)
- **Milestone:** Lab 10
- **Status:** done

## Goal
Push real load against the live SmartCity AWS API and record how latency, saturation, and the Auto Scaling Group respond (Lab 10 Part C, 25%).

## What gets built
- k6 ramp script at [`loadtest/ramp.js`](../loadtest/ramp.js) (`0 → 20 → 100 → 0` VUs over 4m30s) and updated [`loadtest/README.md`](../loadtest/README.md).
- Raw k6 output (`evidence/lab10/6-k6-summary.txt`), AWS ASG scale-out activity log (`evidence/lab10/6-scaleout-evidence.txt`), CloudWatch traffic/latency chart (`evidence/lab10/6-cw-traffic-latency.png`), and honest analysis (`evidence/lab10/6-loadtest-report.md`).

## Depends on
- #4 and #5 (live on AWS)

## Done when
- k6 ramp (`0 → 20 → 100 → 0` VUs) run against the live API
- CloudWatch chart and scaling activity log show the traffic spike and 2 → 4 scale-out
- k6 summary output captured and read honestly in `evidence/lab10/`

## Evidence to capture
- `evidence/lab10/6-k6-summary.txt`
- `evidence/lab10/6-scaleout-evidence.txt`
- `evidence/lab10/6-cw-traffic-latency.png`
- `evidence/lab10/6-loadtest-report.md`

## Not doing
- Refactoring `api/app.py` to add connection pooling (proposed with measured justification in `#9`).
