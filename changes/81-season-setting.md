---
issue: 81
title: Shared season setting, GET /settings/season and admin-only PUT
date: 2026-11-30
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed

- `api/app.py`:
  - `GET /settings/season` returns `{"season": "auto"}` until an admin sets one.
  - `PUT /settings/season` needs `Authorization: Bearer <ADMIN_TOKEN>` and accepts `auto`, `rainy`, `harmattan` or `dry`.
  - CORS now allows `PUT` and the `Authorization` header.
  - Reports and the season share one body check, `check_body`.
- `api/schema.sql`: a `settings` table.
- `contracts/api.openapi.yaml`: the path, the `Season` and `SeasonUpdate` schemas and an `adminToken` security scheme.
- `ingest/compose.yaml` and `ingest/.env.example`: `ADMIN_TOKEN`, empty by default, which means every `PUT` is refused.
- `decisions/81-season-setting-admin-token.md`, and tests in `api/tests/test_app.py`.
- Evidence: `evidence/lab12/81-season-run.sh` and `81-season-run.txt`.

## Why

Agreed on #75. Weather doesn't follow the calendar, so an admin corrects the season once and every dashboard follows. The API has no sign-in yet, so one shared token covers the single write officials make, until per-person sign-in is designed.

## How to check
```bash
.venv/bin/python -m unittest discover api/tests -v
PY=.venv/bin/python bash evidence/lab12/81-season-run.sh   # needs Docker and ingest/.env
```
- No token and a wrong token: 401.
- `winter`: 400.
- `rainy` with the token: 200, and GET then returns `rainy`, even after restarting the API.

## AI use
- **Tool:** Claude Code
- **What it did:**
  - Wrote the endpoints, table, contract change, tests, decision file and evidence script.
  - Ran the evidence.
- **Prompts / session summary:** Joseph and Elise agreed on the shared setting on #75; "Build them before #50".
- **What the person checked or changed:** Joseph skims every file produced.

## Decisions made
- `decisions/81-season-setting-admin-token.md`

## Not done
- Per-person sign-in.
- The dashboard side (#23, Elise).
- HTTPS on AWS, which the token needs (#35).
