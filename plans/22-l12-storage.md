# Plan: Time-series storage and hourly rollup

- **Issue:** #22
- **Owner:** Joseph (`josetseph`), taken over from Elise on 5 Dec 2026
- **Status:** done

## Goal
Store the readings and their hourly rollups, as `contracts/storage.md` sets out, so the API, open data and the PM2.5 model (#30) read rollups instead of grouping raw rows on every call.

## What gets built
- `db/schema.sql` (moved from `ingest/dev-schema.sql`): the three raw hypertables, three continuous aggregates `<domain>_hourly`, a refresh job and a 90-day retention job.
- `ingest/compose.yaml` and `infra/aws/modules/timescaledb` load it on a fresh database.
- The API's hourly history, `/open-data` and the forecast read the rollups.

## Depends on
- #2, #7 (both done)

## Done when
- Per-domain tables per contracts/storage, raw kept 90 days
- `<domain>_hourly` filled by TimescaleDB, rollups kept after raw is dropped
- Query output showing readings landed and rolled up

## Evidence to capture
- `evidence/lab12/22-storage-run.sh` → `22-storage-run.txt`

## Not doing
- Compression (not needed at pilot size; 90-day raw is about 20 GB per decision 7).
- Retention for reports and flags (still a proposal in `docs/privacy.md`).
