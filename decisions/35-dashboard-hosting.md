---
issue: 35
title: The AMA dashboard is served from a private S3 bucket behind CloudFront, at dashboard-sc.agroconnect.space
date: 2026-12-11
decided_by: Eugene Sewor (with Claude Code, under Eugene's delegation)
status: accepted
---

## Context

#35 is done when the API and the dashboard both run on AWS behind HTTPS. The API had been live since 30 Nov. The dashboard (#23, PR #75) merged on 10 Dec, a few days before the final, and Joseph asked for it to go live. It is static files after `npm run build`. It talks to the API over HTTPS and to the broker over `wss://`, so it needs HTTPS itself (web/README.md).

## Options

1. **Serve it from the API image.** No new infrastructure, but it means a Node build stage in the shared Python image and a change to `api/app.py` (Joseph's file), all the day of the final.
2. **S3 static website hosting.** The simplest option, but it is HTTP only, and officials paste the admin token into this page (decision 81).
3. **Private S3 bucket behind CloudFront, default `*.cloudfront.net` certificate.** Five Terraform resources, HTTPS with no DNS or certificate work, and the bucket is never public.
4. **Option 3 with `dashboard-sc.agroconnect.space`.** A nicer URL, but it needs an ACM certificate in us-east-1 and a Hostinger DNS record, for a stack destroyed on 19 Dec (decision 49, #123).

## Decision

Option 3 first (10 Dec), then option 4 on 12 Dec, once the teardown moved to 19 Dec (#123) and the dashboard was to be shown at the presentation. Only CloudFront can read the bucket (origin access control), and HTTP redirects to HTTPS. The name matches `api-sc.agroconnect.space`. The certificate is free and validated by a CNAME at Hostinger, like the API's.

## Consequences

- The URL is `https://dashboard-sc.agroconnect.space` (`terraform output dashboard_url`). The `*.cloudfront.net` URL keeps working. Leaving `dashboard_hostname` empty goes back to option 3.
- Two CNAMEs at Hostinger (`terraform output dashboard_dns_records`). Delete them at teardown, as for `api-sc`.
- Each deploy is a build, an `aws s3 sync` and a CloudFront invalidation (infra/aws/README.md, "Dashboard"). Not automated.
- Costs: a few cents a day at pilot traffic.
- `terraform destroy` removes it with the rest (`force_destroy` on the bucket, which holds only built files).
