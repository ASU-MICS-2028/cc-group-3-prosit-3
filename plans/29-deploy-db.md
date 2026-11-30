# Plan: Deploy time-series DB to AWS

- **Issue:** #29 (also provides the shared SmartCity Terraform modules for `#28`, `#4`, `#5`, `#35`)
- **Owner:** Eugene (`eugene-sew`)
- **Milestone:** Lab 12
- **Status:** done

## Goal
Provision the private TimescaleDB 2.17 (PostgreSQL 16) instance on AWS `af-south-1` per decision `#7`, along with the shared SmartCity VPC, `fck-nat`, ECR, Secrets Manager containers, ingest tier (`#28`), API ASG (`#4`, `#35`), and CloudWatch Four Golden Signals dashboard + error-rate alert (`#5`).

## What gets built
- Modular Terraform stack under [`infra/aws/`](../infra/aws/README.md):
  - `modules/network` + `modules/nat`: 3-tier VPC (`10.40.0.0/16`, 2 AZs) + `t4g.nano` `fck-nat` with Elastic IP
  - `modules/ecr` + empty Secrets Manager containers (`db-password`, `mqtt-bridge-password`)
  - `modules/timescaledb`: private `t4g.medium`, encrypted 20 GB gp3 volume (`/var/lib/timescaledb/pgdata`), daily AWS DLM EBS snapshots (7-day retention), boot schema from `ingest/dev-schema.sql` (until `#22` lands)
  - `modules/ingest`: private `t4g.micro` Mosquitto 2.0 (`1883` + `9001` WebSockets, `persistence true`, `max_queued_messages 100000`) + private `t4g.micro` running `bridge.py` (`/data` spool) and `alerts.py`
  - `modules/alb` + `modules/api_asg`: ALB with `GET /alerts` health check + API ASG (1–4 `t4g.small`, target tracking on `ALBRequestCountPerTarget = 500` and CPU `70%`)
  - `modules/observability`: CloudWatch Four Golden Signals dashboard (`smartcity-dev-golden-signals`), SNS alarm for >5% 5xx error rate over 5 min, AWS Budgets guardrail
- Step-by-step deploy & teardown runbook in [`infra/aws/README.md`](../infra/aws/README.md).

## Depends on
- #7 decision (PR #76)
- #73 container package (PR #74, merged)
- #22 real TimescaleDB schema (using `ingest/dev-schema.sql` until `#22` lands)

## Done when
- Terraform passes `terraform fmt -check` and `terraform validate` cleanly
- TimescaleDB and the SmartCity stack are live on AWS `af-south-1`, Secrets Manager populated out-of-band, and end-to-end health + sensor ingestion verified (`GET /alerts` and `GET /readings/latest` returning HTTP 200)

## Evidence to capture
- `terraform validate` and live `terraform apply` (69 resources provisioned in `af-south-1`)
- End-to-end reading verification (`aq-makola-001` + 8-device fleet) and Lab 10 evidence in PRs `#84`–`#86`

## Not doing
- Committing `terraform.tfvars`, state files, credentials, or emails.
- Hosting the AMA web dashboard (`#35` web half waits on Elise's `#23`).
