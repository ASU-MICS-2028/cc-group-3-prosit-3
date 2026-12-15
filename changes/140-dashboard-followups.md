---
issue: 140
title: Bin times follow waste.py, Madina's real position, privacy line, old-forecast note
date: 2026-12-15
pr: "#142"
in_charge: Joseph
reviewed_by: see the PR's approvals
---

## What changed
- `web/src/wasteRoute.ts` now follows `assess()` in `ml/waste.py`. A rate needs 10 readings in the current fill (was 4), and 0.05 %/h or less counts as not filling (was 0.1). If a sensor restart leaves the current fill too short, the previous fill's rate is used. Time to full is counted from now, not from the last reading, so a silent bin keeps filling. `planWasteRoute` takes an optional `now`.
- `web/src/pages/WastePage.tsx` uses the same 0.05 limit.
- `web/src/accraPlaces.ts`: Madina moved to the OpenAQ station's real position, 5.6779, -0.17295 (was 5.68, -0.168).
- `docs/privacy.md`: the reports row said no endpoint returns reports. It now says `GET /reports` needs the admin token.
- Air card and Air quality page: when the forecast's first hour is more than an hour old (the Madina archive lags days), they say it starts from the station's last reading, with the time, not from now.

## Why
Found while comparing #138 with #137 and #139, which were closed in favour of #138. The two waste rules came out of the review of #112. Without the note, a forecast that starts days ago reads as the next 48 hours.

## How to check
```bash
cd web && npm ci && npm test && npm run build
```
The two new tests ("counts time to full from now", "borrows the previous fill rate") give 1.0 h and 1.5 h; `ml/waste.py`'s `assess()` gives the same on the same readings.

## AI use
- **Tool:** Claude Code
- **What it did:** compared #138 with the closed #137 and #139, wrote the changes and tests above, and checked the two new cases against `ml/waste.py`.
- **Prompts / session summary:** "close mine and do the follow-up on #138".
- **What the person checked or changed:** Joseph read the comparison of #138 with #137 and #139, chose to keep #138 and close his own two PRs, and picked these four fixes for the follow-up. The code itself goes to Eugene's review.

## Decisions made
- none

## Not done
- The bin plan still sees only the live feed's last hour, so a restart or silence longer than that has no earlier fill to borrow from.
