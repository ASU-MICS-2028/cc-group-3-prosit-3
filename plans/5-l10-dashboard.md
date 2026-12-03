# Plan: Dashboard with four golden signals and error-rate alert (L10-B)

- **Issue:** #5
- **Owner:** Eugene (`eugene-sew`)
- **Milestone:** Lab 10
- **Status:** done

## Goal
Build a CloudWatch monitoring dashboard covering all four golden signals and a working error-rate alert (Lab 10 Part B, 30%).

## What gets built
- CloudWatch dashboard `smartcity-dev-golden-signals` (latency avg+p95, traffic req/min & req/s, 4xx/5xx error rate %, and ASG/DB/broker/bridge/NAT saturation) plus four SNS alarms including `smartcity-dev-error-rate-over-5pct` (>5% 5xx over 5 min) via `infra/aws/modules/observability/` (PR #79).
- Live evidence in [`evidence/lab10/5-dashboard-and-alarms.txt`](../evidence/lab10/5-dashboard-and-alarms.txt), [`evidence/lab10/5-cw-errors-health.png`](../evidence/lab10/5-cw-errors-health.png), and [`evidence/lab10/5-dashboard-evidence.md`](../evidence/lab10/5-dashboard-evidence.md).

## Depends on
- nothing

## Done when
- Dashboard shows latency (avg, p95), traffic (req/s), errors (4xx/5xx rate), and saturation (CPU, ASG capacity, DB/broker/NAT CPU)
- Error-rate > 5% for 5 min alarm is live on CloudWatch + SNS
- Evidence captured in `evidence/lab10/`, honestly noting the remaining DB memory/connections visibility gap

## Evidence to capture
- `evidence/lab10/5-dashboard-and-alarms.txt`
- `evidence/lab10/5-cw-errors-health.png`
- `evidence/lab10/5-dashboard-evidence.md`

## Not doing
- Committing personal email addresses into git (`alarm_email_addresses` stays in gitignored `terraform.tfvars`).
- Installing the CloudWatch Agent for RAM / Postgres connection counts (documented honestly as the next observability step).
