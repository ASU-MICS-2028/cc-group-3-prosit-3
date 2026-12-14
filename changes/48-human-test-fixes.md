---
issue: 48
title: Human test session and the dashboard fixes from it
date: 2026-12-14
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed
- `evidence/lab14/48-human-test.md`: Joseph's test of the live dashboard and the citizen app as a first-time official. 6 problems found, 4 fixed.
- `web/src/useDismiss.ts`: one hook that closes a header panel on Escape or a click outside. The flags, SDG 11 and season panels use it (problem 2), replacing three copies of the Escape code.
- `web/src/FlagsPanel.tsx`, `web/src/SeasonControl.tsx`: say where the admin token comes from (problem 1).
- `web/src/App.tsx`, `web/src/app.css`: a legend above each sensor list with the three level names in their colours and what the arrows mean (problems 3 and 4).
- `docs/48-presentation.md`: the human test is ticked, and slide 8's fourth line has the real numbers.

## Why
The lecturer told us human testing is a better benchmark than scripted scenarios. Joseph ran the session the day before the presentation.

## How to check
```bash
cd web && npm ci && npm test && npm run build   # 45 tests pass
```
Open a header panel and click elsewhere: it closes. Each tab shows the legend above its list.

## AI use
- **Tool:** Claude Code
- **What it did:** turned the session transcript into the evidence file and wrote the fixes.
- **Prompts / session summary:** Joseph ran the test himself, pasted the transcript, and asked to finish everything before the presentation.
- **What the person checked or changed:** Joseph ran the whole session and found all six problems himself. (Joseph adds whether he checked the fixes.)

## Decisions made
- None.

## Not done
- **Officials can't read citizen reports on the dashboard** (problem 5). It needs `GET /reports` in the contract and the API, and then a panel like the flags one.
- More colour in the citizen app (problem 6).
- Live only after Eugene redeploys the dashboard.
