---
issue: 41
title: Residents flag an alert as wrong with POST /alerts/{id}/flags; officials read flags with the admin token
date: 2026-12-03
decided_by: Perfect (proposed; Joseph to confirm for the API, Elise for the dashboard)
status: proposed
---

## Context

#41 asks that residents can see why an alert was raised and say it's wrong, and that those flags reach the officials' dashboard. Today a flag has nowhere to go: `POST /reports` takes only flooding/waste/air/other with no alert reference, and the privacy note says no endpoint returns reports.

A flag is useful because the alerts are rules, not people. A resident standing next to the drain can tell us "this is dry", which no sensor can. Officials need those disagreements next to the alert, and we need them to tune the 60 cm line (#45).

## Options

1. **Reuse `POST /reports`** with category `other` and the alert id in the description. Needs no contract change, but nothing can read flags back, and officials would have to find them by searching free text.
2. **A new flag endpoint tied to the alert, readable by officials with the existing admin token.** One small addition to the contract; reuses the token from decision 81.
3. **Real accounts and a moderation workflow.** The right end state, but it needs sign-in, which nobody has designed.

## Decision

Option 2.

- `POST /alerts/{id}/flags` takes `{"comment": "..."}`. The comment is optional and at most 500 characters. Nothing else is accepted (`additionalProperties: false`): no name, phone number or location. The alert already says where. Answers 201 with `{"id": "..."}`, 400 for an invalid body, 404 for an unknown alert. Open to residents, like `POST /reports`.
- `GET /alert-flags` returns flags newest first, optionally `?alert_id=`, each with the alert's kind and neighbourhood. It needs `Authorization: Bearer <admin token>` (decision 81), so residents cannot read each other's flags.
- A flag changes nothing about the alert. Only people decide whether an alert is wrong; the rule keeps running.

## Consequences

- **Joseph (API):** one table and two handlers, same style as `/reports`. Until they exist the app queues flags on the phone and shows "Waiting to send".
- **Elise (dashboard):** can list flags beside alerts, with the admin token typed in as for the season setting.
- **No sign-in, so no rate limit by person.** Anyone could flag an alert many times. That is accepted for the pilot, with rate limiting before #35 as for reports. Officials see flags, not a verdict.
- **Privacy:** a comment is free text and could name someone. The privacy note (#40) should list flags with reports; the proposed 12-month deletion applies to both. Joseph owns that note.
- **Per-person sign-in** can replace the token later without changing the paths or bodies.
