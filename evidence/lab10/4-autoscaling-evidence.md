# Lab 10 Part A: Auto Scaling Group & Target-Tracking Policies

- **Issue:** #4 · **Owner:** Eugene (`eugene-sew`)
- **Date verified:** 30 Nov 2026 (`af-south-1`)
- **Raw AWS CLI output:** [`4-asg-policy.txt`](./4-asg-policy.txt)
- **Terraform source:** `infra/aws/modules/api_asg/main.tf` (PR #79)

![SmartCity API ASG Scale-Out and CPU Saturation](./4-cw-asg-scaleout.png)

## Configuration (live on AWS)

- **Auto Scaling Group:** `smartcity-dev-api-asg` across two private subnets (`af-south-1a`, `af-south-1b`)
- **Capacity bounds:** `min = 1`, `desired = 2` (baseline), `max = 4` (`t4g.small`, Graviton ARM64)
- **Health check:** `ELB` (`GET /alerts` on port `8000`, 300 s grace period)
- **Target-tracking policies:**
  1. `smartcity-dev-requests-per-target` — **`ALBRequestCountPerTarget` = `500.0`** requests/min/target (primary policy for an I/O-bound API).
  2. `smartcity-dev-cpu-target` — **`ASGAverageCPUUtilization` = `70.0%`** (secondary policy for CPU-heavy forecast workloads).

## Live verification (under `#6` k6 ramp)
- During the `0 → 20 → 100 → 0` VU k6 ramp, `ALBRequestCountPerTarget` exceeded `500/min` for three consecutive minutes (`2570`, `3051`, `3044` req/min/target), putting `TargetTracking-smartcity-dev-api-asg-AlarmHigh-7ff4a0e0-...` into **`ALARM`** at `00:52:58Z`.
- AWS Auto Scaling automatically scaled `smartcity-dev-api-asg` from **2 → 4 instances** (launching `i-0656394042468eeed` in `af-south-1b` and `i-0dca7064a40f4694c` in `af-south-1a`; all 4 instances `InService | Healthy`).
- Meanwhile API CPU stayed under 17%, proving that `ALBRequestCountPerTarget` was the right primary metric for SmartCity’s I/O-bound API.
