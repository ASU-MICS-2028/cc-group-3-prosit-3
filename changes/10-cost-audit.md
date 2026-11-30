---
issue: 10
title: AWS cost audit since Week 1 and top 3 cost drivers (Lab 11 Part A)
date: 2026-11-29
pr: "#77"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- Added [`evidence/lab11/10-audit-spend.sh`](../evidence/lab11/10-audit-spend.sh), a reproducible read-only AWS Cost Explorer and `af-south-1` resource inventory script scoped to ICS 534 course workloads.
- Captured real Cost Explorer output (1 Sep – 29 Nov 2026) in [`evidence/lab11/10-cost-audit-output.txt`](../evidence/lab11/10-cost-audit-output.txt).
- Added [`evidence/lab11/10-cost-audit.md`](../evidence/lab11/10-cost-audit.md) breaking down $117.28 gross course spend by service and `Project` tag, highlighting the top 3 drivers (EC2 Compute 43.6%, ELB 20.5%, RDS 16.7%; plus VPC/IPv4 13.0%), flagging the tag-hygiene gap, and verifying 0 leftover course resources in `af-south-1` ($0.00/day since 15 Nov).
- Filled [`plans/10-l11-cost-audit.md`](../plans/10-l11-cost-audit.md) and updated [`plans/README.md`](../plans/README.md) and [`changes/README.md`](./README.md).

## Why
Lab 11 Part A requires a real spend audit across Prosits 1–3 before designing cost optimisations (`#11`) and deploying SmartCity to AWS (`#28`, `#29`, `#35`).

## How to check
```bash
# Re-run the read-only audit (requires AWS credentials with ce:GetCostAndUsage and read-only EC2/RDS/ELB/etc.):
AWS_PROFILE=ashesi-dev bash evidence/lab11/10-audit-spend.sh

# Repo CI checks:
python3 scripts/check_change_file.py --base origin/main --labels ""
python3 scripts/check_notes.py knowledge learnings
python3 -m unittest discover scripts/tests -v
```
- Confirm [`evidence/lab11/10-cost-audit-output.txt`](../evidence/lab11/10-cost-audit-output.txt) contains no account IDs, secrets, or personal data, and matches the numbers in [`evidence/lab11/10-cost-audit.md`](../evidence/lab11/10-cost-audit.md).

## AI use
- **Tool:** Antigravity
- **What it did:** Wrote and ran the read-only Cost Explorer / `af-south-1` resource check script (`evidence/lab11/10-audit-spend.sh`), captured its output, and drafted `evidence/lab11/10-cost-audit.md`, `plans/10-l11-cost-audit.md`, and this change file.
- **Prompts / session summary:** Eugene approved proceeding with the evening plan (PR #74, `#7`, `#10` read-only AWS cost audit while strictly excluding non-course workloads).
- **What the person checked or changed:** Eugene directed the read-only Cost Explorer audit on ashesi-dev, explicitly enforced excluding all non-course AWS workloads, reviewed the spend totals and top-3 drivers summary, and delegated script execution and write-up to Antigravity.

## Decisions made
- none

## Not done
- Implementing and documenting two cost optimisations with before/after evidence (`#11`).
- Activating the lowercase `project` cost-allocation tag in AWS Billing Console before SmartCity deployment.
