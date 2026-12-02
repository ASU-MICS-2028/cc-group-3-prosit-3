# Lab 10 Part A: Auto Scaling Group & Target-Tracking Policies

- **Issue:** #4 · **Owner:** Eugene (`eugene-sew`)
- **Date verified:** 30 Nov 2026 (`af-south-1`)
- **Raw AWS CLI output:** [`4-asg-policy.txt`](./4-asg-policy.txt) (ASG, policies and alarms) · [`4-asg-scaling-activities.txt`](./4-asg-scaling-activities.txt) (`describe-scaling-activities`: every launch and termination)
- **Terraform source:** `infra/aws/modules/api_asg/main.tf` (PR #79)

![SmartCity API ASG Scale-Out and CPU Saturation](./4-cw-asg-scaleout.png)

## Configuration (live on AWS)

- **Auto Scaling Group:** `smartcity-dev-api-asg` across two private subnets (`af-south-1a`, `af-south-1b`)
- **Capacity bounds:** `min = 1`, `desired = 2` (baseline), `max = 4` (`t4g.small`, Graviton ARM64)
- **Health check:** `ELB` (`GET /alerts` on port `8000`, 300 s grace period)
- **Target-tracking policies:**
  1. `smartcity-dev-requests-per-target` — **`ALBRequestCountPerTarget` = `500.0`** requests/min/target (primary policy for an I/O-bound API).
  2. `smartcity-dev-cpu-target` — **`ASGAverageCPUUtilization` = `70.0%`** (secondary policy for CPU-heavy forecast workloads).

## Live verification (under the `#6` k6 ramp)

Timeline from [`4-asg-scaling-activities.txt`](./4-asg-scaling-activities.txt) (30 Nov 2026, UTC):

| Time | What happened |
|---|---|
| 00:32:28 | ASG created by Terraform at desired capacity 2 |
| 00:46:35 – 00:51:05 | k6 ramp (0 → 20 → 100 → 0 VUs) |
| 00:47 – 00:49 | `ALBRequestCountPerTarget` at 2,570 / 3,051 / 3,044 req/min/target, above the 500 target three minutes running |
| 00:52:58 | The request-count AlarmHigh went to `ALARM`; policy `smartcity-dev-requests-per-target` set desired capacity 2 → 4 |
| 00:53:09 – 00:58:14 | Two instances launched and became `InService` (`i-0656394042468eeed` in 1b, `i-0dca7064a40f4694c` in 1a) |
| 01:09 – 01:11 | Scale-in after the load: 4 → 3 → 2 (request-count AlarmLow), then 2 → 1 (CPU AlarmLow) |

**Plainly: the scale-out happened after the load test had ended.** The policy reacted correctly, but it needed three 1-minute periods above target plus CloudWatch's delivery lag, so the decision came about 2 minutes after the ramp stopped and the new servers were in service about 7 minutes after it. During the test itself the group stayed at 2 instances, which is why the capacity line in the chart is flat at 2. The two servers carried the whole test with 0 failed requests and p95 903 ms (`#6`).

What this shows: target tracking on request count works and scales back in by itself, but it is too slow for a burst shorter than about 5 minutes. A sudden spike (for example a flood warning sent to residents) needs headroom already running, connection pooling and caching, not only the ASG.

API CPU averaged 13% (highest sample 28%) during the test (`evidence/lab10/6-cpu-metrics.txt`, added with `#6`), so the CPU policy alone would never have fired: request count is the right primary metric for this I/O-bound API.
