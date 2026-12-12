# Plan: Deploy API and web dashboard to AWS

- **Issue:** #35
- **Owner:** Eugene (`eugene-sew`)
- **Milestone:** Lab 13
- **Status:** done

## Goal
Put the API and dashboard live on AWS.

## What gets built
- **API:** the shared image on the API Auto Scaling Group behind the ALB, HTTPS at `api-sc.agroconnect.space` (#79, #91, #92).
- **Dashboard:** `infra/aws/web.tf`, a private S3 bucket behind CloudFront with its default HTTPS certificate, and the upload steps in `infra/aws/README.md` (decision 35).

## Depends on
- the API package (#25, #31) and the web package (#23)

## Done when
- API and web dashboard run on AWS from their owners' packages, behind HTTPS

## Evidence to capture
- `evidence/lab14/35-dashboard-live.jpg`: the dashboard on its CloudFront URL, live over `wss://`.

## Not doing
- A custom domain for the dashboard: it needs an ACM certificate in us-east-1 and a DNS record, for a stack torn down on 19 Dec (decision 49, #123).
- Deploying from CI: the stack lives for days, and Eugene deploys by hand (runbook).
