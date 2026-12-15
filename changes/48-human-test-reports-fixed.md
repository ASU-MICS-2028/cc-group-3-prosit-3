---
issue: 48
title: Human test record shows problem 5 (citizen reports) fixed
date: 2026-12-15
pr: "#145"
in_charge: Joseph
reviewed_by: see the PR's approvals
---

## What changed
- `evidence/lab14/48-human-test.md`: problem 5, "Sent reports can't be seen anywhere on the dashboard", is now marked fixed on 15 Dec. `GET /reports` (#138) returns reports only with the admin token, and the dashboard's Reports & SDG 11 page lists them. The total goes from 4 of 6 to 5 of 6.
- `README.md` and the slide script in `docs/48-presentation.md` now say 5 fixed. The 14 Dec checklist line in `docs/48-presentation.md` stays as it was, since it records that day.

## Why
Eugene deployed the new API image on 15 Dec. The live API now answers `GET /reports` with 401 without the token (it gave 404 before), so the record and the slide were out of date.

## How to check
```bash
curl -s -o /dev/null -w "%{http_code}\n" https://api-sc.agroconnect.space/reports   # 401 without the token
```
Then open https://dashboard-sc.agroconnect.space, go to Reports & SDG 11 and enter the admin token: the reports are listed.

## AI use
- **Tool:** Claude Code
- **What it did:** checked the live endpoint without the token, found every place that said 4 of 6, and made these edits.
- **Prompts / session summary:** "yes, update slide 9 and the human-test record", after Eugene said GET /reports was live.
- **What the person checked or changed:** Joseph asked for the update after Eugene's message that GET /reports is live. The 401 check is in the PR.

## Decisions made
- none

## Not done
- Problem 6 (the citizen app has little colour) is still open.
