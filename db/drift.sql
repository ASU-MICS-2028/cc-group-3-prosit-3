-- Drift log (#32, Lab 13 Part E): every PM2.5 forecast the API served (or the replay logged) next to what was
-- measured later, so the error can be followed over time. Safe to run again. Needs api/schema.sql (predictions)
-- and db/schema.sql (air_quality_hourly). Decision: decisions/32-drift-log.md.
--
--   SELECT * FROM drift_daily WHERE model_version LIKE 'pm25-hgb-v2%' ORDER BY day;

-- One row per forecast hour that has a measured hourly mean, scored.
-- predictions stores when a forecast was served, not which hour of data it started from. The API writes a
-- forecast's 48 points in one statement, so they share served_at; the start (origin) is the first target hour
-- minus one hour, and the horizon is how far ahead each point was.
-- When the same hour was forecast several times, only the latest forecast in each range counts (1-24 h and
-- 25-48 h ahead), so hours people happened to look at often don't weigh more.
CREATE OR REPLACE VIEW prediction_errors AS
WITH batch AS (
  SELECT served_at, station, model_version, min(target_ts) - interval '1 hour' AS origin
  FROM predictions GROUP BY served_at, station, model_version
), scored AS (
  SELECT p.station, p.model_version, b.origin, p.target_ts,
         round(extract(epoch FROM p.target_ts - b.origin) / 3600)::int AS horizon_h,
         p.pm25 AS predicted, a.avg AS actual
  FROM predictions p
  JOIN batch b USING (served_at, station, model_version)
  JOIN air_quality_hourly a ON a.device_id = p.station AND a.hour = p.target_ts
)
SELECT DISTINCT ON (station, model_version, target_ts, horizon_range)
       station, model_version, horizon_range,
       origin, target_ts, horizon_h, predicted, round(actual::numeric, 1) AS actual,
       round(abs(predicted - actual)::numeric, 1) AS abs_error
FROM (SELECT *, CASE WHEN horizon_h <= 24 THEN '1-24 h' ELSE '25-48 h' END AS horizon_range FROM scored) s
ORDER BY station, model_version, target_ts, horizon_range, origin DESC;

-- Mean absolute error per day (Accra = UTC), per station, model version and range: the drift log's chart.
-- Retrain when it stays above 10.8 ug/m3, the naive baseline's error in #30's test: the model is then no
-- better than "same hour yesterday".
CREATE OR REPLACE VIEW drift_daily AS
SELECT date_trunc('day', target_ts)::date AS day, station, model_version, horizon_range,
       count(*) AS forecasts, round(avg(abs_error), 2) AS mae
FROM prediction_errors
GROUP BY day, station, model_version, horizon_range;
