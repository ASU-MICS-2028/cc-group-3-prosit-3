---
issue: 35
title: AMA dashboard live on AWS (private S3 behind CloudFront, HTTPS)
date: 2026-12-11
pr: "(this PR)"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- **`infra/aws/web.tf`:** a private S3 bucket and a CloudFront distribution (origin access control, HTTP redirects to HTTPS). Outputs `dashboard_url` and `web_bucket`. Applied on 10 Dec: 5 added, 0 changed, 0 destroyed.
- **12 Dec: `https://dashboard-sc.agroconnect.space`.** New `dashboard_hostname` variable (in `variables.tf`, set in the gitignored `terraform.tfvars`): an ACM certificate in us-east-1, its validation, and the alias on CloudFront (TLS 1.2 minimum). The two CNAMEs were added at Hostinger. Applied: 2 added, 1 changed, 0 destroyed. Output `dashboard_dns_records` lists the CNAMEs.
- **`infra/aws/README.md`:** a "Dashboard" section with the build and upload steps.
- **Deployed:** `web/` from main (`4d47f24`) built with `VITE_API_URL=https://api-sc.agroconnect.space` and `VITE_MQTT_URL=wss://api-sc.agroconnect.space/mqtt`, 39 tests passing, uploaded and invalidated. The API was rolled to the same commit at the same time (instance refresh, no downtime), so `/open-data` and alert flags are live too.
- **Docs:** `decisions/35-dashboard-hosting.md`, `plans/35-deploy-api-web.md` filled in, and this file.

## Why
#35 is done only when the dashboard runs on AWS too. It merged on 10 Dec (#75), and Joseph asked for it live with `/open-data` for the final.

## How to check
- Open https://dashboard-sc.agroconnect.space. The badge says "Live, instant" when the `wss://` feed is up.
- `curl -I https://api-sc.agroconnect.space/open-data` gives 200.
- Evidence: `evidence/lab14/35-dashboard-live.jpg`.

## AI use
- **Tool:** Claude Code
- **What it did:** chose the hosting from four options (decision 35), wrote `web.tf`, planned and applied it with targets, built and uploaded the dashboard, rolled the API image, checked both in a browser, and wrote these docs.
- **Prompts / session summary:** Joseph asked for a redeploy from main so the dashboard and `/open-data` go live; Eugene passed it on.
- **What the person checked or changed:** Eugene passed on Joseph's request to put the dashboard and `/open-data` live, and asked for the S3 and CloudFront apply and the rolling API redeploy. He checked the AWS credit left before more work went ahead on the stack. He changed no code; the hosting choice is in decision 35 for the team to challenge.

## Decisions made
- [The AMA dashboard is served from a private S3 bucket behind CloudFront](../decisions/35-dashboard-hosting.md)

## Not done
- Deploying the dashboard from CI.
