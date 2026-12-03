# Plan: Cost audit since Week 1, top 3 drivers (L11-A)

- **Issue:** #10
- **Owner:** Eugene (`eugene-sew`)
- **Milestone:** Lab 11
- **Status:** done

## Goal
Audit our actual AWS spend across Prosits 1–3 since Week 1 (Lab 11 Part A, 25%), identify the top 3 cost drivers, and verify whether any unneeded course resources are still running.

## What gets built
- Read-only Cost Explorer and `af-south-1` resource audit script at [`evidence/lab11/10-audit-spend.sh`](../evidence/lab11/10-audit-spend.sh).
- Captured CLI output at [`evidence/lab11/10-cost-audit-output.txt`](../evidence/lab11/10-cost-audit-output.txt).
- Written cost audit summary with service/tag breakdowns, top 3 cost drivers, and live unused-resource verification at [`evidence/lab11/10-cost-audit.md`](../evidence/lab11/10-cost-audit.md).

## Depends on
- nothing

## Done when
- Cost breakdown by service and `Project` tag since Week 1 (1 Sep 2026) using real Cost Explorer numbers, not estimates
- Top 3 cost drivers listed and explained
- Live read-only check confirms whether any unneeded course resources remain running

## Evidence to capture
- `evidence/lab11/10-audit-spend.sh` (reproducible read-only script)
- `evidence/lab11/10-cost-audit-output.txt` (raw script output, no account IDs or secrets)
- `evidence/lab11/10-cost-audit.md` (summary table, top 3 drivers, tag-hygiene finding, teardown verification)

## Not doing
- Applying live AWS changes or cost optimisations (covered separately in `#11`).
- Modifying or auditing non-course AWS workloads.
