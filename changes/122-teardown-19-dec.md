---
issue: 122
title: Final teardown moves to Sat 19 Dec; presentation expected 14–16 Dec
date: 2026-12-11
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed
- 13 Dec: the presentation date is confirmed as **Tue 15 Dec, 08:00–11:00 GMT** (calendar invite). README milestone, `docs/48-presentation.md` (title and the "by 10 Dec" checklist dates), `docs/49-decommissioning-plan.md` and decision 49 say so.
- Follow-ups from merging #119, #124 and #125 on 12 Dec: removed `mobile/node_modules` (a symlink to a teammate's laptop committed in #124) and changed `.gitignore` to `node_modules` so links are caught too; corrected "Not done" in `changes/41-alert-flags-app.md` (the API endpoint exists and was tested live); decision 35 says "a few days before the final", not "the day before"; recommendation 5 in `docs/43-inclusion-check.md` covers flags again.
- `docs/48-presentation.md`: the recording script opens the dashboard at https://dashboard-sc.agroconnect.space (#119); the `[check] #75` tag is gone, since #75 merged.
- `decisions/49-teardown-schedule.md`: final teardown **Sat 19 Dec** (was 12 Dec), billing re-check **Sat 26 Dec** (was 19 Dec), with an update note on why and the cost (about 7 more days at ~$5 a day, roughly $35). Live screenshots can now be taken until 19 Dec.
- `docs/49-decommissioning-plan.md`: the same dates; the presentation is listed as expected 14–16 Dec, to be confirmed.
- `docs/architecture.md`, `docs/48-presentation.md`, `README.md` (final milestone) and the decisions index: the same dates.
- The slides in the team Drive: the teardown line on slide 12.

## Why
The 11 Dec final date was an assumption from the course week calendar, never confirmed by the lecturer. The presentation is now expected on 14, 15 or 16 Dec. Tearing down on 12 Dec would have removed the live demo before it.

## How to check
```bash
grep -rn "12 Dec" --include='*.md' decisions docs README.md
```
Only history (what happened on earlier dates) should mention 12 Dec.

## AI use
- **Tool:** Claude Code
- **What it did:** found every place with the old dates and updated them, and wrote the plan and this file.
- **Prompts / session summary:** Joseph said the teardown must be next weekend and the presentation will likely be the 14th, 15th or 16th.
- **What the person checked or changed:** Joseph set the teardown for Sat 19 Dec ("Teardown must be next weekend") and gave the confirmed presentation date from the lecturer's calendar invite. He asked for the dashboard link in the recording script and for the follow-up fixes after merging #119, #124 and #125.

## Decisions made
- [Decision 49 updated: final teardown Sat 19 Dec, billing re-check Sat 26 Dec](../decisions/49-teardown-schedule.md)

## Not done
- The exact presentation date: still to be confirmed.
- Eugene's open PRs #119 and #120 also say 12 Dec; he updates those in his own PRs.
