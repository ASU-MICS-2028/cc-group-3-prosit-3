---
issue: 41
title: App: why an alert was raised, and flag it as wrong
date: 2026-12-03
pr: "(this PR)"
in_charge: Perfect Elorm Avugla
reviewed_by: (whoever approves this PR)
---

## What changed

- Every alert in `mobile/` has **Why am I seeing this?**: the rule in plain words (`mobile/src/lib/alertRules.ts`), and that a computer rule raised it and a person has not checked it. A test reads `api/alerts.py` so the numbers residents are told (60 cm, 50 cm, 15 cm in 15 minutes) can't drift from the real rule.
- **This looks wrong** opens a form (optional comment, up to 500 characters) and sends `POST /alerts/{id}/flags` as proposed in `decisions/41-alert-flags.md`. The body is exactly the `AlertFlag` schema: only the comment, nothing that identifies the resident. A test checks it against the contract file.
- The outbox from #34 is now generic (`useOutbox`, `deliver`), used for reports and flags, so a flag made offline is kept and sent later. One flag per alert per phone; the card then shows *Waiting to send*, *Flag sent* or *Not accepted*.
- While the API has no flag endpoint (404) the flag stays waiting with "The city server can't take flags yet" instead of being marked refused.
- Fixed a bug from #34 found during the refactor: the queue is newest-first but the code claimed to send oldest-first, so two reports made offline would have gone in the wrong order. It now sends oldest first.
- 58 tests pass, 9 skipped (the live ones; 8 new for flags, 4 for the rule text). Evidence: `evidence/lab13/41-check.txt`.
- **Live run against the real API** (#97, now on main): a flag with a comment, a flag without one, a flag for an unknown alert (kept waiting on the 404) and a report were sent with the app's own code; an official's `GET /alert-flags` returned the flags; a sent item keeps only its id and the alert id or category, not the comment, text or location. Output: `evidence/lab13/41-live-flags.txt`, test: `mobile/src/reports/liveFlag.test.ts`. The database was throwaway and the one alert was inserted by hand.
- After Joseph's review of #94 (merged here): only 400, 413 and 422 refuse an item; an answer without the API's `id` keeps it waiting; sent items forget their text and location.

## Why

#41 asks that residents can see why an alert was raised and say it looks wrong, so people can question what a rule decided. Residents standing next to a drain know things no sensor does.

## How to check
```bash
cd mobile && npm install && npm run check          # 58 tests pass, 9 skipped (live)
npm run dev:sample                                  # flood alert is shown: open "Why am I seeing this?", tap "This looks wrong"
```
In sample mode the flag shows "Waiting to send" with the sample-data message. With `npm run dev:live` and the current API it shows "can't take flags yet" until the endpoint exists.

## AI use
- **Tool:** Claude Code
- **What it did:** wrote the plan, the Why view, flag form, the generic outbox refactor, tests and docs, and checked the screens at 390 and 320 px.
- **Prompts / session summary:** chose #41 with a contract proposal first; asked for the contract as its own PR (#95) and the app on top.
- **What the person checked or changed:** Perfect said they checked everything in this change before approval (told to Claude in the session on 11 Dec 2026). No specific changes were reported.

## Decisions made
- none here; the endpoint is proposed in `decisions/41-alert-flags.md` (PR #95).

## Not done
- **Flags don't reach the dashboard yet.** The API endpoint and table (Joseph) and the dashboard list (Elise) don't exist, so the issue's second "done when" is not met by this PR. Flags queue on the phone until the API accepts them.
- Not tested against a real API: there is no endpoint to test against. The tests use a fake server and are labelled as such.
- No AI *routes* exist to question (decision 54: waste routes are a simple rule, #33); the same view would cover them.
- No rate limit: anyone can flag from many phones (before #35).
- Real low-end phone test (needs a person).
