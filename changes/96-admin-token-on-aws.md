---
issue: 96
title: Admin token on AWS, so officials can read flags and set the season
date: 2026-12-14
pr: "(this PR)"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- `infra/aws/main.tf`: new secret `smartcity-dev-admin-token`. Terraform creates the empty secret; the value is set with the CLI, so it never sits in state or the repo.
- `infra/aws/modules/api_asg/`: the API role may read that secret, and the launch script passes it to the container as `ADMIN_TOKEN`.
- `infra/aws/modules/timescaledb/main.tf`: `lifecycle { ignore_changes = [ami] }` on the database server.

## Why
The live API never had `ADMIN_TOKEN` (only `PORT` and `DATABASE_URL`), so `GET /alert-flags` and `PUT /settings/season` refused every token. The dashboard's "Resident flags" and "Season" panels from #127 and #81 could not work on AWS.

While planning this, Terraform wanted to **replace the database server** because a newer Ubuntu AMI appeared in SSM, and targeting the API pulls the database in as a dependency. The `ignore_changes` stops that. The API servers are stateless and take the new AMI.

## How to check
```bash
TOKEN=$(aws secretsmanager get-secret-value --region af-south-1 --secret-id smartcity-dev-admin-token --query SecretString --output text)
curl -s -o /dev/null -w '%{http_code}\n' -H "Authorization: Bearer $TOKEN" https://api-sc.agroconnect.space/alert-flags   # 200
curl -s -o /dev/null -w '%{http_code}\n' https://api-sc.agroconnect.space/alert-flags                                     # 401
```

## AI use
- **Tool:** Claude Code
- **What it did:** found that the token was missing on AWS, wrote the Terraform change, created the secret and planned the apply.
- **Prompts / session summary:** Eugene asked for every app link and credential before the presentation, created where missing.
- **What the person checked or changed:** (Eugene fills in)

## Decisions made
- The token lives only in Secrets Manager. Officials get it from the AMA's system admin, as the dashboard hint from #130 says.

## Not done
- The broker, bridge and NAT instances have the same AMI drift risk. They aren't touched by a targeted API apply; the stack is torn down on 19 Dec.
