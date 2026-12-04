# Load tests

- **Owner:** Eugene (`eugene-sew`)
- **Purpose:** k6 load-test scripts for Lab 10 Part C (`#6`) and subsequent stress tests against the SmartCity API.
- **Builds against:** [`contracts/api.openapi.yaml`](../contracts/api.openapi.yaml)

## Scripts

- [`ramp.js`](./ramp.js) — Ramps `0 → 20 → 100 → 0` VUs over 4m30s across the read endpoints (`/readings/latest`, `/readings/latest?domain=flood`, `/readings/latest?neighbourhood=nima`, `/alerts`, `/open-data/air_quality`, `/settings/season`).

## How to run

```bash
BASE_URL=http://<alb-dns-name> k6 run loadtest/ramp.js
```

## Latest run (Lab 10 Part C, 30 Nov 2026)

- **Target:** Live AWS ALB in `af-south-1` (`2 × t4g.small` API ASG behind ALB, TimescaleDB on `t4g.medium`).
- **Results:** `23,712` requests (`87.7 req/s` avg), `0.00%` failed, `min=90.6 ms`, `avg=609.6 ms`, `p95=903.5 ms`, `max=3.45 s`.
- **Evidence:** [`evidence/lab10/6-loadtest-report.md`](../evidence/lab10/6-loadtest-report.md), [`6-k6-summary.txt`](../evidence/lab10/6-k6-summary.txt), [`6-scaleout-evidence.txt`](../evidence/lab10/6-scaleout-evidence.txt), [`6-cw-traffic-latency.png`](../evidence/lab10/6-cw-traffic-latency.png).
