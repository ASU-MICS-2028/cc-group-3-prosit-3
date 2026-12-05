-- Time-series schema for the readings, from contracts/storage.md (#22).
-- Loaded on a fresh database by ingest/compose.yaml (local) and modules/timescaledb (AWS). Safe to run again:
--   psql -U smartcity -f db/schema.sql
-- The API makes its own tables (alerts, predictions, reports, settings) in api/schema.sql.
CREATE EXTENSION IF NOT EXISTS timescaledb;

-- Raw readings, one table per domain. (device_id, ts) is unique, so a repeat delivery is ignored.
CREATE TABLE IF NOT EXISTS air_quality (
  ts timestamptz NOT NULL, device_id text NOT NULL, neighbourhood text NOT NULL, source text NOT NULL,
  seq integer NOT NULL, pm25 double precision NOT NULL, battery_pct double precision,
  UNIQUE (device_id, ts));
CREATE TABLE IF NOT EXISTS waste (
  ts timestamptz NOT NULL, device_id text NOT NULL, neighbourhood text NOT NULL, source text NOT NULL,
  seq integer NOT NULL, fill_pct double precision NOT NULL, battery_pct double precision,
  UNIQUE (device_id, ts));
CREATE TABLE IF NOT EXISTS flood (
  ts timestamptz NOT NULL, device_id text NOT NULL, neighbourhood text NOT NULL, source text NOT NULL,
  seq integer NOT NULL, water_level_cm double precision NOT NULL, battery_pct double precision,
  UNIQUE (device_id, ts));

SELECT create_hypertable(t, 'ts', if_not_exists => TRUE) FROM unnest(ARRAY['air_quality', 'waste', 'flood']) AS t;

-- Hourly rollups per device: avg, min, max, count. Continuous aggregates, so TimescaleDB keeps them up to date.
-- materialized_only = false adds the newest, not yet stored hours from raw at query time, so they are never behind.
CREATE MATERIALIZED VIEW IF NOT EXISTS air_quality_hourly
  WITH (timescaledb.continuous, timescaledb.materialized_only = false) AS
  SELECT device_id, neighbourhood, time_bucket('1 hour', ts) AS hour,
         avg(pm25) AS avg, min(pm25) AS min, max(pm25) AS max, count(*) AS count
  FROM air_quality GROUP BY device_id, neighbourhood, hour WITH NO DATA;
CREATE MATERIALIZED VIEW IF NOT EXISTS waste_hourly
  WITH (timescaledb.continuous, timescaledb.materialized_only = false) AS
  SELECT device_id, neighbourhood, time_bucket('1 hour', ts) AS hour,
         avg(fill_pct) AS avg, min(fill_pct) AS min, max(fill_pct) AS max, count(*) AS count
  FROM waste GROUP BY device_id, neighbourhood, hour WITH NO DATA;
CREATE MATERIALIZED VIEW IF NOT EXISTS flood_hourly
  WITH (timescaledb.continuous, timescaledb.materialized_only = false) AS
  SELECT device_id, neighbourhood, time_bucket('1 hour', ts) AS hour,
         avg(water_level_cm) AS avg, min(water_level_cm) AS min, max(water_level_cm) AS max, count(*) AS count
  FROM flood GROUP BY device_id, neighbourhood, hour WITH NO DATA;

-- Every 30 minutes, store the hours from 3 days ago up to the last hour.
-- ponytail: readings that arrive more than 3 days late (a long backfill) are only in a rollup after a manual
--   CALL refresh_continuous_aggregate('air_quality_hourly', '<first backfilled hour>', '<last + 1 h>');
-- Only ever refresh the backfilled window: refreshing hours whose raw readings were already deleted empties them.
-- The window stays far inside the 90 days, so dropping old raw readings never empties a stored hour.
SELECT add_continuous_aggregate_policy(v, start_offset => INTERVAL '3 days', end_offset => INTERVAL '1 hour',
                                       schedule_interval => INTERVAL '30 minutes', if_not_exists => TRUE)
FROM unnest(ARRAY['air_quality_hourly', 'waste_hourly', 'flood_hourly']) AS v;

-- Raw readings are deleted after 90 days (whole 7-day chunks, so up to 97 days in practice). The hourly rollups are kept.
SELECT add_retention_policy(t, INTERVAL '90 days', if_not_exists => TRUE)
FROM unnest(ARRAY['air_quality', 'waste', 'flood']) AS t;
