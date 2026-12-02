---
issue: 29
title: SmartCity AWS Terraform stack (VPC, TimescaleDB, ingest, API ASG, CloudWatch golden signals)
date: 2026-11-30
pr: "#79"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- Built and deployed the complete modular Terraform stack in [`infra/aws/`](../infra/aws/README.md) in `af-south-1` (`Project=smartcity`, Graviton `t4g` ARM64 by default per `#11`):
  - `modules/network` + `modules/nat`: 3-tier VPC (`10.40.0.0/16`, non-overlapping with AgroConnect/HealthConnect) and `t4g.nano` `fck-nat` with Elastic IP.
  - `modules/ecr` + Secrets Manager empty containers (`smartcity-dev-db-password`, `smartcity-dev-mqtt-bridge-password`).
  - `modules/timescaledb` (`#29`): private `t4g.medium` running `timescale/timescaledb:2.17.2-pg16` on an encrypted 20 GB gp3 volume (`/var/lib/timescaledb/pgdata` subdirectory to avoid ext4 `lost+found`), daily AWS DLM snapshots (7-day retention), NAT-readiness wait on boot, and `ingest/dev-schema.sql` bootstrap.
  - `modules/ingest` (`#28`): private `t4g.micro` Mosquitto 2.0 (`1883` + `9001` WebSockets, `persistence true`, `max_queued_messages 100000`, NAT-readiness wait) and private `t4g.micro` running `bridge.py` (with `/data` spool) and `alerts.py`.
  - `modules/alb` + `modules/api_asg` (`#4`, `#35`): public ALB (`GET /alerts` health check, optional ACM HTTPS) and API ASG (`t4g.small`, min 1 / desired 2 / max 4, target-tracking on `ALBRequestCountPerTarget = 500` and CPU `70%`).
  - `modules/observability` (`#5`): CloudWatch Four Golden Signals dashboard (`smartcity-dev-golden-signals`), SNS alarm when 5xx error rate > 5% over 5 minutes, p95 latency / unhealthy host / NAT alarms, and AWS Budgets guardrail.
- Updated [`infra/aws/README.md`](../infra/aws/README.md) with the deploy and teardown runbook, filled [`plans/29-deploy-db.md`](../plans/29-deploy-db.md), and indexed this change file.
- Verified live on AWS `af-south-1`: pushed `linux/arm64` `smartcity-dev-app:latest` to ECR, populated Secrets Manager out-of-band (never printed), applied all 69 resources, seeded 8 Accra devices through Mosquitto → Bridge → TimescaleDB, verified HTTP 200 on `/readings/latest`, `/alerts`, `/open-data/air_quality`, and `/settings/season`, and verified 2 → 4 ASG scale-out under `#6`.

## Why
Unblocks deploying SmartCity onto AWS (`#29`, `#28`, `#35`) and provisions the Auto Scaling Group (`#4`) and CloudWatch Four Golden Signals dashboard + error-rate alert (`#5`) cleanly from reusable Terraform modules.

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
- **What it did:** Adapted Eugene's HealthConnect Terraform patterns into `infra/aws/` modules matching SmartCity's `#73`, `#80`, and `#81` contracts, validated with `terraform validate` / `plan`, and — upon Eugene's explicit go-ahead — applied the stack on `ashesi-dev`, fixed real-AWS boot issues (`pgdata` dir, `fck-nat` EIP, case-insensitive IAM tag deduplication, NAT-readiness wait), and ran end-to-end live verification.
- **Prompts / session summary:** Eugene directed scaffolding `infra/aws/`, authorized live deployment on `ashesi-dev` while strictly excluding non-course workloads, and directed finalizing all PR metadata.
- **What the person checked or changed:** Eugene directed the AWS deployment, enforced excluding non-course workloads, inspected the Terraform and README files in the workspace, and delegated live apply and verification to Antigravity; final diff review rests with the approving teammate.

## Decisions made
- [Keep the stack as built (≈ $151/month) and keep Terraform state in S3](../decisions/29-smartcity-cost-and-shared-state.md) (proposed)
- Implements `#7`, `#11`, `#13`, `#73`, `#80`, `#81`

## Review fixes (Joseph, 30 Nov)
- Budget alert filter: the double-dollar form was a Terraform escape, so the filter was literal text and matched nothing. Now `format("user:Project$%s", var.project)`; `terraform plan` shows `user:Project$smartcity`.
- Cost vs budget: itemised in `infra/aws/README.md` (≈ $151 vs $137.39). Chose to keep the stack and update the budget; the budget model and architecture doc now note the deployed figure. Cheapest cut if needed: `api_desired_capacity = 1`.
- State: S3 backend with native locking (`smartcity-tfstate-315224414532`, versioned, encrypted, private, HTTPS-only). The local state was empty after the 1 Dec destroy, so nothing was lost in the move.

## Not done
- Upgrading `ingest/dev-schema.sql` to Elise's production hypertables/rollups once `#22` merges.
- Adding ACM HTTPS + `ADMIN_TOKEN` + hosting Elise's AMA web dashboard (`#35`, waiting on `#23`).
- Adding TLS on MQTT `8883` and `wss://` on `9001` before external field/browser exposure (`#28`).
- Subscribing a real email in local gitignored `terraform.tfvars` (`alarm_email_addresses`) to confirm SNS alert delivery.
- Follow-ups from review: security group rule and `wss://` for dashboard WebSockets on 9001 (decision 80); TLS on 8883 (open in the SG but no certificate yet); use `ingest/mosquitto/mosquitto.conf` from the repo instead of the inline broker config; move TimescaleDB into the data subnets; pin the image tag instead of `latest`; an evidence file for the next apply (resource count and the devices).
