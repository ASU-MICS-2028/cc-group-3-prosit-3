---
issue: 41
title: Officials can read residents' alert flags on the AMA dashboard
date: 2026-12-14
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed
- `web/src/FlagsPanel.tsx`: a "Resident flags" button in the dashboard header. It asks for the admin token, calls `GET /alert-flags`, and lists each flag newest first: the alert kind, neighbourhood, Accra date and time, and the comment if there is one. The token and the list are forgotten when the panel closes, like the season panel (decision 81).
- `web/src/api.ts`: `fetchFlags(adminToken)` and the `AlertFlag` type, shaped like `AlertFlagRecord` in the contract. A wrong token says so in plain words.
- `web/src/flags.test.ts`: the token is cleaned and sent as a Bearer header, a 401 gives the plain message, and the time shows in Accra time.
- `web/src/app.css`: a few lines for the list, reusing the season panel's styles.
- `plans/41-community-question-ai.md`: status done.

## Why
#41's second "done when" was that officials see the flags. The app sends them (#124) and the API serves them (#97), but Elise didn't get to the dashboard list before the presentation on Tue 15 Dec, so we built it ourselves.

## How to check
```bash
cd web && npm ci && npm test && npm run build   # 42 tests pass
```
Then run the dashboard against an API with flags in it, open "Resident flags", paste the admin token, and the flags show.

## AI use
- **Tool:** Claude Code
- **What it did:** wrote the panel, the API call, the test and these docs, copying the season panel's pattern for the token.
- **Prompts / session summary:** Joseph asked on 14 Dec to finish all outstanding work ourselves before the presentation.
- **What the person checked or changed:** (Joseph fills in)

## Decisions made
- None. Reading flags uses the admin token, as decision 41-alert-flags and decision 81 already say.

## Not done
- **Not on the live dashboard until Eugene redeploys it** (build, upload, invalidate: `infra/aws/README.md`, "Dashboard").
- Not tried against the live API with real flags: the admin token isn't in this repo, by design.
