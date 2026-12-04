# Plan: Auto Scaling Group with target-tracking policy (L10-A)

- **Issue:** #4
- **Owner:** Eugene (`eugene-sew`)
- **Milestone:** Lab 10
- **Status:** done

## Goal
Configure metric-based auto-scaling for the SmartCity API service (Lab 10 Part A, 25%) and verify it scales out under load.

## What gets built
- `smartcity-dev-api-asg` (`min=1`, `desired=2`, `max=4`, `t4g.small` across `af-south-1a`/`af-south-1b`, ELB health check on `GET /alerts`) with two target-tracking policies (`ALBRequestCountPerTarget = 500` and `ASGAverageCPUUtilization = 70%`) via Terraform in `infra/aws/modules/api_asg/` (PR #79).
- Live policy & scale-out evidence in [`evidence/lab10/4-asg-policy.txt`](../evidence/lab10/4-asg-policy.txt), [`evidence/lab10/4-cw-asg-scaleout.png`](../evidence/lab10/4-cw-asg-scaleout.png), and [`evidence/lab10/4-autoscaling-evidence.md`](../evidence/lab10/4-autoscaling-evidence.md).

## Depends on
- nothing

## Done when
- ASG with min/max/target set (1–4, `ALBRequestCountPerTarget = 500` + CPU 70%) deployed live on AWS
- Policy config and CloudWatch scale-out chart captured in `evidence/lab10/`

## Evidence to capture
- `evidence/lab10/4-asg-policy.txt`
- `evidence/lab10/4-cw-asg-scaleout.png`
- `evidence/lab10/4-autoscaling-evidence.md`

## Not doing
- Predictive scaling or scheduled night-time scale-down (noted as a future cost optimisation in `#11`).
