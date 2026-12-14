---
issue: 47
title: Architecture document, final state before the presentation
date: 2026-12-13
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed
- `docs/architecture.md`:
  - **Status table:** dashboard, open data and the forecast are now live; the drift log, bin routes and citizen app are merged. The alarm row records the 11 Dec email test (#93). The citizen app row says it isn't deployed on AWS.
  - **Diagram:** the dashboard sits on CloudFront at `dashboard-sc.agroconnect.space` (#119), open data is live, and the citizen app is dashed (merged, not deployed).
  - **Known gaps:** "the live site lags main" is gone (redeployed 10 Dec). Added the noisy error alarm (#120) and flags not yet on the dashboard (#41).
  - **Section 4:** a summary of the integration design (#46) and a link to it, instead of "waiting for #46".
  - The state line now says 13 Dec, presentation Tue 15 Dec.
- `docs/46-integration-design.md`: "Not done" says the stakeholder session (#44) didn't happen.
- `plans/47-l14-architecture-doc.md` and the plans index: status done.

## Why
#47 (Lab 14 Part C) is the core of the final submission, and the doc still said several parts were in review and the integration design was missing.

## How to check
- Read `docs/architecture.md` sections "What each part does" and 4.
- Open https://dashboard-sc.agroconnect.space and `https://api-sc.agroconnect.space/open-data`.
- The merge commits of #111 and #112 are ancestors of `4d47f24`, the commit deployed on 10 Dec; #121 and #124 are not.

## AI use
- **Tool:** Claude Code
- **What it did:** checked which PRs had merged and which were in the live deploy, checked the live dashboard and `/open-data`, and rewrote the status rows, diagram, gaps and section 4 from the merged PRs and `docs/46-integration-design.md`.
- **Prompts / session summary:** Joseph asked on 13 Dec to finish everything he could finish before the presentation on Tue 15 Dec.
- **What the person checked or changed:** (Joseph fills in)

## Decisions made
- None.

## Not done
- Deploying the citizen app on AWS (asked of Eugene).
- A flags list on the dashboard (asked of Elise).
