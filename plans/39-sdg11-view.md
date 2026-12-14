# Plan: SDG 11 dashboard view

- **Issue:** #39
- **Owner:** Elise (`Elise-Oyi`)
- **Milestone:** Lab 14 / final
- **Status:** done (built by Joseph on 14 Dec, before the presentation)

## Goal
Show progress against SDG 11 honestly.

## What gets built
- An "SDG 11" panel in the dashboard header (`web/src/SdgPanel.tsx`, `web/src/sdg.ts`): five SDG 11 indicators, each marked "partly" or "can't measure" with the reason, and today's average PM2.5 against the WHO yearly guideline.

## Depends on
- #23

## Done when
- A dashboard view tracks the SDG 11 indicators our data can actually support, and says which it can't

## Evidence to capture
- none: `web/src/sdg.test.ts` checks the air average and that no indicator claims full support.

## Not doing
- A yearly PM2.5 average: we have a full year only for Madina.
- Population weighting: we hold no population data.
