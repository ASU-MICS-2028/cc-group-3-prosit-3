---
issue: 11
title: Two AWS cost optimisations with before/after evidence (Lab 11 Part B)
date: 2026-11-29
pr: "#78"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- Added [`evidence/lab11/11-cost-optimisations.md`](../evidence/lab11/11-cost-optimisations.md) documenting two applied cost optimisations: one measured before/after in Cost Explorer, one estimated from the price list (HealthConnect post-demo teardown cutting $2.96/day → $0.00/day in Cost Explorer; `fck-nat` `t4g.nano` replacing Managed NAT Gateway to save $37.40/month / 81.6% in `af-south-1`), plus projected Graviton `t4g` right-sizing for SmartCity ($17.82/month / 20.0% compute savings).
- Filled [`plans/11-l11-optimisations.md`](../plans/11-l11-optimisations.md) and updated [`plans/README.md`](../plans/README.md) and [`changes/README.md`](./README.md).

## Why
Lab 11 Part B requires at least two measurable cost optimisations with before/after figures and honest trade-offs grounded in Part A (`#10`).

## How to check
```bash
# Repo CI checks:
python3 scripts/check_change_file.py --base origin/main --labels ""
python3 scripts/check_notes.py knowledge learnings
python3 -m unittest discover scripts/tests -v
```
- Cross-check the `af-south-1` On-Demand hourly prices in [`evidence/lab11/11-cost-optimisations.md`](../evidence/lab11/11-cost-optimisations.md) against the AWS Price List API (`aws pricing get-products --region us-east-1 --service-code AmazonEC2 ...`) and Cost Explorer daily spend from `#10`.

## AI use
- **Tool:** Antigravity
- **What it did:** Queried live `af-south-1` On-Demand prices via the AWS Price List API (read-only), cross-referenced the `#10` Cost Explorer daily spend, and drafted `evidence/lab11/11-cost-optimisations.md`, `plans/11-l11-optimisations.md`, and this change file.
- **Prompts / session summary:** Eugene approved proceeding with `#11` (two cost optimisations with before/after) right after `#10`.
- **What the person checked or changed:** Eugene authorized the Lab 11 Part B write-up grounded in his HealthConnect teardown and fck-nat architecture, reviewed the plan and before/after savings summary, and delegated live AWS Price List checks and drafting to Antigravity.

## Decisions made
- none

## Not done
- Applying the projected Graviton `t4g` right-sizing in SmartCity Terraform (`#28`, `#29`, `#35`).
