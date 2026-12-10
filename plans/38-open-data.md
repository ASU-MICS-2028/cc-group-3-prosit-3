# Plan: Open data endpoint and portal page

- **Issue:** #38
- **Owner:** Joseph (`josetseph`), taken over from Elise on 6 Dec 2026
- **Status:** done

## Goal
Give the public the non-sensitive city data, as the open data rule (decision 42) allows.

## What gets built
- `/open-data/{domain}` in `api/app.py` follows decisions 42 and 108:
  - completed hours only
  - thin device-hours dropped (under half the device's median count)
  - `sources` on each row
- `GET /open-data` serves `api/open-data.html`, a plain page that lists and explains the datasets, the rule and the licence.

## Depends on
- #22 (rollups), #107 (decision 42), #108 (contract)

## Done when
- GET /open-data/{domain} returns hourly aggregates only, by the rule
- A public page lists and explains the datasets

## Evidence to capture
- `evidence/lab14/38-open-data-run.sh` → `38-open-data-run.txt`

## Not doing
- CSV downloads (JSON only for now).
- Showing the open data inside the officials' dashboard.
