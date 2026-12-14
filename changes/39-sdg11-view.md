---
issue: 39
title: SDG 11 view on the AMA dashboard
date: 2026-12-14
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed
- `web/src/sdg.ts`: five SDG 11 indicators (11.6.2 air, 11.6.1 waste, 11.5.1 disasters, 11.2.1 transport, 11.7.1 public space). Each is marked "partly" or "can't measure", with the reason in one sentence. None is marked as fully supported. Also `airNow`, the average PM2.5 across the monitors reporting right now.
- `web/src/SdgPanel.tsx`: an "SDG 11" button in the dashboard header. It opens a panel with today's air against the WHO yearly guideline (5 µg/m³), labelled as a snapshot, and the five indicators.
- `web/src/sdg.test.ts`: the average leaves out silent monitors (Madina's archive stops on 6 Dec), and no indicator claims full support.
- `web/src/app.css`: a few lines, reusing the season panel's styles.
- `plans/39-sdg11-view.md`: filled in, status done.

## Why
#39 asks for a view that tracks the SDG 11 indicators our data can support and says which it can't. Elise owned it but didn't get to it, so we built it before the presentation on Tue 15 Dec.

## How to check
```bash
cd web && npm ci && npm test && npm run build   # 42 tests pass
```
Run the dashboard and open "SDG 11".

## AI use
- **Tool:** Claude Code
- **What it did:** picked the indicators from what decision 54 and the sensors say we have and don't have, wrote the panel, the test and these docs.
- **Prompts / session summary:** Joseph asked on 14 Dec to finish all outstanding work ourselves before the presentation.
- **What the person checked or changed:** (Joseph fills in)

## Decisions made
- None.

## Not done
- **Not on the live dashboard until Eugene redeploys it** (`infra/aws/README.md`, "Dashboard").
- A yearly PM2.5 average and population weighting, which 11.6.2 asks for: only Madina has a year of data, and we hold no population data.
