---
issue: 135
title: GET /reports for officials (human test problem 5)
date: 2026-12-15
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed

- `api/app.py`: `GET /reports` lists citizen reports newest first (id, category, description, lat, lon, photo_url if any, received_at). It needs the admin token from decision 81, checked before the database is touched, the same as `GET /alert-flags`.
- `contracts/api.openapi.yaml`: the path and a `CitizenReportRecord` schema.
- `api/README.md` and `docs/privacy.md`: reports are still for AMA staff only, now through this path.
- Tests in `api/tests/test_app.py` (`ReportsReadTest`).

## Why

Human test problem 5 (`evidence/lab14/48-human-test.md`): a report a resident sent couldn't be seen anywhere on the dashboard. This is the API half; the dashboard table is #136.

## How to check
```bash
.venv/bin/python -m unittest discover api/tests -v
```
- No token, a wrong token, or no `ADMIN_TOKEN` set on the server: 401.
- With the token: rows newest first, an empty `photo_url` left out.
- Run once against TimescaleDB 2.17 in Docker with `api/schema.sql` and two test reports: no token 401, wrong token 401, with the token both reports, the newer first.

## AI use
- **Tool:** Claude Code
- **What it did:** wrote the handler, contract entry, tests and doc lines, and ran the tests.
- **Prompts / session summary:** Joseph asked to complete his half (J1 to J6) of the 3D dashboard task plan; this is J1.
- **What the person checked or changed:** (Joseph to fill in)

## Decisions made
- None new. Reports stay readable by AMA staff only, as `docs/privacy.md` already said.

## Not done
- Paging.
- Deploying to AWS (Eugene, E5).
