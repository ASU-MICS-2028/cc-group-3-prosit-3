---
issue: 92
title: Terraform hardening: TimescaleDB in data subnets and pinned container image tag
date: 2026-12-05
pr: "(this PR)"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- **`infra/aws/main.tf`:** Moved `module.timescaledb` from `module.network.private_subnet_ids[0]` into `module.network.data_subnet_ids[0]` (`10.40.21.0/24`).
- **`infra/aws/modules/network/main.tf`:** Added outbound-only `fck-nat` egress on `aws_route_table.data` (so self-hosted TimescaleDB EC2 can pull its container image, read Secrets Manager, ship logs, and connect to SSM without ~$35/mo of VPC Interface Endpoints) plus a defense-in-depth `aws_network_acl.data` limiting inbound traffic to TCP `5432` from `private_subnet_cidrs` and ephemeral return ports (`1024-65535`).
- **`infra/aws/variables.tf`, `modules/api_asg/`, `modules/ingest/`:** Changed `image_tag` default from `latest` to a pinned git SHA (`f05adda`), added a Terraform `validation` rule rejecting empty strings and `latest`, removed `default = "latest"` in child modules, and supported both `:tag` and `@sha256:...` digest references.
- **`infra/aws/modules/ecr/main.tf`:** Switched ECR `image_tag_mutability` from `MUTABLE` to `IMMUTABLE` so pinned tags cannot be overwritten silently.
- **`infra/aws/example.tfvars` & `infra/aws/README.md`:** Updated the deploy runbook to build, push, and apply with a pinned `$(git rev-parse --short HEAD)` tag.
- Added [`plans/92-terraform-hardening.md`](../plans/92-terraform-hardening.md) and indexed it in [`plans/README.md`](../plans/README.md) and [`changes/README.md`](./README.md).

## Why
Follow-up from the `#79` review (`#92`): puts the unused data subnets to work for TimescaleDB isolation and guarantees that the `#93` pre-demo re-apply (and any ASG scale-out) always runs the exact container image we tested rather than a drifting `:latest` tag.

## How to check
```bash
cd infra/aws
terraform fmt -check -recursive
AWS_PROFILE=ashesi-dev terraform validate
AWS_PROFILE=ashesi-dev terraform plan -input=false

# Failure path: 'latest' must be rejected by Terraform validation
AWS_PROFILE=ashesi-dev terraform plan -var="image_tag=latest" -input=false   # expect validation error

cd ../..
python3 scripts/check_change_file.py --base origin/main --labels ""
python3 scripts/check_notes.py knowledge learnings
python3 -m unittest discover scripts/tests -v
```

## AI use
- **Tool:** Antigravity
- **What it did:** Updated the Terraform modules, added the data-tier NACL and `image_tag` validation, updated `infra/aws/README.md` and `example.tfvars`, ran `terraform fmt`, `terraform validate`, `terraform plan`, and the negative `image_tag=latest` validation check (no live AWS apply).
- **Prompts / session summary:** Eugene approved tackling `#92` and `#91` right after reviewing pending issues.
- **What the person checked or changed:** Eugene reviewed the pending-issue breakdown, approved implementing `#92` and `#91` on top of `main`, and delegated authoring and Terraform plan verification to Antigravity; diff approval rests with the reviewing teammate.

## Decisions made
- none (keeps self-hosted EC2 data-subnet egress via `fck-nat` + data NACL rather than adding ~$35/mo of VPC Interface Endpoints)

## Not done
- Applying the hardened stack to live AWS (scheduled for the single pre-demo re-apply in `#93`, after `#91` lands).
