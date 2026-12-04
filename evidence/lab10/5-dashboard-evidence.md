# Lab 10 Part B: Four Golden Signals Dashboard & Error-Rate Alert

- **Issue:** #5 · **Owner:** Eugene (`eugene-sew`)
- **Date verified:** 30 Nov 2026 (`af-south-1`)
- **Dashboard:** `smartcity-dev-golden-signals` (CloudWatch, 6 widgets)
- **Raw AWS CLI output:** [`5-dashboard-and-alarms.txt`](./5-dashboard-and-alarms.txt) (dashboard and alarms) · [`5-error-rate-alarm-history.txt`](./5-error-rate-alarm-history.txt) (the 5xx alarm firing, its cause, and what SNS did)
- **Terraform source:** `infra/aws/modules/observability/main.tf` (PR #79)

![SmartCity ALB HTTP Status Codes and Healthy Targets](./5-cw-errors-health.png)

## Four Golden Signals covered

| Signal | CloudWatch widget & metrics | Observed under `#6` load test |
|---|---|---|
| **1. Latency** | `ALB TargetResponseTime` (`Average` + `p95`, 60 s period) | Avg `28 ms → 620 ms → 45 ms`; client p95 `903.5 ms` |
| **2. Traffic** | `ALB RequestCount` (`Sum` req/min + `req / 60` req/s expression) | Peaked at `6,102 req/min` (~`102 req/s`) |
| **3. Errors** | `HTTPCode_Target_4XX_Count`, `HTTPCode_Target_5XX_Count`, plus `IF(r > 0, e5 / r * 100, 0)` 5xx error rate (%) | `0` 4xx and `0` 5xx across `23,712` requests (`0.00%`) |
| **4. Saturation** | API ASG `CPUUtilization` + `GroupInServiceInstances` / `GroupDesiredCapacity`; TimescaleDB, Mosquitto, Bridge, and `fck-nat` `CPUUtilization`; ALB `HealthyHostCount` / `UnHealthyHostCount` | API CPU 13% average (28% highest sample), TimescaleDB 51% average (98% highest sample), from `evidence/lab10/6-cpu-metrics.txt` added with `#6`; ASG stayed at 2 during the test and went `2 → 4` just after it |

## Alerts wired to SNS (`smartcity-dev-alarms`)

1. **`smartcity-dev-error-rate-over-5pct`** *(Lab 10-B primary alert)* — CloudWatch metric math alarm (`(target_5xx + elb_5xx) / requests * 100 > 5%` over 5 min) publishing to SNS topic `smartcity-dev-alarms`.
2. **`smartcity-dev-alb-latency-p95-high`** — `TargetResponseTime p95 > 2 s` for 10 min.
3. **`smartcity-dev-alb-unhealthy-hosts`** — `UnHealthyHostCount >= 1` for 10 min.
4. **`smartcity-dev-nat-status-check-failed`** — `fck-nat` EC2 `StatusCheckFailed >= 1` for 2 min.

## The 5xx alert fired once, for a real reason

From [`5-error-rate-alarm-history.txt`](./5-error-rate-alarm-history.txt):

- While the stack was coming up on 30 Nov, the API servers were still inside their 300 s health-check grace period, so the ALB had no healthy target and answered requests itself with `503`: **6 ELB 5xx out of 10 requests** at 00:33–00:34Z (`HTTPCode_ELB_5XX_Count`).
- The error-rate expression for that 5-minute window was **100%**, so `smartcity-dev-error-rate-over-5pct` went **OK → ALARM at 00:36:31Z** and back to **OK at 00:42:31Z** once the targets were healthy. Each transition shows `Successfully executed action ...:smartcity-dev-alarms`, and SNS counted the messages (`NumberOfMessagesPublished` 1 at 00:36 and 1 at 00:42).
- It also shows why the alarm adds the ALB's own 5xx to the target 5xx: the targets returned none (`HTTPCode_Target_5XX_Count` has no datapoints), so a target-only alarm would have stayed green while users got 503s.

**Not proven yet: that a person gets notified.** The topic had **no subscriber**, so SNS delivered to nobody (`NumberOfNotificationsDelivered` has no datapoints). The stack was destroyed on 1 Dec to save cost (#88). On the re-apply before the demo: set `alarm_email_addresses` in the local, gitignored `terraform.tfvars`, confirm the subscription email, stop the DB container for about 6 minutes so the API returns 5xx, then add the alarm history and a screenshot of the alert email here. Until then this part of Lab 10-B is half done.

## Honest gap (one golden signal still poorly visible)

- **Saturation (memory & PostgreSQL connections on self-hosted EC2):** Standard EC2 CloudWatch metrics expose CPU and network I/O, but **not** RAM utilization or active PostgreSQL connections on our self-hosted TimescaleDB EC2 (`t4g.medium`) without installing the CloudWatch Agent or a Postgres exporter. Because our `#6` load test showed unpooled DB connections are the real latency driver, adding a lightweight Postgres connection-count / RAM metric is the top observability improvement.
- **SNS subscriber:** none yet (see above). The email address goes only in the local, gitignored `terraform.tfvars`, never in git.
