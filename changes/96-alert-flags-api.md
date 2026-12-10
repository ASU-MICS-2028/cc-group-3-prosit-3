---
issue: 96
title: Alert flags in the API, POST /alerts/{id}/flags and GET /alert-flags
date: 2026-12-04
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed

- `api/app.py`:
  - `POST /alerts/{id}/flags` stores a flag and answers 201 with its id. The body is checked against `AlertFlag`: an optional comment of up to 500 characters and nothing else. An unknown alert, or an id that can't be one, gets 404.
  - `GET /alert-flags` lists flags newest first, with the alert's kind and neighbourhood, optionally for one `alert_id`. It needs the admin token from decision 81, checked before the database is touched.
  - A flag never changes the alert.
- `api/schema.sql`: an `alert_flags` table. Deleting an alert deletes its flags.
- `api/README.md`: the two paths (plus the season paths from #81, which were missing) and the 401 error.
- `docs/privacy.md`: flags listed beside reports: who can read them, what they never hold, and the proposed 12-month deletion.
- Tests in `api/tests/test_app.py`, and evidence in `evidence/lab13/96-flags-run.sh` and `96-flags-run.txt`.

## Why

Pea's contract in #95 (decision 41-alert-flags) lets residents question an alert, which #41 asks for. This is the API side, so the app can send flags and the dashboard can show them.

## How to check
```bash
.venv/bin/python -m unittest discover api/tests -v
PY=.venv/bin/python bash evidence/lab13/96-flags-run.sh   # needs Docker and ingest/.env
```
- Two flags stored on a test alert (one with a comment, one without).
- A phone number or a 501-character comment: 400. An unknown or malformed alert: 404.
- `GET /alert-flags` with no token or a wrong token: 401. With the token: both flags, newest first, and they match `AlertFlagRecord`.
- The alert is still open with the same reason. Deleting it removes its flags.

## AI use
- **Tool:** Claude Code
- **What it did:**
  - Wrote the handlers, table, tests, docs and evidence script.
  - Ran the evidence against TimescaleDB in Docker.
- **Prompts / session summary:** Joseph reviewed Pea's #95, then asked to "build the flag handlers".
- **What the person checked or changed:** Joseph skims every file produced.

## Decisions made
- None new. This builds `decisions/41-alert-flags.md` (Pea, #95).

## Not done
- A rate limit and sign-in, as decision 41 accepts. They come before #35, the same as for reports.
- Paging on `GET /alert-flags`.
- The app screens (#41, Pea) and the dashboard list (#23, Elise).
