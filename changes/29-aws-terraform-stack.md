---
issue: 29
title: SmartCity AWS Terraform stack (VPC, TimescaleDB, ingest, API ASG, CloudWatch golden signals)
date: 2026-11-29
pr: "(this PR)"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- Built the complete modular Terraform stack in [`infra/aws/`](../infra/aws/README.md) targeting `af-south-1` (`project=smartcity`, Graviton `t4g` by default per `#11`):
  - `modules/network` + `modules/nat`: 3-tier VPC (`10.40.0.0/16`, non-overlapping with AgroConnect/HealthConnect) and `t4g.nano` `fck-nat`.
  - `modules/ecr` + Secrets Manager empty containers (`smartcity-dev-db-password`, `smartcity-dev-mqtt-bridge-password`).
  - `modules/timescaledb` (`#29`): private `t4g.medium` running `timescale/timescaledb:2.17.2-pg16` on an encrypted 20 GB gp3 volume with daily AWS DLM snapshots (7-day retention) and `ingest/dev-schema.sql` bootstrap.
  - `modules/ingest` (`#28`): private `t4g.micro` Mosquitto 2.0 (`persistence true`, `max_queued_messages 100000`) and private `t4g.micro` running `bridge.py` (with `/data` spool) and `alerts.py`.
  - `modules/alb` + `modules/api_asg` (`#4`, `#35`): public ALB (`GET /alerts` health check, optional ACM HTTPS) and API ASG (`t4g.small`, min 1 / desired 2 / max 4, target-tracking on `ALBRequestCountPerTarget` and average CPU).
  - `modules/observability` (`#5`): CloudWatch Four Golden Signals dashboard (`smartcity-dev-golden-signals`), SNS alarm when 5xx error rate > 5% over 5 minutes, latency/unhealthy/NAT alarms, and AWS Budgets guardrail.
- Updated [`infra/aws/README.md`](../infra/aws/README.md) with the deploy and teardown runbook, filled [`plans/29-deploy-db.md`](../plans/29-deploy-db.md), and indexed this change file.

## Why
Unblocks deploying SmartCity onto AWS (`#29`, `#28`, `#35`) and sets up the Auto Scaling Group (`#4`) and CloudWatch Four Golden Signals dashboard + error-rate alert (`#5`) cleanly from reusable Terraform modules before running the Lab 10 k6 load test (`#6`).

## How to check
```bash
cd infra/aws
terraform init -backend=false
terraform fmt -check -recursive
terraform validate

cd ../..
python3 scripts/check_change_file.py --base origin/main --labels ""
python3 scripts/check_notes.py knowledge learnings
python3 -m unittest discover scripts/tests -v
```
- Confirm no secrets, passwords, emails, `.tfvars`, or AWS account IDs are committed.

## AI use
- **Tool:** Antigravity
- **What it did:** Adapted Eugene's HealthConnect Terraform patterns into `infra/aws/` modules tailored to SmartCity's `#73` container contract (`ingest/README.md`), `#7` Mosquitto/TimescaleDB decision, and `#4`/`#5` Lab 10 requirements, then validated locally with `terraform init -backend=false && terraform validate` (no live AWS changes applied).
- **Prompts / session summary:** Eugene approved proceeding with `#11` and scaffolding `infra/aws/` Terraform so he can review and run `terraform apply`.
- **What the person checked or changed:** _to be completed by Eugene before approval/merge_

## Decisions made
- none (implements `#7`, `#11`, `#13`, and `#73`)

## Not done
- Live `terraform apply` on AWS (Eugene applies all live AWS infrastructure; PR uses `Part of #29` rather than `Closes #29` until live apply and verification succeed).
- Pushing the arm64 `smartcity` container image to ECR and setting the two Secrets Manager values out-of-band.
- Upgrading `ingest/dev-schema.sql` to Elise's production schema once `#22` merges.
- Capturing live Lab 10 screenshots (`#4`, `#5`) and running the k6 load test (`#6`).
