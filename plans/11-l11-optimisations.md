# Plan: Two cost optimisations with before/after (L11-B)

- **Issue:** #11
- **Owner:** Eugene (`eugene-sew`)
- **Milestone:** Lab 11
- **Status:** done

## Goal
Cut real AWS cost measurably with before/after evidence (Lab 11 Part B, 30%), grounded in our `#10` cost audit and live `af-south-1` AWS pricing.

## What gets built
- Before/after optimisation report at [`evidence/lab11/11-cost-optimisations.md`](../evidence/lab11/11-cost-optimisations.md) covering:
  1. **Delete unused:** Full post-demo teardown of Prosit 2 (HealthConnect) in `af-south-1`, verified in AWS Cost Explorer dropping daily spend from $2.96/day ($88.70/month) to $0.00/day (15–29 Nov 2026).
  2. **Right-size / architectural cut:** Replacing Managed AWS NAT Gateway ($45.83/month in `af-south-1`) with `fck-nat` on `t4g.nano` ($8.43/month) across Prosits 1–2 and SmartCity, saving $37.40/month (81.6%).
  3. **Projected right-sizing for SmartCity:** Moving EC2 compute from `t3` x86 to `t4g` ARM64 Graviton ($89.06 → $71.24/month, saving $17.82/month / 20.0%).

## Depends on
- #10

## Done when
- At least two real cost optimisations documented with honest before/after figures and trade-offs
- Pricing verified against live `af-south-1` AWS Price List API and real Cost Explorer spend

## Evidence to capture
- `evidence/lab11/11-cost-optimisations.md` citing real Cost Explorer before/after daily spend (`#10`) and live `af-south-1` On-Demand rates (29 Nov 2026).

## Not doing
- Applying live AWS infrastructure changes in this PR (SmartCity Terraform arrives in `#28`, `#29`, `#35`).
- Purchasing Savings Plans or Reserved Instances (not appropriate for a short pilot, consistent with `#12`).
