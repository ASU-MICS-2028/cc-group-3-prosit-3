---
issue: 50
title: "Research proposal: can AI-enabled operations catch the failures fixed rules miss?"
date: 2026-11-30
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed

- `docs/50-research-proposal-aiops.md`: the 1,500-word research proposal on AI-enabled cloud operations (AIOps), the trend chosen by team vote. Its sections:
  - background
  - problem
  - three research questions with hypotheses
  - related work
  - method, using fault injection on the SmartCity testbed
  - expected contribution
  - plan, risks and ethics
  - eight references
- `docs/README.md` lists it.

## Why

The course asks for a 1,500-word proposal on a cloud trend, due Week 15. Building it on failures we actually saw makes it ours:
- HealthConnect's load test stored 68.9% of records with 0 load balancer errors.
- SmartCity's broker silently dropped 649 of 2,214 readings.

## How to check
- Every figure from our own work links to its source in the repo (architecture doc, broker learning, what-if report, budget decision).
- Every reference was checked to exist with these authors, venue and pages. The body (sections 1–7) is 1,505 words.

## AI use
- **Tool:** Claude Code
- **What it did:**
  - Drafted the proposal from our repo's evidence.
  - Searched for and checked each reference.
  - Left out a widely quoted Gartner definition of AIOps that it could only find secondhand.
- **Prompts / session summary:** the team voted for AIOps; "go ahead with #50".
- **What the person checked or changed:** Joseph reads the whole proposal before submitting.

## Decisions made
- none

## Not done
- Running the proposed experiments.
- Exporting to Word or PDF for submission, if the lecturer wants a file.
