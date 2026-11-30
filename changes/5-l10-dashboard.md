---
issue: 5
title: CloudWatch Four Golden Signals dashboard and >5% 5xx error-rate alert evidence (Lab 10 Part B)
date: 2026-11-30
pr: "#86"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- Captured live CloudWatch dashboard widgets (`smartcity-dev-golden-signals`) and four SNS-wired alarms (including `smartcity-dev-error-rate-over-5pct`, `>5%` 5xx over 5 min) in [`evidence/lab10/5-dashboard-and-alarms.txt`](../evidence/lab10/5-dashboard-and-alarms.txt).
- Rendered live CloudWatch errors & healthy-targets chart at [`evidence/lab10/5-cw-errors-health.png`](../evidence/lab10/5-cw-errors-health.png) and wrote [`evidence/lab10/5-dashboard-evidence.md`](../evidence/lab10/5-dashboard-evidence.md) (including the honest gap: EC2 RAM & Postgres connection counts need the CloudWatch Agent).
- Updated [`plans/5-l10-dashboard.md`](../plans/5-l10-dashboard.md), [`plans/README.md`](../plans/README.md), and [`changes/README.md`](./README.md).

## Why
Lab 10 Part B requires one live Four Golden Signals monitoring dashboard, a working error-rate alert, and evidence captured in `evidence/lab10/`.

## How to check
```bash
# Inspect live dashboard and alarms (read-only):
AWS_PROFILE=ashesi-dev aws cloudwatch get-dashboard --region af-south-1 --dashboard-name smartcity-dev-golden-signals
AWS_PROFILE=ashesi-dev aws cloudwatch describe-alarms --region af-south-1 --alarm-name-prefix smartcity-dev

# Repo CI checks:
python3 scripts/check_change_file.py --base origin/main --labels ""
python3 scripts/check_notes.py knowledge learnings
python3 -m unittest discover scripts/tests -v
```

## AI use
- **Tool:** Antigravity
- **What it did:** Exported the live CloudWatch dashboard and alarm states, rendered the errors/health PNG chart via AWS CLI, scrubbed account IDs, and drafted `evidence/lab10/5-dashboard-evidence.md`, `plans/5-l10-dashboard.md`, and this change file.
- **Prompts / session summary:** Eugene directed capturing Lab 10 evidence from the live AWS deployment and opening the PRs.
- **What the person checked or changed:** Eugene directed deploying the CloudWatch Four Golden Signals dashboard and >5% 5xx alarm, reviewed the dashboard/plan summary, and delegated evidence capture to Antigravity; SNS email confirmation and diff review follow.

## Decisions made
- none

## Not done
- Adding a personal email address in local gitignored `infra/aws/terraform.tfvars` and confirming the SNS subscription link (requires a person).
- Merging PR #79 (which carries `infra/aws/modules/observability/`).
