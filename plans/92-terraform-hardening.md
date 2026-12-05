# Plan: Terraform hardening: TimescaleDB in data subnets, pinned image tag

- **Issue:** #92
- **Owner:** Eugene (`eugene-sew`)
- **Milestone:** Lab 13
- **Status:** done

## Goal
Harden the SmartCity Terraform stack before the pre-demo re-apply (`#93`) by placing TimescaleDB in the dedicated data subnets and pinning the container image to an immutable tag or digest instead of `:latest`.

## What gets built
- Move `module.timescaledb` from `module.network.private_subnet_ids[0]` (`10.40.11.0/24`) into `module.network.data_subnet_ids[0]` (`10.40.21.0/24`).
- Add outbound-only `fck-nat` egress on `aws_route_table.data` (required for self-hosted EC2 Docker/Secrets Manager/SSM bootstrap without ~$35/mo VPC Interface Endpoints) paired with a defense-in-depth `aws_network_acl.data` restricting inbound connections to TCP `5432` from the app subnets (`private_subnet_cidrs`) plus ephemeral return ports.
- Pin `var.image_tag` to a specific git SHA / version tag or `sha256:...` digest, add a Terraform `validation` block rejecting empty values and `latest`, support `@sha256:...` digests in both `api_asg` and `ingest` modules, and switch ECR `image_tag_mutability` to `IMMUTABLE`.
- Update `infra/aws/example.tfvars` and `infra/aws/README.md` with the pinned-tag push/apply commands.

## Depends on
- nothing (precedes `#93` pre-demo re-apply)

## Done when
- TimescaleDB is placed in `data_subnet_ids[0]` with data-tier NACL + SG isolation
- `var.image_tag` rejects `latest` and supports pinned version tags and `sha256:` digests; ECR enforces `IMMUTABLE` tags
- `terraform fmt -check -recursive`, `terraform validate`, and `terraform plan` pass cleanly (and `-var="image_tag=latest"` fails validation)

## Evidence to capture
- `terraform validate` and `terraform plan` output confirming TimescaleDB in data subnet (`10.40.21.0/24`), data NACL, immutable ECR, and pinned image tag, plus negative test proving `image_tag=latest` is rejected.

## Not doing
- Running `terraform apply` now (the stack stays destroyed until the single pre-demo apply in `#93` to save cost, per decision `#49`).
- Adding ~$35/mo of VPC Interface Endpoints for an air-gapped data subnet (documented as a pilot budget trade-off).
