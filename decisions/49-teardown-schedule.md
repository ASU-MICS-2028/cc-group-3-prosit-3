---
issue: 49
title: Destroy the SmartCity stack between uses; final teardown Sat 19 Dec 2026, billing re-check Sat 26 Dec
date: 2026-12-02
decided_by: Eugene Sewor (destroy now: Eugene, 1 Dec; dates drafted with Claude Code under Eugene's delegation)
status: proposed
---

## Context

The SmartCity stack costs about $5 a day (≈ $151 a month, [`infra/aws/README.md`](../infra/aws/README.md)) and had been running since 30 Nov with nothing using it between tests. Joseph's review of #88 asked for one firm teardown date instead of "within 48 hours of grades", and pointed out the demo isn't until mid-December.

## Options

1. **Keep it running until the final teardown.** For: always ready to show. Against: about $55 more for idle servers before the demo.
2. **Destroy it now, re-apply once for the demo, then tear down for good (chosen).** For: pays only for the days it's used; a re-apply is about 10 minutes plus setting the secrets. Against: the #86 alert-email test and any live screenshots have to wait for the re-apply.
3. **Final teardown within 48 hours of grades** (the earlier plan). Against: no firm date, and grades may come weeks after the demo.

## Decision

- The stack was destroyed on **1 Dec 2026** (all 69 resources, plus the two DLM snapshots Terraform didn't track). Evidence that needed the live stack (ASG scaling activities, alarm history) was saved first and is committed in #85 and #86.
- **Re-apply** once before the demo (target **Wed 9 Dec 2026**), and do the #86 email test right after it.
- **Final teardown: Sat 19 Dec 2026**, after the final presentation.
- **Billing re-check: Sat 26 Dec 2026**, then delete the state bucket.
- *Update (11 Dec, #122):* the first version said teardown on Sat 12 Dec and billing check on Sat 19 Dec, assuming the final was on 11 Dec. The presentation is now expected on 14, 15 or 16 Dec, so the stack stays up until Sat 19 Dec. That is about 7 more days at ~$5 a day, roughly $35.
- *Update (13 Dec, #122):* the lecturer set the presentation for Tue 15 Dec, 08:00–11:00 GMT. The dates above stay.

## Consequences

- With state in S3 (decision 29, `decisions/29-smartcity-cost-and-shared-state.md`, added with #79), any teammate with account access can run the teardown if Eugene can't.
- Live screenshots for the final report and presentation must be taken before Sat 19 Dec.
