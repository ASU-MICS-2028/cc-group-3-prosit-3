---
issue: 6
title: k6 ramp load test and live AWS scale-out evidence (Lab 10 Part C)
date: 2026-11-30
pr: "#84"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- Added [`loadtest/ramp.js`](../loadtest/ramp.js) (`0 → 20 → 100 → 0` VUs over 4m30s against all SmartCity read endpoints) and updated [`loadtest/README.md`](../loadtest/README.md).
- Captured live AWS `af-south-1` load-test evidence:
  - [`evidence/lab10/6-k6-summary.txt`](../evidence/lab10/6-k6-summary.txt): 23,712 requests (87.7 req/s), 0.00% error rate, avg 609.6 ms, p95 903.5 ms, max 3.45 s.
  - [`evidence/lab10/6-scaleout-evidence.txt`](../evidence/lab10/6-scaleout-evidence.txt): `ALBRequestCountPerTarget` peaked at 3,051 req/min/target and scaled `smartcity-dev-api-asg` from **2 → 4 instances**.
  - [`evidence/lab10/6-cw-traffic-latency.png`](../evidence/lab10/6-cw-traffic-latency.png): CloudWatch traffic & latency chart.
  - [`evidence/lab10/6-cpu-metrics.txt`](../evidence/lab10/6-cpu-metrics.txt): raw CloudWatch CPU datapoints behind the report's CPU figures.
  - [`evidence/lab10/6-loadtest-report.md`](../evidence/lab10/6-loadtest-report.md): honest analysis (API CPU averaged 13% while TimescaleDB averaged 51% with samples up to 98%, exposing unpooled DB connections and scale-out lag).
- Updated [`plans/6-l10-loadtest.md`](../plans/6-l10-loadtest.md), [`plans/README.md`](../plans/README.md), and [`changes/README.md`](./README.md).

## Why
Lab 10 Part C requires pushing real load against the deployed API and capturing honest scale-out and latency evidence.

## How to check
```bash
# Re-run against the live ALB (requires k6):
BASE_URL=http://<alb-dns-name> k6 run loadtest/ramp.js

# Repo CI checks:
python3 scripts/check_change_file.py --base origin/main --labels ""
python3 scripts/check_notes.py knowledge learnings
python3 -m unittest discover scripts/tests -v
```

## AI use
- **Tool:** Antigravity
- **What it did:** Wrote `loadtest/ramp.js`, ran the 4m30s k6 ramp against the live SmartCity AWS ALB, captured raw k6 output, ASG scaling activities, and CloudWatch PNG chart, and drafted `evidence/lab10/6-loadtest-report.md`, `plans/6-l10-loadtest.md`, and this change file.
- **Prompts / session summary:** Eugene directed running the load test against the live AWS stack and opening PRs with updated docs/evidence.
- **What the person checked or changed:** Eugene authorized running the live 100-VU k6 ramp test against the AWS ALB, reviewed the k6/CloudWatch summary and loadtest README, and delegated script execution and evidence capture to Antigravity; diff approval rests with teammates.

## Decisions made
- none

## Not done
- Implementing DB connection pooling and caching (documented in `#9`).
