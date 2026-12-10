---
issue: 46
title: Capstone integration design, SmartCity air-quality warnings for HealthConnect patients
date: 2026-12-10
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR; Elise owns #46)
---

## What changed
- New `docs/46-integration-design.md`, the Lab 14 Part B one-page design. It links SmartCity Accra with HealthConnect Ghana:
  - **The data flow:** when SmartCity's PM2.5 forecast crosses a threshold for a neighbourhood, HealthConnect warns its own patients with breathing conditions in that neighbourhood who agreed to health advisories, and tasks their CHV.
  - **The carrier:**
    - a neighbourhood-level message with no personal data
    - one-way, SmartCity → HealthConnect
    - SNS topic → cross-account SQS queue with a DLQ → Lambda, the pattern HealthConnect already uses for appointment events
  - **The consent issue:** using a diagnosis plus a home neighbourhood for an environmental warning under Act 843. Per-purpose consent (`health_advisory`, HealthConnect D-012) covers part of it. Still open:
    - whether that purpose is specific enough
    - small-area identification
    - data sovereignty in Cape Town
  - What each side would need to add, and why this pair and not the lab's two examples.
- `plans/46-l14-integration.md` filled in; status "in review".

## Why
#46 is a Lab 14 deliverable, and section 4 of the final architecture document (#47) waits on it. Nobody had started it, and the final is due 11 Dec, so Joseph drafted it for Elise to review.

## How to check
- The HealthConnect facts the design relies on are in the `cc-group-3-prosit-2` repo:
  - the consent purposes in `db/migrations`
  - decision D-012 in `docs/decisions.md`
  - the `appointment-events` SNS → SQS → Lambda pipeline in `infra/modules/events/main.tf`
  - patients store `region`, not a neighbourhood
- The SmartCity forecast error is from `evidence/lab13/30-train-run.txt`.
- The diagram renders on GitHub.

## AI use
- **Tool:** Claude Code
- **What it did:** read the Lab 14 brief and both repos, and drafted the design and diagram.
- **Prompts / session summary:** Joseph asked to finish everything outstanding, including other people's parts where they were blocked.
- **What the person checked or changed:** Joseph reviews the draft. Elise, who owns #46, reviews it before merge.

## Decisions made
- The integration is SmartCity → HealthConnect, not one of the lab's two examples. The reason is in the document.

## Not done
- Building it.
- Stakeholder feedback on the design (#44, Eugene).
- Linking it from `docs/architecture.md` section 4, which happens in #113 or a follow-up once both merge.
