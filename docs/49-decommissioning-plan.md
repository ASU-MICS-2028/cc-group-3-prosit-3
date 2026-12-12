# Decommissioning Plan: Prosits 1–3 (Lab 14 Part E)

- **Issue:** #49 · **Owner responsible for teardown:** Eugene Sewor (`eugene-sew`)
- **Final presentation / demo:** expected Mon 14 – Wed 16 Dec 2026 (date to be confirmed by the lecturer; first planned as Fri 11 Dec)
- **Teardown date:** **Sat 19 Dec 2026**, after the final presentation (moved from 12 Dec in #122).
- **Current state (2 Dec 2026):** the SmartCity stack was already destroyed on 1 Dec to stop the ~$5/day spend; it is re-applied once for the demo (target Wed 9 Dec) and destroyed again on Sat 19 Dec.
- **Billing re-check date:** **Sat 26 Dec 2026**, 7 days after teardown, using AWS Cost Explorer (`evidence/lab11/10-audit-spend.sh` — confirm `$0.00/day` in `af-south-1` and across all course tags)

## Complete Resource Inventory Across All Three Prosits

### Prosit 1 — AgroConnect (`cc-group-3-prosit-1`)
- **Region(s), checked against the account on 2 Dec 2026:**
  - `af-south-1`: the main stack (VPC `10.20.0.0/16`, EC2 ASG, ALB, RDS PostgreSQL 16, `fck-nat`, Secrets Manager, ECR) and its Terraform state bucket.
  - `eu-west-1`: the PWA on AWS Amplify (Amplify isn't offered in `af-south-1`).
  - `eu-north-1`: an early test VM and two VPCs from the first weeks.
- **Status:** **Already decommissioned.** The last leftovers (the stopped `eu-north-1` VM, its two VPCs and the state bucket) were deleted on 13 Nov 2026, with the `api`/`app` DNS records. `af-south-1` and `eu-north-1` have no AgroConnect resources left, and the AgroConnect Amplify app is gone (the one Amplify app left in `eu-west-1` belongs to a non-course project).

### Prosit 2 — HealthConnect (`cc-group-3-prosit-2`)
- **Region(s):** AWS `af-south-1` (VPC `10.30.0.0/16`, EC2 ASG, ALB, RDS PostgreSQL 16, `fck-nat`, SNS/SQS/Lambda, DynamoDB, CloudFront/S3, Secrets Manager, ECR)
- **Status as of 30 Nov 2026:** **Already decommissioned** (torn down 13–14 Nov 2026 immediately after final presentation with `terraform destroy`, plus the hand-made KMS key, secret and state bucket, and its `*-hc` DNS records; verified `$0.00/day` from 15–29 Nov in `#10` and `0` leftover resources).

### Prosit 3 — SmartCity Accra (`cc-group-3-prosit-3`)
- **Region:** AWS `af-south-1`, all tagged `Project=smartcity`, `ManagedBy=terraform`, `Team=highlanders` (VPC `10.40.0.0/16`):

| Resource group | Exact live resources | Monthly rate (est.) | Teardown method |
| --- | --- | --- | --- |
| Compute — API ASG | `smartcity-dev-api-asg` (1–4 × `t4g.small`, 2 by default) + launch template + scaling policies + 16 GB root volumes | ~$35.03 (at 2) | `terraform destroy` |
| Compute — TimescaleDB | `smartcity-dev-timescaledb` (`t4g.medium`) + 16 GB root and encrypted 20 GB gp3 data EBS + daily DLM snapshot policy | ~$35.45 | `terraform destroy` + delete any DLM EBS snapshots |
| Compute — Ingest | `smartcity-dev-mosquitto` (`t4g.micro`) + `smartcity-dev-bridge-alerts` (`t4g.micro`) + root volumes | ~$18.70 | `terraform destroy` |
| Network & NAT | VPC `10.40.0.0/16`, 6 subnets, IGW, `smartcity-dev-fck-nat` (`t4g.nano`) | ~$4.78 | `terraform destroy` |
| Public IPv4 addresses | NAT Elastic IP + the ALB's 2 public addresses ($0.005/h each) | ~$10.95 | `terraform destroy` |
| Load Balancing | `smartcity-dev-alb` + target group `smartcity-dev-tg` + listener | ~$23.09 | `terraform destroy` |
| Data egress | Traffic out to the internet ($0.154/GB): ~125 GB/month at pilot usage, close to $0 for a demo | up to ~$19.25 | stops with the stack |
| Registry & Secrets | ECR `smartcity-dev-app` (`force_delete = true`) + 2 Secrets Manager secrets (`recovery_window_in_days = 0`) | ~$0.85 | `terraform destroy` |
| Observability | CloudWatch dashboard `smartcity-dev-golden-signals`, 4 alarms, 3 log groups, SNS topic `smartcity-dev-alarms`, AWS Budget `smartcity-dev-monthly-budget` | ~$3.40 | `terraform destroy` |
| **Total while running** | itemised in `infra/aws/README.md` ("Cost vs the budget") | **~$151/month (~$5/day)** | |

**Who can run it:** Terraform state is in S3 (`smartcity-tfstate-315224414532`, with locking; #79), so anyone on the team with account access can run the teardown if Eugene can't. The state bucket is kept until the billing re-check, then deleted (step 5).

*(If Joseph's separate personal GCP rebuild `#16` is provisioned, Joseph Etse owns tearing down that GCP project on the same 48-hour post-grade schedule.)*

## Exact Teardown Runbook (Eugene)

1. **Destroy all Terraform-managed SmartCity resources:**
   ```bash
   cd infra/aws
   export AWS_PROFILE=ashesi-dev
   terraform destroy
   ```
2. **Delete any AWS DLM-created EBS snapshots left behind** (DLM snapshots created after `apply` are not tracked in Terraform state):
   ```bash
   # List SmartCity snapshots (verify tags before deleting):
   aws ec2 describe-snapshots --region af-south-1 --owner-ids self \
     --filters "Name=tag:Project,Values=smartcity" \
     --query 'Snapshots[*].[SnapshotId,StartTime,VolumeSize]' --output table
   # Delete each confirmed smartcity snapshot ID:
   # aws ec2 delete-snapshot --region af-south-1 --snapshot-id <snap-id>
   ```
3. **Verify zero leftover course resources in `af-south-1` immediately after teardown:**
   ```bash
   AWS_PROFILE=ashesi-dev bash evidence/lab11/10-audit-spend.sh
   ```
   Confirm every resource counter in `af-south-1` prints `0`.
4. **One-week billing re-check (7 days after teardown):**
   Re-run the Cost Explorer daily spend check for `af-south-1` and confirm `$0.00/day` for 5+ consecutive days. Record the confirmation in this issue before closing out the semester.
5. **Delete the state bucket** once the re-check is clean (state empty, nothing left to manage):
   ```bash
   aws s3api list-object-versions --bucket smartcity-tfstate-315224414532   # check it holds only SmartCity state
   # then empty all versions and delete the bucket from the S3 console (Empty, then Delete)
   ```
