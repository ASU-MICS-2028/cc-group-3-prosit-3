# Plan: Community: citizens can see and question an AI alert or route

- **Issue:** #41
- **Owner:** Perfect (`PeaElorm`)
- **Milestone:** Lab 13
- **Status:** done (app #124, contract and API #95 #97, dashboard list in this PR)

## Goal
Community engagement: citizen input into AI decisions. A resident can see why an alert was raised, in plain words, and say it looks wrong. Officials see those flags next to the alert.

## What gets built
Three pieces, in this order:
1. **Contract proposal (own PR, decision `41-alert-flags`)**: `POST /alerts/{id}/flags` for residents (optional comment, no personal fields) and `GET /alert-flags` for officials (admin token, decision 81). Needs Joseph (API) and Elise (dashboard) to agree.
2. **Citizen app (`mobile/`)**: an alert opens a "Why you are seeing this" view: the alert's own `reason` with its numbers, how the rule works (60 cm line, rising 15 cm in 15 min, from `api/alerts.py`), and that a computer rule raised it and a person has not checked it. A "This looks wrong" button sends a flag with an optional comment, through the same save-on-the-phone-then-send outbox as reports, so it works offline. The view says plainly what a flag does: officials see it; it does not switch the alert off.
3. **Dashboard side**: Elise lists flags beside alerts using `GET /alert-flags`. Not mine to build; the contract PR tags her.

"Route" in the issue title: we don't build waste routes (decision 54 lists reinforcement learning as not built; #33 is a simple rule), so there is no AI route to question. The same view covers the `bin_due` alert; if #33 lands routes, they reuse it.

## Depends on
- #25 (alerts, done), #34 (outbox, in review as PR #94), the contract PR above.

## Done when
- The app shows why an alert was raised, in plain words, and lets a resident flag it as wrong, including with no signal.
- The flag endpoint is in the contract with a decision file, tagged to the people it affects.
- Flags reach the officials' dashboard: needs the API and dashboard work from Joseph and Elise. If that isn't built by the deadline, the change file says so plainly and the app keeps flags queued.

## Evidence to capture
- Contract tests and the app's tests, as text. A live run against the real API once the endpoint exists; until then, tests with a fake server, labelled as such.

## Not doing
- Moderation, voting, or switching an alert off from flags: people decide, not the count.
- Per-person sign-in and rate limiting: before #35, as for reports.
- Questioning AI routes: none exist (see above).
- Implementing the API endpoint or the dashboard list: Joseph's and Elise's areas, unless they ask me to.
