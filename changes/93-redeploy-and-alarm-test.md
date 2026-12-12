---
issue: 93
title: Pre-demo redeploy evidence and the SNS email alarm test
date: 2026-12-11
pr: "(this PR)"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- **10 Dec, 03:23 UTC: API redeploy with the forecast model.** Image `645716f`, a targeted apply of the API ASG and the SNS email subscription: 1 added, 2 changed, 0 destroyed (`evidence/lab14/93-apply.txt`). A rolling refresh finished at 03:35. Every endpoint answered 200, and `/predictions/pm25` served `pm25-hgb-v2` (`93-live-checks.txt`).
- **10 Dec: live data cleaned, as Joseph asked.** The simulator had run at `--speed 6`. 392k future-dated readings and 229 future-dated alerts were deleted, and the hourly rollups refreshed. The simulator now runs at real time. OpenAQ Madina was backfilled 14 days and is re-fetched hourly.
- **10 Dec, 21:58 UTC: rolled to main (`4d47f24`)**, with the dashboard (#35, #119).
- **11 Dec, 20:43 UTC: alarm test** (`93-sns-test.sh`, output in `93-sns-test.txt`):
  - The ASG's health-check replacement was paused first. The ALB health check reads `/alerts`, which needs the database, so the ASG would otherwise have replaced a healthy server and made the outage longer.
  - `timescaledb` was stopped for 3 minutes; all 131 requests got a 5xx.
  - `smartcity-dev-error-rate-over-5pct` went to ALARM at 20:46:58 and back to OK at 20:54:58. SNS emailed both the ALARM and the OK notice to the subscribed address. Screenshot of the OK email, with the account number masked and the unsubscribe link cropped: `evidence/lab14/93-ok-email.png`.
  - No reading was lost: the bridge spool held them, and every minute of the outage has all 5 air readings.

## Why
#79 had no apply evidence and #86 (Lab 10-B) had no alarm email. Both waited for the re-apply before the demo.

## How to check
- Read `evidence/lab14/93-*.txt` and `93-ok-email.png`.
- `aws cloudwatch describe-alarm-history --alarm-name smartcity-dev-error-rate-over-5pct --history-item-type StateUpdate` (before the teardown on 19 Dec, #123).

## AI use
- **Tool:** Claude Code
- **What it did:** built and pushed the images, ran the targeted applies and instance refreshes, cleaned the data, wrote and ran the alarm test, and wrote these files.
- **Prompts / session summary:** Joseph's pre-demo list (redeploy, clean data, OpenAQ backfill, SNS test), passed on by Eugene.
- **What the person checked or changed:** Eugene confirmed the SNS email subscription and checked the AWS credit left before allowing the 3-minute database outage. He gave the go-ahead for the test and took the screenshot of the alarm email; the account number and unsubscribe link were masked before commit. He changed no code.

## Decisions made
- None.

## Not done
- **The alarm is noisy at pilot traffic.** On 10 Dec at 22:42, 1 error in 2 requests read as 50% and fired it. A minimum request count (for example `requests > 20`) would stop that. Not changed, because the stack is torn down on 19 Dec (#123).
