# Plan: Contract: /open-data follows the open data rule, plus a public page

- **Issue:** #108
- **Owner:** Joseph (`josetseph`)
- **Status:** done

## Goal
The contract says what decision 42 allows, so #38 can build it.

## What gets built
- `contracts/api.openapi.yaml`: `GET /open-data` (HTML page) and `OpenDataHour`. `/open-data/{domain}` now describes completed hours, the thin-hour rule and `sources`.
- `decisions/108-open-data-contract.md`

## Depends on
- #107 (decision 42)

## Done when
- The contract and decision are merged, and Elise agrees

## Evidence to capture
- Contract tests pass (CI `contracts`)

## Not doing
- The code (#38).
