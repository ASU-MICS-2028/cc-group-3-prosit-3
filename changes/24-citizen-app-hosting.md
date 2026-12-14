---
issue: 24
title: Citizen app hosted on AWS at app-sc.agroconnect.space
date: 2026-12-14
pr: "(this PR)"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- `infra/aws/app.tf`: the citizen app (`mobile/`) gets its own private S3 bucket, CloudFront distribution (origin access control, HTTPS only) and ACM certificate in us-east-1, the same pattern as the dashboard in `web.tf`.
- `infra/aws/variables.tf`: `app_hostname`, empty by default (then the app is on its `*.cloudfront.net` URL).
- `infra/aws/README.md`: "Citizen app" section with the two-step apply and the upload commands.
- `docs/architecture.md`: the citizen app row says it is live. `docs/48-presentation.md`: the demo line has the URL.

## Why
Hosting (#35) only covered the dashboard. The app was merged after that (#90, #94, #121, #124), and nobody deployed it: Joseph's human test ran it on his laptop. Residents need a URL to open on a phone.

## How to check
- https://app-sc.agroconnect.space answers 200; the certificate is for `app-sc.agroconnect.space`.
- Open it: the badge says "Live" and the readings match the dashboard's.
- `curl -sI https://app-sc.agroconnect.space/sw.js | grep -i cache-control` → `no-cache`.

Done on 14 Dec: apply 1 + 6 added, 0 changed, 0 destroyed (only new resources targeted); CloudFront took 2m59s; 59 app tests passed before the build; the browser showed live readings for Asylum Down.

## AI use
- **Tool:** Claude Code
- **What it did:** wrote `app.tf` from `web.tf`, ran the targeted applies, added the two Hostinger CNAMEs, built and uploaded the app, checked it in the browser.
- **Prompts / session summary:** Eugene asked why the citizen app wasn't hosted and to do it end to end.
- **What the person checked or changed:** (Eugene fills in)

## Decisions made
- Same hosting as the dashboard (decision 35), not a new decision.

## Not done
- At teardown (19 Dec), also delete the two `app-sc` CNAMEs at Hostinger; `terraform destroy` removes the AWS side.
