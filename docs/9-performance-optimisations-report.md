# Weekly Report: Performance Optimisations for SmartCity Accra

- **Issue:** #9 · **Owner:** Eugene Sewor (`eugene-sew`) · **Date:** 30 Nov 2026

## Baseline findings from Lab 10 load testing

To ground our performance plan in real measurements, we deployed SmartCity Accra on AWS `af-south-1` (Cape Town) with two `t4g.small` API instances in an Auto Scaling Group behind an Application Load Balancer and a private `t4g.medium` TimescaleDB server. We then ran a 4.5-minute k6 ramp test (`0 → 20 → 100 → 0` virtual users) across six read endpoints (`/readings/latest`, `/alerts`, `/open-data/air_quality`, and `/settings/season`).

The system handled **23,712 requests (87.7 req/s average, peaking at 6,102 req/min)** with **0.00% HTTP errors** and an end-to-end client p95 latency of **903.5 ms** (within our 2,000 ms threshold). However, correlating k6 output with our CloudWatch Four Golden Signals dashboard exposed three structural bottlenecks:

1. **Unpooled database connections drove a 22× server-side latency jump.** While idle ALB `TargetResponseTime` averaged **28 ms**, peak latency at 100 VUs rose to **620 ms** (with a 3.45 s client max). Simultaneously, API EC2 CPU stayed between **13.1% and 16.9%**, whereas TimescaleDB CPU climbed to **64.7%**. Because `api/app.py` opens and tears down a fresh PostgreSQL TCP connection on every HTTP request, database handshake overhead and backend process creation—not API compute—dominated response time. This repeats the exact bottleneck observed in our Prosit 2 (HealthConnect) load test.
2. **Reactive ASG scaling cannot absorb short bursts.** Our `ALBRequestCountPerTarget` target-tracking policy (target `500/min`) peaked at **3,051 req/min/target** (6.1× target) and successfully scaled the ASG from **2 → 4 instances** across both availability zones. Crucially, the secondary 70% CPU policy never fired. Yet because CloudWatch evaluates three consecutive 1-minute periods plus metric delivery lag, the two new instances launched roughly six minutes after load began—after our 4.5-minute burst had already ended.
3. **Database saturation lacks connection and memory visibility.** Standard EC2 CloudWatch metrics exposed TimescaleDB CPU (64.7%) but not RAM pressure or active PostgreSQL connections.

## Proposed performance optimisations (ranked by impact)

1. **Add PostgreSQL connection pooling (`psycopg_pool.ConnectionPool`) in `api/app.py` (highest impact, zero extra AWS cost).** Maintaining a bounded pool of 8–12 persistent connections per API container eliminates per-request TCP/TLS/auth handshakes, cuts TimescaleDB CPU, and prevents connection exhaustion as the ASG scales from 2 to 4 instances (capping total API connections safely under PostgreSQL's `max_connections = 100`).
2. **Introduce short-TTL read caching (5–10 s) and push updates over WebSockets (`#80`).** Endpoints such as `/readings/latest`, `/alerts`, and `/open-data/*` serve identical payloads to all AMA officials and citizens. Moving the AMA dashboard onto Mosquitto's WebSocket push listener (`#80`) and caching `/readings/latest` and `/open-data/*` in memory for 5–10 seconds (or behind CloudFront for public open data) removes repetitive database scans during sudden flood-warning spikes—closing the six-minute ASG scale-out gap.
3. **Use TimescaleDB continuous aggregates (`#22`) and add DB connection/memory telemetry.** Replacing live raw-table `GROUP BY` scans on `/open-data/*` with precomputed hourly rollups keeps query latency flat as data grows toward 64.8 million rows. Installing the CloudWatch Agent (or exporting `pg_stat_activity` counts) will close our remaining saturation blind spot before city-wide scaling.
