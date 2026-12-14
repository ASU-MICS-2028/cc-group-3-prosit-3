---
issue: 47
title: SmartCity architecture diagrams in draw.io, like Prosits 1 and 2
date: 2026-12-14
pr: "(this PR)"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- `docs/architecture-smartcity.drawio`: two pages. **SmartCity AWS** is the deployment in the AWS icon set (same style as HealthConnect's `architecture-healthconnect.drawio`): region, VPC, both zones, public/app/data subnets, every server with its size and ports, the ALB, CloudFront + S3, the managed services, security controls and a legend. **SmartCity data flow** follows a reading from sensor to dashboard, citizen app and open data in five steps.
- `docs/architecture-smartcity.png`, `docs/architecture-smartcity-dataflow.png`: both pages exported from draw.io at 2×.
- `scripts/architecture_diagram.py`: generates the `.drawio`, so the diagram can be changed and redrawn the same way.
- `docs/architecture.md`: the SmartCity section shows both images in place of the mermaid sketch.
- Updated the same day for the citizen app going live (#133): resident → CloudFront `app-sc`, two buckets, data-flow page no longer dashed.

## Why
Prosits 1 and 2 each have a proper draw.io diagram in the architecture document; SmartCity only had a mermaid sketch, the day before the presentation.

## How to check
- Open `docs/architecture-smartcity.drawio` in draw.io: two pages, lines don't cross labels.
- Every box matches `infra/aws/` (CIDRs from `variables.tf`, sizes from `terraform.tfvars`, ports from the modules, subnets from `main.tf`).

## AI use
- **Tool:** Claude Code
- **What it did:** read the Terraform and the HealthConnect diagram's styles, wrote the generator, rendered both pages with the draw.io app and fixed overlaps over four rounds.
- **Prompts / session summary:** Eugene asked for real architecture diagrams like the other projects', drawn neatly with clean data-flow lines.
- **What the person checked or changed:** (Eugene fills in)

## Decisions made
- None.

## Not done
- No delivery-pipeline page (CI runs tests only; images are pushed by hand).
