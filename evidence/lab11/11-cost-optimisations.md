# AWS Cost Optimisations: Before & After (Lab 11 Part B)

- **Issue:** #11 · **Owner:** Eugene (`eugene-sew`)
- **Date:** 29 Nov 2026
- **Region & pricing source:** AWS `af-south-1` (Cape Town); actual spend from AWS Cost Explorer (`#10`, gross `UnblendedCost` before credits) and On-Demand Linux rates queried via the AWS Price List API on 29 Nov 2026.

## Summary of optimisations

| # | Optimisation | Category | Before | After | Monthly saving | Status |
|---:|---|---|---:|---:|---:|---|
| **1** | Tear down Prosit 2 (HealthConnect) immediately after final presentation | Delete unused | $2.96/day ($88.70/mo) | $0.00/day ($0.00/mo) | **$88.70/mo (100%)** | **Applied & measured** (Cost Explorer, 1–29 Nov) |
| **2** | Replace Managed AWS NAT Gateway with `fck-nat` on `t4g.nano` | Right-size / architecture | $45.83/mo | $8.43/mo | **$37.40/mo (81.6%)** | **Applied** in Prosits 1–2 and SmartCity; **saving estimated** from the price list, not measured on a bill |
| **3** | *(Planned for SmartCity)* Use ARM64 Graviton (`t4g`) instead of x86 (`t3`) for broker, API, and DB | Right-size | $89.06/mo compute | $71.24/mo compute | **$17.82/mo (20.0%)** | **Projected** (for `#28`, `#29`, `#35`) |

---

## Optimisation 1: Post-demo teardown of unused Prosit 2 stack (Delete unused)

- **Problem:** Our `#10` cost audit showed always-on compute, ALB, and RDS accounted for 80.7% of total course spend. Leaving HealthConnect running after the 12 Nov final presentation would have burned ~$89/month of course credits with zero active users.
- **Action applied:** Executed a complete `terraform destroy` across the HealthConnect stack in `af-south-1` on 13–14 Nov 2026, including EC2 ASG instances, RDS PostgreSQL, ALB, `fck-nat`, ECR repos, Secrets Manager entries, CloudWatch alarms/logs, and VPC resources.
- **Measured before / after (AWS Cost Explorer, `af-south-1`, daily gross `UnblendedCost`):**
  - **Before (1–12 Nov 2026, 12 days live):** $2.92–$3.06/day ($35.48 total; average **$2.96/day** ≈ **$88.70/30-day month**).
  - **Teardown transition (13–14 Nov 2026):** $2.33 on 13 Nov → $0.07 on 14 Nov.
  - **After (15–29 Nov 2026, 15 consecutive days):** **$0.00/day** every day.
  - **Resource verification (29 Nov 2026):** Read-only `af-south-1` audit confirmed **0** running/stopped EC2 instances, **0** RDS instances, **0** load balancers, **0** Elastic IPs, **0** EBS volumes, and **0** orphaned manual snapshots.
- **Trade-off:** None for a completed prosit; the full stack remains reproducible from Terraform in `cc-group-3-prosit-2` whenever needed.

---

## Optimisation 2: Replace Managed NAT Gateway with `fck-nat` (`t4g.nano`)

- **Problem:** Private application subnets need outbound internet access to pull container images from ECR, install security updates, and query OpenAQ (`#19`). In `af-south-1`, a single Managed AWS NAT Gateway costs **$0.0570/hr** ($41.61/month at 730 h) plus **$0.0570/GB** processed plus **$0.005/hr** ($3.65/month) for its public IPv4 Elastic IP.
- **Action applied:** Deployed a single `t4g.nano` EC2 instance running `fck-nat` (Terraform `modules/nat`, used in AgroConnect and HealthConnect and carried forward into SmartCity `infra/aws/`).
- **Estimated before / after** (`af-south-1` AWS Price List API, checked again 2 Dec 2026, 730 h/month, 10 GB/month egress). We never ran a managed NAT Gateway, so there is no bill to compare: this is a price-list estimate, unlike Optimisation 1, which is measured in Cost Explorer.

| Line item | Before: Managed NAT Gateway | After: `fck-nat` (`t4g.nano`) |
|---|---:|---:|
| Hourly compute / gateway | $41.61 ($0.0570/hr) | $3.94 ($0.0054/hr) |
| Data processing (10 GB) | $0.57 ($0.0570/GB) | $0.00 (included) |
| Root volume (8 GB gp3, $0.1047/GB-month) | $0.00 | $0.84 |
| Public IPv4 (1 EIP) | $3.65 ($0.0050/hr) | $3.65 ($0.0050/hr) |
| **Monthly total** | **$45.83** | **$8.43** |
| **Net saving** | | **$37.40/month (81.6%)** |

- **Trade-off (stated honestly):** A single `t4g.nano` NAT instance is a single point of failure with lower peak bandwidth than a managed NAT Gateway (also recorded in [`docs/architecture.md`](../../docs/architecture.md)). For a student/pilot deployment on a tight budget, an estimated $37.40/month saving is worthwhile; production AMA rollout should upgrade to redundant NAT across two AZs.

---

## Optimisation 3 (Projected for SmartCity): ARM64 Graviton (`t4g`) right-sizing

All three SmartCity container images (`smartcity:local` Python 3.12 slim, `eclipse-mosquitto:2.0.20`, and `timescale/timescaledb:2.17.2-pg16`) support `linux/arm64` natively. Comparing `af-south-1` On-Demand rates (AWS Price List API, 29 Nov 2026, 730 h/month) against the x86 `t3` sizes in [`12-budget-model.md`](./12-budget-model.md):

| Tier | Baseline (`t3` x86) | Optimised (`t4g` Graviton) | Monthly saving |
|---|---:|---:|---:|
| Broker (`1× micro`) | `t3.micro` $0.0136/hr → $9.93 | `t4g.micro` $0.0108/hr → $7.88 | $2.05 (20.6%) |
| API ASG (`2× small`) | `2× t3.small` $0.0271/hr → $39.57 | `2× t4g.small` $0.0217/hr → $31.68 | $7.89 (19.9%) |
| TimescaleDB (`1× medium`) | `t3.medium` $0.0542/hr → $39.57 | `t4g.medium` $0.0434/hr → $31.68 | $7.89 (19.9%) |
| **Compute total** | **$89.06/month** | **$71.24/month** | **$17.82/month (20.0%)** |

Combined with `fck-nat` (Optimisation 2) and post-demo teardown (`#49`), this keeps SmartCity well within the team's remaining AWS credits.
