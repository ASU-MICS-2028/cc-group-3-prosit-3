---
issue: 22
title: Readings schema, hourly rollups and 90-day retention
date: 2026-12-05
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed

- `db/schema.sql` (moved from `ingest/dev-schema.sql`, which was a stand-in):
  - The three raw tables, unchanged.
  - `air_quality_hourly`, `waste_hourly` and `flood_hourly`: continuous aggregates per device per hour (`avg`, `min`, `max`, `count`), as `contracts/storage.md` describes. They show the newest hour from raw at query time.
  - A job refreshes the last 3 days every 30 minutes. A retention job deletes raw readings after 90 days. The rollups are kept.
  - The file is safe to run again on a database that already exists.
- `ingest/compose.yaml` and `infra/aws/modules/timescaledb/main.tf` load `db/schema.sql` instead (path only).
- `api/app.py` reads the rollups:
  - `GET /readings?interval=1h` reads `<domain>_hourly`.
  - `/open-data` combines the device rollups per neighbourhood, with the average weighted by reading count.
  - The forecast reads `air_quality_hourly`.
- Docs: `db/README.md`, `api/README.md`, `ingest/README.md`, `infra/aws/README.md`.

## Why

#22 was open with nothing built, and the forecast (#30) needs hourly data. Grouping raw rows on every call would get slow as raw grows towards 65 million rows (decision 7, `docs/9-performance-optimisations-report.md`).

## How to check
```bash
.venv/bin/python -m unittest discover api/tests -v
PY=.venv/bin/python bash evidence/lab12/22-storage-run.sh   # needs Docker and ingest/.env
```
- A fresh TimescaleDB loads the file with no schema errors and has the three views. The local database takes it twice without errors.
- Two test devices over 3 hours give the expected per-hour `avg`/`min`/`max`/`count`. Inserting the same rows again adds nothing.
- A reading in the current hour shows in the rollup at once.
- `/open-data` gives 25.0 for hour 00, which is (60×20 + 12×50) / 72.
- After the retention job, a 100-day-old raw reading is gone and its hourly row (avg 77) is still there.

## AI use
- **Tool:** Claude Code
- **What it did:**
  - Wrote the schema, the API query changes, the docs and the evidence script.
  - Ran the evidence against TimescaleDB 2.17 in Docker.
- **Prompts / session summary:** Joseph said the labs are only a guide now, and that he and Claude would take #22 and #30.
- **What the person checked or changed:** Joseph skims every file produced.

## Decisions made
- None new. This builds the continuous aggregates and retention chosen in decision 7.

## Not done
- **Readings that arrive more than 3 days late** reach a rollup only after a manual refresh. `db/README.md` gives the command.
- **Compression.** It isn't needed at pilot size.
- **An existing AWS database** won't pick up the file by itself, because it only loads on first boot. The stack is down until #93, which starts fresh, so this doesn't matter yet.
