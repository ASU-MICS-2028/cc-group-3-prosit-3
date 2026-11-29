# Plan: Decide message broker and time-series DB (L10-D)

- **Issue:** #7
- **Owner:** Eugene (`eugene-sew`)
- **Milestone:** Lab 10
- **Status:** done

## Goal
Choose and justify the message broker and time-series database that Labs 11–12 and the AWS deployment (`#28`, `#29`) build against (Lab 10 Part D, 20%). Eugene leads; Elise (`Elise-Oyi`) co-decides the database choice.

## What gets built
- One-page decision document at [`decisions/7-broker-and-tsdb.md`](../decisions/7-broker-and-tsdb.md) comparing broker options (self-hosted Eclipse Mosquitto on EC2, AWS IoT Core, Amazon Kinesis Data Streams, self-hosted Kafka, GCP Pub/Sub / Azure Event Hubs) and time-series database options (TimescaleDB on EC2, Amazon RDS PostgreSQL, InfluxDB, Amazon Timestream).
- Justified against our graded platform (`af-south-1` service availability checked via AWS SSM global-infrastructure parameters), pilot and city-wide sensor volume (500 to 5,000+ readings/min), and remaining budget (`#12`).
- Indexed in [`decisions/README.md`](../decisions/README.md), [`plans/README.md`](./README.md), and [`changes/README.md`](../changes/README.md).

## Depends on
- nothing

## Done when
- One-page decision recorded as `decisions/7-broker-and-tsdb.md`, justified on platform, sensor volume, and remaining budget
- Elise agrees with the database choice on the PR review

## Evidence to capture
- AWS SSM global-infrastructure check confirming `iot` and `timestream` are not offered in `af-south-1` while `kinesis` is, cited directly in the decision document.
- Local measurement and pricing references from `#12`, `#18`, and `#73`.

## Not doing
- Provisioning the broker or database on AWS (covered by `#28` and `#29`).
- Designing the physical TimescaleDB hypertables, continuous aggregates, and retention policies (Elise, `#22`).
