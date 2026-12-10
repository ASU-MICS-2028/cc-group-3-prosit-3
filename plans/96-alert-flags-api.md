# Plan: Alert flags in the API

- **Issue:** #96
- **Owner:** Joseph (`josetseph`)
- **Milestone:** Lab 13
- **Status:** done

## Goal
The API half of #41: residents can say an alert looks wrong, and officials can read those flags. Builds the contract Pea proposed in #95 (decision 41-alert-flags).

## What gets built
- `POST /alerts/{id}/flags` and admin-only `GET /alert-flags` in `api/app.py`.
- An `alert_flags` table in `api/schema.sql`, pointing at `alerts`.
- Flags added beside reports in `docs/privacy.md`.

## Depends on
- #95 (the contract)

## Done when
- A flag on a real alert is stored (201); a bad body is 400; an unknown or malformed alert id is 404
- `GET /alert-flags` is 401 without the admin token, and lists flags newest first with the alert's kind and neighbourhood
- A flag doesn't change the alert

## Evidence to capture
- `evidence/lab13/96-flags-run.sh` → `96-flags-run.txt`

## Not doing
- A rate limit or sign-in (accepted in decision 41; same as reports, before #35).
- The app screens (Pea, #41) and the dashboard list (Elise, #23).
