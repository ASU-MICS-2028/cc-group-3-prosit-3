# Plan: Weekly report: performance optimisations (500 words)

- **Issue:** #9
- **Owner:** Eugene (`eugene-sew`)
- **Milestone:** Lab 11
- **Status:** done

## Goal
Write a concise ~500-word performance optimisations report grounded in our real Lab 10 k6 load-test and CloudWatch measurements (`#4`, `#5`, `#6`).

## What gets built
- ~500-word report at [`docs/9-performance-optimisations-report.md`](../docs/9-performance-optimisations-report.md) covering our live `af-south-1` k6 ramp baseline (`23,712` requests, `0.00%` errors, `28 ms → 620 ms` ALB latency jump, `13–17%` API CPU vs `64.7%` TimescaleDB CPU, `2 → 4` ASG scale-out lag) and three concrete, prioritized optimisations (PostgreSQL connection pooling, short-TTL caching + WebSockets, continuous aggregates + DB telemetry).

## Depends on
- #6 (completed in PR #84)

## Done when
- ~500-word report grounded in our real Lab 10 measurements committed and opened as a PR

## Evidence to capture
- `docs/9-performance-optimisations-report.md` citing measured numbers from `#4`, `#5`, and `#6`.

## Not doing
- Implementing the `api/app.py` connection pool refactor inside this documentation PR.
