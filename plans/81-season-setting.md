# Plan: Shared season setting

- **Issue:** #81
- **Owner:** Joseph (`josetseph`)
- **Milestone:** Lab 12
- **Status:** done

## Goal
Agreed on #75: an admin sets the season once and every dashboard follows it.

## What gets built
- `GET /settings/season` (open) and `PUT /settings/season` (admin token) in `api/app.py` and `contracts/api.openapi.yaml`.
- A `settings` table in `api/schema.sql`.
- `ADMIN_TOKEN` in `ingest/compose.yaml` and `ingest/.env.example`.
- A decision file.

## Depends on
- nothing

## Done when
- GET returns `auto` until an admin sets a season
- PUT without the token or with a wrong token gets 401, a bad season gets 400, and a good one is stored
- The setting survives an API restart

## Evidence to capture
- `evidence/lab12/81-season-run.sh` → `81-season-run.txt`

## Not doing
- Per-person sign-in (the contract still leaves auth open).
- The dashboard side (Elise, #23).
