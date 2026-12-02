---
issue: 49
title: Decommissioning plan across Prosits 1-3 with owner, dates, and billing re-check (Lab 14 Part E)
date: 2026-11-30
pr: "#88"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- Added [`docs/49-decommissioning-plan.md`](../docs/49-decommissioning-plan.md) listing all resources across AgroConnect (decommissioned), HealthConnect (decommissioned, `$0.00/day` verified), and SmartCity Accra (live `af-south-1` inventory), naming Eugene Sewor as teardown owner with a firm teardown date (Sat 12 Dec 2026), detailing `terraform destroy` + DLM snapshot cleanup, and scheduling the 1-week Cost Explorer billing re-check.
- Updated [`plans/49-l14-decommission.md`](../plans/49-l14-decommission.md), [`plans/README.md`](../plans/README.md), and [`changes/README.md`](./README.md).

## Why
Lab 14 Part E (5%) requires a complete decommissioning plan across all three Prosits with a named owner, teardown date, and follow-up billing verification so no course resources keep burning AWS credits after grading.

## How to check
```bash
python3 scripts/check_change_file.py --base origin/main --labels ""
python3 scripts/check_notes.py knowledge learnings
python3 -m unittest discover scripts/tests -v
```
- Review [`docs/49-decommissioning-plan.md`](../docs/49-decommissioning-plan.md) against live `af-south-1` resources and confirm no secrets or account IDs are included.

## AI use
- **Tool:** Antigravity
- **What it did:** Compiled the live SmartCity resource inventory from our `infra/aws/` Terraform stack and `#10` audit, and drafted `docs/49-decommissioning-plan.md`, `plans/49-l14-decommission.md`, and this change file.
- **Prompts / session summary:** Eugene directed writing the remaining reports/docs and opening the PRs to keep the team in the loop.
- **What the person checked or changed:** Eugene set the Prosit 1-3 teardown scope (excluding all non-course AWS workloads), reviewed the plan file and decommissioning schedule, and delegated drafting the runbook to Antigravity; diff approval rests with teammates.

## Decisions made
- [Destroy the stack between uses; final teardown Sat 12 Dec, billing re-check Sat 19 Dec](../decisions/49-teardown-schedule.md) (proposed)

## Not done
- Executing `terraform destroy` and the 1-week billing re-check after final grades (teardown Sat 12 Dec 2026, billing re-check Sat 19 Dec 2026; anyone with account access can run it now that the state is in S3).
