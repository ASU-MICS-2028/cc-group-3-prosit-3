# Decommissioning Plan: Prosits 1–3 (Lab 14 Part E)

- **Issue:** #49 · **Owner responsible for teardown:** Eugene Sewor (`eugene-sew`)
- **Final submission / demo:** Fri 11 Dec 2026
- **Planned teardown window:** Within 48 hours of final grades being posted (target **13 Dec 2026** if grades post on presentation week, or within 48 h of final grade release)
- **Billing re-check date:** 7 days post-teardown (target **20 Dec 2026**) using AWS Cost Explorer (`evidence/lab11/10-audit-spend.sh` — confirm `$0.00/day` in `af-south-1` and across all course tags)

## Complete Resource Inventory Across All Three Prosits

### Prosit 1 — AgroConnect (`cc-group-3-prosit-1`)
- **Region(s):** AWS `af-south-1` (VPC `10.20.0.0/16`, EC2 ASG, ALB, RDS PostgreSQL 16, `fck-nat`, Secrets Manager, ECR) + `eu-west-1` (AWS Amplify)
- **Status as of 30 Nov 2026:** **Already decommissioned** (`0` live resources verified in `#10` read-only inventory).

### Prosit 2 — HealthConnect (`cc-group-3-prosit-2`)
- **Region(s):** AWS `af-south-1` (VPC `10.30.0.0/16`, EC2 ASG, ALB, RDS PostgreSQL 16, `fck-nat`, SNS/SQS/Lambda, DynamoDB, CloudFront/S3, Secrets Manager, ECR)
- **Status as of 30 Nov 2026:** **Already decommissioned** (torn down 13–14 Nov 2026 immediately after final presentation; verified `$0.00/day` from 15–29 Nov in `#10` and `0` leftover resources).

### Prosit 3 — SmartCity Accra (`cc-group-3-prosit-3`)
- **Region:** AWS `af-south-1`, all tagged `Project=smartcity`, `ManagedBy=terraform`, `Team=highlanders` (VPC `10.40.0.0/16`):

| Resource group | Exact live resources | Monthly rate (est.) | Teardown method |
| --- | --- | --- | --- |
| Compute — API ASG | `smartcity-dev-api-asg` (1–4 × `t4g.small`) + launch template + scaling policies | ~$31.68 (at 2) | `terraform destroy` |
| Compute — TimescaleDB | `smartcity-dev-timescaledb` (`t4g.medium`) + encrypted 20 GB gp3 data EBS + daily DLM snapshot policy | ~$35.00 | `terraform destroy` + delete any DLM EBS snapshots |
| Compute — Ingest | `smartcity-dev-mosquitto` (`t4g.micro`) + `smartcity-dev-bridge-alerts` (`t4g.micro`) | ~$16.50 | `terraform destroy` |
| Network & NAT | VPC `10.40.0.0/16`, 6 subnets, IGW, `smartcity-dev-fck-nat` (`t4g.nano`) + 1 Elastic IP | ~$8.29 | `terraform destroy` |
| Load Balancing | `smartcity-dev-alb` + target group `smartcity-dev-tg` + listener | ~$23.09 | `terraform destroy` |
| Registry & Secrets | ECR `smartcity-dev-app` (`force_delete = true`) + 2 Secrets Manager secrets (`recovery_window_in_days = 0`) | ~$0.85 | `terraform destroy` |
| Observability | CloudWatch dashboard `smartcity-dev-golden-signals`, 4 alarms, 3 log groups, SNS topic `smartcity-dev-alarms`, AWS Budget `smartcity-dev-monthly-budget` | ~$1.00 | `terraform destroy` |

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
