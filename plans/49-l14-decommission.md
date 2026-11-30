# Plan: Decommissioning plan with owner and date (L14-E)

- **Issue:** #49
- **Owner:** Eugene (`eugene-sew`)
- **Milestone:** Lab 14 / final
- **Status:** done

## Goal
Document a complete decommissioning plan across all three Prosits with named owner, exact teardown schedule, orphan-snapshot cleanup, and a 1-week billing verification step (Lab 14 Part E, 5%).

## What gets built
- Decommissioning plan at [`docs/49-decommissioning-plan.md`](../docs/49-decommissioning-plan.md) listing:
  - Prosit 1 (AgroConnect) and Prosit 2 (HealthConnect) — already torn down and verified `$0.00/day`.
  - Prosit 3 (SmartCity Accra) — complete live `af-south-1` resource inventory, `terraform destroy` runbook, DLM snapshot cleanup commands, immediate `0`-resource check, and 1-week Cost Explorer re-check.
  - Named owner (`Eugene Sewor`, plus `Joseph Etse` for personal GCP if provisioned) and teardown deadline (within 48 h of final grades).

## Depends on
- nothing

## Done when
- Every live resource across all three Prosits listed
- Named owner tears down within 48 h of grades; billing re-checked a week later

## Evidence to capture
- `docs/49-decommissioning-plan.md` (and post-teardown `$0.00/day` check appended after grades).

## Not doing
- Destroying the live SmartCity stack before the final presentation and grading (11 Dec 2026).
