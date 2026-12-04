# Lab 10 Part C: k6 Ramp Load Test & Scale-Out Evidence

- **Issue:** #6 · **Owner:** Eugene (`eugene-sew`)
- **Date run:** 30 Nov 2026 (`00:46:35Z` – `00:51:05Z`)
- **Script:** [`loadtest/ramp.js`](../../loadtest/ramp.js)
- **Raw outputs:** [`6-k6-summary.txt`](./6-k6-summary.txt) (k6 summary; per-second progress lines trimmed) · [`6-scaleout-evidence.txt`](./6-scaleout-evidence.txt) · [`6-cpu-metrics.txt`](./6-cpu-metrics.txt) (CloudWatch CPU)

![SmartCity ALB Traffic and Latency during k6 Ramp](./6-cw-traffic-latency.png)

## Test setup
- **Target:** Live SmartCity AWS ALB in `af-south-1` backed by `smartcity-dev-api-asg` (starting at `2 × t4g.small`, min 1 / max 4) and private TimescaleDB (`t4g.medium`, 8 active devices across all 3 domains seeded via Mosquitto → Bridge).
- **Profile:** `0 → 20 VUs` (30 s) → `100 VUs` (1 min ramp + 2m30s hold) → `0 VUs` (30 s), hitting `/readings/latest`, `/readings/latest?domain=flood`, `/readings/latest?neighbourhood=nima`, `/alerts`, `/open-data/air_quality`, and `/settings/season`.

## Measured results (honest reading)

| Metric | Measured | Threshold / Target |
|---|---:|---|
| Total HTTP requests | **23,712** (87.7 req/s avg) | — |
| HTTP failure rate | **0.00%** (0 / 23,712) | `< 5%` (PASS) |
| Client latency (k6, Accra → Cape Town) | min **90.6 ms** · avg **609.6 ms** · med **658.5 ms** · **p95 903.5 ms** · max **3.45 s** | `p95 < 2000 ms` (PASS) |
| ALB `RequestCount` peak | **6,102 req/min** (`00:48Z`) | — |
| ALB `RequestCountPerTarget` peak | **3,051 req/min/target** (`00:48Z`) | `500/min` target (**6.1× target**) |
| ALB server-side avg latency | **28 ms** (idle) → **620 ms** (peak at 100 VUs) → **45 ms** (after ramp) | — |
| API ASG CPU (`2 × t4g.small`) | **13.1%** average, **28.0%** highest sample (5-min window 00:45–00:50Z) | `70%` CPU policy (did **not** fire) |
| TimescaleDB CPU (`t4g.medium`) | **51.0%** average, **98.4%** highest sample (same window) | Bottleneck signal |
| ASG scale-out | **2 → 4 instances** (`i-0656394042468eeed`, `i-0dca7064a40f4694c`) at `00:52:58Z` | Triggered by `ALBRequestCountPerTarget` |

## What the load test actually revealed

1. **Request-count scaling worked; CPU-only scaling would have failed.** API CPU averaged 13% (highest sample 28%) even at 100 VUs and 6,102 req/min, because each request waits on PostgreSQL I/O. The `ALBRequestCountPerTarget` policy crossed its 500/min threshold for three consecutive minutes (`2570`, `3051`, `3044` req/min/target) and scaled the ASG cleanly from **2 → 4 instances** across both AZs (`af-south-1a`, `af-south-1b`).
2. **Likely bottleneck: unpooled DB connections, not API CPU** (hypothesis from the latency and CPU pattern; not yet confirmed by a pooled re-run). Server-side latency jumped **22×** (28 ms → 620 ms) while TimescaleDB CPU averaged **51%** with samples up to **98%**, most likely because `api/app.py` opens a brand-new PostgreSQL TCP connection on every HTTP request (confirming the lesson carried over from HealthConnect in `docs/architecture.md`).
3. **Reactive ASG scale-out is too slow for short (<5 min) bursts.** Because CloudWatch evaluates three consecutive 1-minute periods plus metric delivery lag (`00:47`–`00:49` evaluated at `00:52:58Z`), the two new instances launched ~6 minutes after load started — right after our 4m30s ramp ended. Absorbing sudden traffic spikes (e.g. a flood warning sent to residents) requires DB connection pooling and short-TTL read caching in front of TimescaleDB, not just ASG scale-out.

**CPU numbers.** EC2 basic monitoring reports one datapoint per 5 minutes, so the averages above blend the 4.5-minute test with idle time either side; the highest samples show the database briefly saturated. `t4g` instances run on CPU credits, so a short test can look better than sustained load would: a longer soak test is needed before sizing the database for production.
