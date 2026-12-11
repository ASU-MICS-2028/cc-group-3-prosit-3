---
issue: 28
title: Live AWS ingest tier deployment evidence (broker, bridge, alerts, per-device ACLs)
date: 2026-12-05
pr: "(this PR)"
in_charge: Eugene
reviewed_by: pending
---

## What changed
- Added live AWS ingest deployment evidence in [`evidence/lab12/28-aws-ingest-deploy.txt`](../evidence/lab12/28-aws-ingest-deploy.txt), verifying the Terraform-deployed `modules/ingest` tier in `af-south-1`:
  - Mosquitto (`eclipse-mosquitto:2.0.20`, `i-002780b5ff6cd2928`) running on ports `1883`, `8883` (Let's Encrypt TLSv1.3), and `9001` (ALB `wss://`) with 14 authenticated users (`bridge`, `dashboard`, 11 simulator devices, and `aq-madina-001`).
  - Bridge (`ingest/bridge.py` with `/data` spool) and alert checker (`api/alerts.py`) running on `i-0696f71c5930de10d` from pinned ECR image `smartcity-dev-app:794097d`.
  - All 12 devices reporting end-to-end into TimescaleDB (`10.40.21.81`, with `#22` continuous aggregates active) and visible via `GET https://api-sc.agroconnect.space/readings/latest` and `GET https://api-sc.agroconnect.space/predictions/pm25?station=aq-madina-001&horizon_h=24`.
  - All passwords and TLS keys stored in AWS Secrets Manager (`smartcity-dev-*`), never in code or Terraform state.
- Completed [`plans/28-deploy-ingest.md`](../plans/28-deploy-ingest.md) and updated [`plans/README.md`](../plans/README.md) from `stub` to `done`.

## Why
- Closes `#28` now that the final hardened ingest stack (`#79` + `#98` + `#99`) is deployed live on AWS with per-device credentials, Secrets Manager integration, and end-to-end readings verified through the API.

## How to check
```bash
# Confirm live readings from all 12 devices via the deployed HTTPS API
curl -fsS https://api-sc.agroconnect.space/readings/latest | jq length
```
- Review [`evidence/lab12/28-aws-ingest-deploy.txt`](../evidence/lab12/28-aws-ingest-deploy.txt) and verify no secrets or personal emails appear.

## AI use
- **Tool:** Antigravity (Google DeepMind coding agent)
- **What it did:** Applied the Terraform stack for the pre-demo deployment, provisioned the 12 per-device Mosquitto credentials/ACLs via SSM using AWS Secrets Manager, ran the simulator and OpenAQ feeder against the live AWS broker, verified readings in TimescaleDB and the HTTPS API, and wrote the evidence, plan, and change file.
- **Prompts / session summary:** Eugene instructed the agent to complete the pre-demo AWS deployment and close out pending assigned issues with full autonomy.
- **What the person checked or changed:** Eugene authorized the live deployment and PRs; peer review required before merge.

## Decisions made
- None new (implements [decision 7](../decisions/7-broker-and-tsdb.md) and [decision 80](../decisions/80-dashboard-mqtt-websockets.md)).

## Not done
- Nothing for `#28`. (Full Terraform apply resource count and Lab 10-B SNS email alert screenshot remain tracked under `#93`.)
