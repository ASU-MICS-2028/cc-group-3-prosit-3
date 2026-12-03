---
issue: 29
title: Keep the SmartCity stack as built (≈ $151/month) and keep Terraform state in S3
date: 2026-12-02
decided_by: Eugene Sewor (drafted with Claude Code under Eugene's delegation; open to challenge in review)
status: proposed
---

## Context

Joseph's review of #79 raised two points that each needed a choice:

1. **Cost.** As defined in Terraform, the stack prices at about **$151 a month** (itemised in [`infra/aws/README.md`](../infra/aws/README.md#cost-vs-the-budget-decision-12)), against the $137.39 pilot budget in [decision 12](12-makola-pilot-budget-assumptions.md). The extra $14 comes from a separate `t4g.micro` for the bridge and alert checker ($9.56) and three public IPv4 addresses ($10.95), which the budget model didn't include.
2. **State.** The Terraform state was only on Eugene's laptop, so nobody else could plan, apply or destroy, and the teardown in #49 depended on one person and one file.

## Options

**Cost**
1. **Keep the stack and update the budget (chosen).** For: no architecture change days before the demo; the bridge keeps its own server. Against: about $14 a month over the figure in decision 12.
2. **Move the bridge and alert checker onto the broker server** (−$9.56). Against: one machine becomes a single point of failure for both receiving and storing readings, which decision 12's half-budget analysis already refused.
3. **Run one API server by default** (`api_desired_capacity = 1`, −$17.52, about $134 a month). For: under budget, and the group still scales to 4. Against: one server between bursts, and #4 and #6 showed scale-out takes about 7 minutes to arrive.

**State**
1. **S3 backend with S3-native locking (chosen).** For: shared, versioned, encrypted; `use_lockfile` needs no DynamoDB table (Terraform >= 1.10). Against: the bucket is made by hand once, outside Terraform.
2. **S3 plus a DynamoDB lock table.** Against: an extra resource and cost for the same result on Terraform 1.14.
3. **Keep local state and share the file.** Against: no locking, easy to lose, and it would hold secrets in plain files passed around.

## Decision

- Keep the stack as built and record the real cost: the budget model and the architecture document now carry the deployed figure. If the AMA wants to stay at $137, option 3 (one API server by default) is the first cut.
- Terraform state lives in `s3://smartcity-tfstate-315224414532/smartcity/dev/terraform.tfstate` (`af-south-1`): versioned, SSE-S3 encrypted, all public access blocked, HTTPS-only policy, locking with `use_lockfile`. Created on 2 Dec 2026, while the stack was destroyed and the state empty, so nothing had to be migrated.

## Consequences

- Anyone with access to the account can now run `terraform plan`, `apply` or `destroy`, including the #49 teardown.
- The state bucket must not be deleted while a stack exists; #49 deletes it after the final billing re-check.
- The stack costs about $5 a day while it runs, so it stays destroyed except around the demo (see decision 49, `decisions/49-teardown-schedule.md`, added with #88).
