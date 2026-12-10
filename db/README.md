# Database

- **Owner:** Joseph (took over from Elise for #22)
- **Purpose:** Time-series schema per domain, retention, hourly rollups.
- **Builds against:** [contracts/storage](../contracts/storage.md)

[`schema.sql`](schema.sql) makes, in TimescaleDB:

| What | Kept |
| --- | --- |
| `air_quality`, `waste`, `flood`: raw readings, `(device_id, ts)` unique | 90 days (a retention job drops whole 7-day chunks daily) |
| `air_quality_hourly`, `waste_hourly`, `flood_hourly`: per device per hour `avg`, `min`, `max`, `count` | For good |

The hourly views are continuous aggregates, refreshed every 30 minutes for the last 3 days. The newest hour is added from raw at query time, so a rollup is never behind.

**Loaded by** `ingest/compose.yaml` on a fresh local database and by `infra/aws/modules/timescaledb` on AWS. To add it to a database that already exists (safe to re-run):

```bash
docker compose -f ingest/compose.yaml --env-file ingest/.env exec -T timescaledb psql -U smartcity -f - < db/schema.sql
```

**After a backfill older than 3 days** (for example a training set), store those hours yourself, for the backfilled window only:

```sql
CALL refresh_continuous_aggregate('air_quality_hourly', '2025-10-01', '2026-12-06');
```

Never refresh with `NULL, NULL` or over hours older than 90 days that weren't just backfilled: their raw readings are gone, so the refresh would empty the stored hours.

The API makes its own tables (`alerts`, `predictions`, reports, flags, settings) in [`api/schema.sql`](../api/schema.sql).

## Drift log (#32, Elise)

[`drift.sql`](drift.sql) adds two views over the API's `predictions` and `air_quality_hourly`:

- `prediction_errors`: each forecast hour next to its measured hourly mean, with `abs_error`, `horizon_h` and `horizon_range` (1-24 h or 25-48 h). Every forecast counts at every horizon; repeats of the same forecast (same origin and target hour) count once.
- `drift_daily`: mean absolute error per day, station, model version and range.

It needs `predictions`, which the API creates when it starts, so it isn't loaded with `schema.sql`. Add it (safe to re-run):

```bash
docker compose -f ingest/compose.yaml --env-file ingest/.env exec -T timescaledb psql -U smartcity -f - < db/drift.sql
```

Then `ml/drift.py` reports and charts it, and `ml/replay.py` fills it from past hours. See [`ml/README.md`](../ml/README.md) and [`decisions/32-drift-log.md`](../decisions/32-drift-log.md).

Evidence: [`evidence/lab12/22-storage-run.txt`](../evidence/lab12/22-storage-run.txt).
