---
issue: 41
title: Contract: residents can flag an alert as wrong, officials can read the flags
date: 2026-12-03
pr: "(this PR)"
in_charge: Perfect Elorm Avugla
reviewed_by: (whoever approves this PR)
---

## What changed

- `contracts/api.openapi.yaml`: `POST /alerts/{id}/flags` (residents; optional comment up to 500 characters; nothing else accepted) and `GET /alert-flags` (officials; admin token from decision 81; optional `alert_id`). New schemas `AlertFlag` and `AlertFlagRecord`.
- `contracts/tests/test_contracts.py`: the new paths exist; an empty or commented flag is valid; a phone number, a location or an over-long comment is rejected; only `GET /alert-flags` needs the token.
- `decisions/41-alert-flags.md` (proposed): why a flag is tied to the alert, why it carries no personal data, and who has to do what.
- `plans/41-community-question-ai.md`: the plan for the whole of #41 (this contract, the app view, the dashboard list).

## Why

#41 asks that residents can question an alert and that their flags reach officials. Today a flag has nowhere to go. A contract change is its own PR with a decision file, tagging the people it affects.

## How to check
```bash
pip install -r contracts/requirements.txt
python3 -m unittest discover contracts/tests -v
```
Read `decisions/41-alert-flags.md`; the options and the consequences for the API and dashboard are the part to disagree with.

## AI use
- **Tool:** Claude Code
- **What it did:** read the contract, the alert rules and decision 81, proposed the endpoints and wrote the contract change, tests, decision file and plan. The wording of what a flag does and does not do is mine to be challenged on.
- **Prompts / session summary:** asked what to do next after #34; chose #41 with a contract proposal first.
- **What the person checked or changed:** (Perfect to complete: what you actually looked at or changed before approval)

## Decisions made
- [decisions/41-alert-flags.md](../decisions/41-alert-flags.md) (proposed).

## Not done
- The API endpoint and table (Joseph) and the dashboard list (Elise). Nothing reads or stores flags until they exist.
- The app part of #41 is a separate PR on top of this one.
- The privacy note (#40) doesn't list flags yet; it's Joseph's note and the decision file asks him to add them.
