# Lab 10 Part B: Four Golden Signals Dashboard & Error-Rate Alert

- **Issue:** #5 · **Owner:** Eugene (`eugene-sew`)
- **Date verified:** 30 Nov 2026 (`af-south-1`)
- **Dashboard:** `smartcity-dev-golden-signals` (CloudWatch, 6 widgets)
- **Raw AWS CLI output:** [`5-dashboard-and-alarms.txt`](./5-dashboard-and-alarms.txt)
- **Terraform source:** `infra/aws/modules/observability/main.tf` (PR #79)

![SmartCity ALB HTTP Status Codes and Healthy Targets](./5-cw-errors-health.png)

## Four Golden Signals covered

| Signal | CloudWatch widget & metrics | Observed under `#6` load test |
|---|---|---|
| **1. Latency** | `ALB TargetResponseTime` (`Average` + `p95`, 60 s period) | Avg `28 ms → 620 ms → 45 ms`; client p95 `903.5 ms` |
| **2. Traffic** | `ALB RequestCount` (`Sum` req/min + `req / 60` req/s expression) | Peaked at `6,102 req/min` (~`102 req/s`) |
| **3. Errors** | `HTTPCode_Target_4XX_Count`, `HTTPCode_Target_5XX_Count`, plus `IF(r > 0, e5 / r * 100, 0)` 5xx error rate (%) | `0` 4xx and `0` 5xx across `23,712` requests (`0.00%`) |
| **4. Saturation** | API ASG `CPUUtilization` + `GroupInServiceInstances` / `GroupDesiredCapacity`; TimescaleDB, Mosquitto, Bridge, and `fck-nat` `CPUUtilization`; ALB `HealthyHostCount` / `UnHealthyHostCount` | API CPU `13–17%`, TimescaleDB CPU `64.7%`, ASG `2 → 4` |

## Alerts wired to SNS (`smartcity-dev-alarms`)

1. **`smartcity-dev-error-rate-over-5pct`** *(Lab 10-B primary alert)* — CloudWatch metric math alarm (`(target_5xx + elb_5xx) / requests * 100 > 5%` over 5 min) publishing to SNS topic `smartcity-dev-alarms`.
2. **`smartcity-dev-alb-latency-p95-high`** — `TargetResponseTime p95 > 2 s` for 10 min.
3. **`smartcity-dev-alb-unhealthy-hosts`** — `UnHealthyHostCount >= 1` for 10 min.
4. **`smartcity-dev-nat-status-check-failed`** — `fck-nat` EC2 `StatusCheckFailed >= 1` for 2 min.

## Honest gap (one golden signal still poorly visible)

- **Saturation (memory & PostgreSQL connections on self-hosted EC2):** Standard EC2 CloudWatch metrics expose CPU and network I/O, but **not** RAM utilization or active PostgreSQL connections on our self-hosted TimescaleDB EC2 (`t4g.medium`) without installing the CloudWatch Agent or a Postgres exporter. Because our `#6` load test showed unpooled DB connections are the real latency driver, adding a lightweight Postgres connection-count / RAM metric is the top observability improvement.
- **SNS subscriber confirmation:** The `smartcity-dev-alarms` SNS topic and all four alarms are live; adding an email address via local gitignored `alarm_email_addresses` in `infra/aws/terraform.tfvars` and clicking AWS's confirmation link activates email delivery (never committed to git).
