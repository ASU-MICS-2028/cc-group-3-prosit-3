---
issue: 47
title: Architecture document brought up to date with SmartCity as deployed
date: 2026-12-09
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed
- `docs/architecture.md`:
  - **State** is now as of 9 Dec. The overview table reflects SmartCity on AWS.
  - **SmartCity section rewritten:**
    - A Mermaid diagram of the stack as deployed on AWS since 5 Dec, with in-review parts drawn dashed.
    - The cost as built ($152 a month against the $137.39 budget), and the teardown schedule.
    - One table covering every part: what it does, what was measured (with links to the evidence), and whether it's live, merged or in review.
    - An updated list of known gaps.
  - **Lessons 2–4 updated** with what SmartCity actually showed: the load test, deployment, and how the diagram was drawn. **New lessons 9 and 10:** real data corrected our assumptions, and a model must be checked against a harder baseline.

## Why
#47 is the core of the final submission. The document still described SmartCity as "not yet on AWS" (24 Nov).

## How to check
- Read section 3 beside [`infra/aws/README.md`](../infra/aws/README.md) and the evidence each row links to.
- Every number is from a committed evidence file or README, and every relative link resolves (CI `links`).
- The diagram renders on GitHub.

## AI use
- **Tool:** Claude Code
- **What it did:** drafted the new section 3 and the lesson changes from the repo's Terraform, READMEs, decisions and evidence, and checked each link.
- **Prompts / session summary:** Joseph asked to "draft #47" alongside reviews of Elise's PRs.
- **What the person checked or changed:** Joseph skims every file produced.

## Decisions made
- None.

## Not done
- **Section 4, the integration design,** still waits for #46 (Elise).
- **Rows marked "in review"** need updating as #75, #94, #95/#97, #107/#109/#110, #111 and #112 merge.
- **The "live" column** reflects the 5 Dec deployment. It needs updating after Eugene's next redeploy.
