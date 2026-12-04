# AWS Cost Audit: Week 1 to 29 Nov 2026 (Lab 11 Part A)

- **Issue:** #10 · **Owner:** Eugene (`eugene-sew`)
- **Date run:** 29 Nov 2026
- **Script:** [`10-audit-spend.sh`](./10-audit-spend.sh) · **Raw output:** [`10-cost-audit-output.txt`](./10-cost-audit-output.txt)
- **Scope:** Real AWS Cost Explorer `UnblendedCost` (gross resource burn, excluding educational Credits/Refunds) for ICS 534 course workloads (`af-south-1` plus course-tagged resources `agroconnect`, `healthconnect`, `HealthConnect`, `hc-lab6`, `smartcity`) from 1 Sep 2026 to 29 Nov 2026.

## Total course spend by service (Sep–Nov 2026)

| Rank | AWS Service | Sep 2026 | Oct 2026 | Nov 2026 (MTD) | Total (USD) | Share |
|---:|---|---:|---:|---:|---:|---:|
| **1** | **Amazon EC2 – Compute** | $4.43 | $32.39 | $14.27 | **$51.10** | **43.6%** |
| **2** | **Amazon Elastic Load Balancing** | $0.00 | $14.80 | $9.22 | **$24.01** | **20.5%** |
| **3** | **Amazon RDS** | $0.00 | $11.63 | $7.90 | **$19.53** | **16.7%** |
| 4 | Amazon VPC (Public IPv4 / routing) | $1.63 | $8.95 | $4.61 | $15.19 | 13.0% |
| 5 | EC2 – Other (EBS, data transfer) | $0.38 | $3.98 | $1.40 | $5.76 | 4.9% |
| 6 | AWS Secrets Manager | $0.00 | $0.81 | $0.39 | $1.20 | 1.0% |
| 7 | AWS Amplify (`eu-west-1`, Prosit 1) | $0.00 | $0.41 | $0.00 | $0.41 | 0.3% |
| 8 | AWS KMS & Amazon ECR | $0.00 | $0.01 | $0.08 | $0.09 | 0.1% |
| | **Total** | **$6.45** | **$72.97** | **$37.86** | **$117.28** | **100%** |

*(Monthly totals round to $117.28; all course charges were offset by AWS educational credits at the account level.)*

## Top 3 cost drivers (80.7% of total spend)

1. **Amazon EC2 – Compute ($51.10 · 43.6%):** Always-on `t3.micro` Auto Scaling instances for AgroConnect (1–3 instances) and HealthConnect (2–4 instances), plus the `t4g.nano` `fck-nat` instance and HealthConnect's signalling server (`call-hc`). Running 24/7 during quiet overnight/off-demo hours drove the largest bill.
2. **Amazon Elastic Load Balancing ($24.01 · 20.5%):** Always-on Application Load Balancers (~$0.025/hr in `af-south-1` plus LCU) for Prosits 1 and 2. Because ALB charges are mostly fixed per hour, the balancer costs nearly the same at 0 req/s as during load tests.
3. **Amazon RDS ($19.53 · 16.7%):** Single-AZ `db.t4g.micro` PostgreSQL 16 instances running continuously across AgroConnect and HealthConnect.

**Notable #4 driver ($15.19 · 13.0% — Amazon VPC):** Primarily hourly AWS Public IPv4 address charges ($0.005/hr per public IP on ALB, NAT, and EC2). This directly confirms one of the missing items flagged in [`12-budget-model.md`](./12-budget-model.md) (*"Public IPv4 addresses — to confirm with Eugene"*).

## Spend by `Project` tag (and tag-hygiene gap)

| `Project` tag | Total (USD) | Notes |
|---|---:|---|
| *(untagged `Project$` in `af-south-1`)* | $58.85 | Early Sep/Oct spend before the `Project` cost-allocation tag was activated (AWS does not backfill historical rows), plus untagged VPC/IPv4/ELB line items |
| `healthconnect` | $43.72 | Prosit 2 main tagged resources (Oct–Nov) |
| `agroconnect` | $13.40 | Prosit 1 tagged resources (Oct, incl. $0.41 Amplify in `eu-west-1`) |
| `hc-lab6` | $1.23 | Lab 6 experiment (`us-east-1`, Oct) |
| `HealthConnect` | $0.08 | Case-sensitivity mismatch with `healthconnect` |

**Action for SmartCity (`#28`, `#29`, `#35`):** Apply one consistent tag, `Project=smartcity` (capital P, matching Prosits 1–2 and `default_tags` in #79), on every resource and activate `Project` as a cost-allocation tag. AWS tag keys are case-sensitive, so `project` and `Project` would split the bill before deploying so 100% of SmartCity spend is attributable.

## Resources still running but unneeded (checked 29 Nov 2026)

A read-only inventory of `af-south-1` (the live-resource section of [`10-audit-spend.sh`](./10-audit-spend.sh); other regions weren't checked by the script) confirms **0 unneeded course resources remain running**:
- **0** EC2 instances, **0** RDS instances, **0** Load Balancers, **0** NAT Gateways, **0** Elastic IPs, **0** EBS volumes, **0** Auto Scaling Groups.
- **0** orphaned manual RDS/EBS snapshots, **0** ECR repositories, **0** Secrets Manager secrets, **0** CloudWatch log groups/alarms, **0** non-default VPCs.
- Daily `af-south-1` Cost Explorer data confirms HealthConnect burned **$2.92–$3.06/day** from 1–12 Nov (through final presentation), dropped to **$2.33** on 13 Nov and **$0.07** on 14 Nov during teardown, and has been **$0.00/day every day from 15 Nov through 29 Nov**.

## Next steps (feeding `#11` and SmartCity AWS deployment)

- Use this baseline in `#11` (two real cost optimisations with before/after evidence) and update the excluded-items table of `#12` with actual VPC/IPv4 and `fck-nat` costs.
- When deploying SmartCity (`#28`, `#29`, `#35`), keep `fck-nat` (`t4g.nano`) instead of a managed NAT Gateway, prefer Graviton (`t4g`) where supported, and schedule off-hours scale-down / teardown after demos (`#49`).
