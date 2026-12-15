/** Checks that what the server sent has the contract's shape, so one odd item can't break a screen. */
import type { Alert, Forecast, HourlyPoint, Reading } from './types';

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null;
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isStr = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const isTime = (x: unknown): x is string => isStr(x) && !Number.isNaN(Date.parse(x));

const DOMAINS = ['air_quality', 'waste', 'flood'];

export function isReading(x: unknown): x is Reading {
  return (
    isObj(x) &&
    isStr(x.device_id) &&
    DOMAINS.includes(x.domain as string) &&
    ['pm25', 'fill_pct', 'water_level_cm'].includes(x.metric as string) &&
    isNum(x.value) &&
    isTime(x.ts)
  );
}

export function isHourlyPoint(x: unknown): x is HourlyPoint {
  return isObj(x) && isStr(x.device_id) && isTime(x.hour) && isNum(x.avg) && isNum(x.min) && isNum(x.max);
}

export function isAlert(x: unknown): x is Alert {
  return (
    isObj(x) &&
    isStr(x.id) &&
    ['flood_warning', 'anomaly', 'bin_due'].includes(x.kind as string) &&
    isStr(x.neighbourhood) &&
    isTime(x.opened_at) &&
    (x.status === 'open' || x.status === 'closed') &&
    typeof x.reason === 'string'
  );
}

export function isForecast(x: unknown): x is Forecast {
  return (
    isObj(x) &&
    isStr(x.station) &&
    Array.isArray(x.points) &&
    x.points.every((p: unknown) => isObj(p) && isTime(p.ts) && isNum(p.pm25))
  );
}
