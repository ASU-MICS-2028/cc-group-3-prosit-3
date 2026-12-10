---
issue: 48
title: Demo script and slides follow the redeployed stack
date: 2026-12-10
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed
- `docs/48-presentation.md`:
  - The forecast in the recording script and on the try-it slide now uses Makola (`aq-makola-001`), which forecasts from now. Madina's OpenAQ archive stops on 6 Dec, so its forecast covers 6–8 Dec. A note says why, for questions.
  - The security slide now says "TLS 1.3 preferred, 1.2 allowed" and "every data volume encrypted", as Eugene asked.
  - The stakeholder session (#44) didn't happen, so it's off the residents line.
- The slides in the team Drive got the same changes.

## Why
Eugene redeployed on 10 Dec. Checked live: `/predictions/pm25?station=aq-makola-001&horizon_h=48` starts at 2026-12-10T08:00Z with `model_version` `pm25-hgb-v2`; Madina's starts at 2026-12-06T19:00Z.

## How to check
- Open both forecast URLs on `api-sc.agroconnect.space` and compare the first `ts`.

## AI use
- **Tool:** Claude Code
- **What it did:** checked the live API, then made the wording changes in the script and the Drive slides.
- **What the person checked or changed:** (Joseph fills in)
