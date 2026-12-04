---
issue: 7
title: Use Eclipse Mosquitto on EC2 as the MQTT broker and TimescaleDB on EC2 as the time-series database
date: 2026-11-29
decided_by: Eugene Sewor (proposed; Elise Kennedy-Angbo to co-sign the database choice on this PR)
status: proposed
---

## Context

Lab 10 Part D asks for a one-page choice of message broker and time-series database justified against our cloud platform, expected sensor volume, and remaining budget. Labs 11–12 and our AWS deployment (`#28`, `#29`) build directly on this choice.

- **Platform:** Our graded build runs on AWS `af-south-1` (Cape Town) for low latency from Accra and keeping data in Africa ([decision 13](13-region-choice-carbon.md)), with an ungraded GCP rebuild in `africa-south1`. Both Prosits 1 and 2 ran PostgreSQL 16 and Docker on EC2, so the team already knows SQL, `psycopg`, and Terraform for EC2.
- **Volume:** The Makola pilot ([budget model](../evidence/lab11/12-budget-model.md)) runs **500 sensors** at 1 reading/min (500/min ≈ 8.3/s; 21.6M/month; 90-day raw retention ≈ 64.8M rows, ~20 GB with indexes and storm bursts). The city-wide projection scales to **5,000 sensors** (5,000/min ≈ 83/s; 216M/month), with flood gauges rising to 1 reading/10 s during storms.
- **Data shape:** [`contracts/storage.md`](../contracts/storage.md) needs three time-series tables with 90-day retention and hourly rollups (`air_quality`, `waste`, `flood`) **plus** three relational tables (`alerts`, `predictions`, `citizen_reports`) with `(device_id, ts)` uniqueness for idempotent retries.
- **Budget:** Remaining course credits plus an AMA pilot budget targeting roughly $130–140/month total ([`12-budget-model.md`](../evidence/lab11/12-budget-model.md)).

## Options

### Message broker / ingestion bus
1. **Eclipse Mosquitto 2.0 (self-hosted container on EC2 `t3.micro`, paired with our Python spooling bridge)** — **$10.77/month** in `af-south-1`. Native MQTT QoS 1 and per-device topic ACLs (`#21`). Measured at 2.6 MiB RAM and 0.07% CPU with 11 devices; a single `t3.micro` comfortably handles thousands of readings/min. Portable across Docker, AWS, and GCP. *Against:* we manage TLS (`8883`), OS patching, and EBS persistence (`persistence true`) ourselves, and had to raise `max_queued_messages` from 1,000 to 100,000 ([learning](../learnings/mosquitto-drops-queued-messages-past-1000.md)).
2. **AWS IoT Core (managed MQTT)** — Managed TLS/X.509 and no broker server to patch. *Against:* **not available in `af-south-1`** (verified via AWS SSM global-infrastructure parameters, 29 Nov 2026), which would force sensor traffic out of Africa, plus AWS-only lock-in.
3. **Amazon Kinesis Data Streams** — Available in `af-south-1`, durable managed stream (1,000 records/s per shard). *Against:* sensors speak MQTT, not the Kinesis API, so we would still need an MQTT gateway in front of it; paying ~$15+/month per shard plus a gateway adds cost and moving parts for only 8–83 msg/s.
4. **Self-hosted Apache Kafka on EC2** — High throughput and strong disk replay. *Against:* JVM memory footprint needs at least a `t3.medium` (~$43/month) before adding an MQTT proxy, blowing the broker budget for a 500–5,000 sensor workload.
5. **Azure Event Hubs / GCP Pub/Sub** — Managed, low cost at pilot volume. *Against:* cross-cloud credentials and egress from AWS `af-south-1` for the graded build (Pub/Sub fits only Joseph's separate GCP rebuild).

*Volume flip-point note:* at pilot (21.6M msg/mo) and city-wide (216M msg/mo) volumes, a single self-hosted Mosquitto EC2 (`t3.micro`–`t3.small`, $11–21/mo) is cheaper and simpler than Kinesis + gateway. A managed streaming bus (Kinesis or MSK) only pays off once throughput exceeds tens of thousands of messages per second or multiple independent downstream consumer groups require long multi-day stream replay.

### Time-series database
1. **TimescaleDB 2.17 on PostgreSQL 16 (self-hosted container on EC2 `t3.medium`, 20 GB gp3 + daily EBS snapshots)** — **$43.03/month** in `af-south-1`. Full PostgreSQL SQL, `ON CONFLICT (device_id, ts) DO NOTHING` idempotency, native hypertables, continuous aggregates for hourly rollups, and automatic 90-day retention policies (`#22`). Holds **both** sensor readings and relational tables (`alerts`, `predictions`, `citizen_reports`) in one database, matching the team's Prosit 1–2 PostgreSQL skills and avoiding a second database bill. *Against:* Amazon RDS does not offer the TimescaleDB extension, so we manage backups (daily EBS snapshots + `pg_dump`) and OS updates on EC2.
2. **Amazon RDS for PostgreSQL 16 (plain Postgres)** — Managed patching and automated backups in `af-south-1`. *Against:* no TimescaleDB extension, so time-partitioning, hourly rollups, compression, and 90-day retention would all have to be hand-built and maintained with cron jobs.
3. **InfluxDB (OSS on EC2 or InfluxDB Cloud)** — Purpose-built time-series storage and compression. *Against:* lacks full relational SQL for `alerts`, `predictions`, and `citizen_reports`, meaning we would still need a separate PostgreSQL database (two databases to pay for and operate) and a new query language for the API and ML work.
4. **Amazon Timestream** — Serverless managed time-series store. *Against:* **not available in `af-south-1`** (verified via AWS SSM global-infrastructure parameters, 29 Nov 2026), does not cover our relational tables, and locks the stack to AWS.

## Decision

- **Message broker:** **Eclipse Mosquitto 2.0** (Docker container on EC2 `t3.micro` in `af-south-1`, `max_queued_messages 100000`, `persistence true` on EBS, TLS on port `8883` before public exposure), feeding our spooling Python bridge ([`ingest/README.md`](../ingest/README.md)).
- **Time-series database:** **TimescaleDB 2.17 on PostgreSQL 16** (self-hosted on EC2 `t3.medium` in private subnet in `af-south-1`, 20 GB gp3, daily EBS snapshots, credentials in Secrets Manager).

## Consequences

- **Budget alignment:** Broker ($10.77/mo) + TimescaleDB ($43.03/mo) = **$53.80/month**, fitting directly inside the $137.39/month Makola pilot model (`#12`) and clearing its `"Pending #7"` assumption.
- **Unblocks `#28`, `#29`, and `#22`:** Terraform in `infra/aws/` will provision Mosquitto (`#28`) and TimescaleDB (`#29`) as EC2 instances in `af-south-1`, while Elise implements hypertables, continuous aggregates, and 90-day retention policies in `#22`.
- **Operational trade-off:** Because both run on EC2 rather than managed AWS services, we accept responsibility for TLS setup on port `8883`, EBS snapshot backups, and single-AZ availability during the pilot (documented honestly as a single point of failure, to be upgraded to multi-AZ/replicated storage before production rollout).
