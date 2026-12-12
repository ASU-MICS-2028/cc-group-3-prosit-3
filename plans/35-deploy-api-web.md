# Plan: Deploy API and web dashboard to AWS

- **Issue:** #35
- **Owner:** Eugene (`eugene-sew`)
- **Milestone:** Lab 13
- **Status:** done

## Goal
Put the API and dashboard live on AWS.

## What gets built
- **API:** the shared image on the API Auto Scaling Group behind the ALB, HTTPS at `api-sc.agroconnect.space` (#79, #91, #92).
- **Dashboard:** `infra/aws/web.tf`, a private S3 bucket behind CloudFront at `https://dashboard-sc.agroconnect.space` (ACM certificate in us-east-1, DNS at Hostinger), and the upload steps in `infra/aws/README.md` (decision 35).

## Depends on
- the API package (#25, #31) and the web package (#23)

## Done when
- API and web dashboard run on AWS from their owners' packages, behind HTTPS

## Evidence to capture
- `evidence/lab14/35-dashboard-live.jpg`: the dashboard on its CloudFront URL, live over `wss://`.

## Not doing
- Deploying from CI: the stack lives for days, and Eugene deploys by hand (runbook).
