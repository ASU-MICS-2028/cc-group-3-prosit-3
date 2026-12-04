/** Runtime checks: the server's data is not trusted until it matches the contract. */
import type { Alert, Domain, Reading } from './types';

const DEVICE_ID = /^[a-z]+-[a-z0-9-]+-\d{3}$/;

/** What each domain must look like (the schema's oneOf). */
const DOMAIN_RULES: Record<Domain, { metric: string; unit: string; prefix: string; max: number }> = {
  air_quality: { metric: 'pm25', unit: 'ug/m3', prefix: 'aq-', max: 1000 },
  waste: { metric: 'fill_pct', unit: '%', prefix: 'wb-', max: 100 },
  flood: { metric: 'water_level_cm', unit: 'cm', prefix: 'fl-', max: 1000 },
};

const ALERT_KINDS = new Set(['flood_warning', 'anomaly', 'bin_due']);

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null;
}

function isUtcTimestamp(x: unknown): x is string {
  return typeof x === 'string' && x.endsWith('Z') && !Number.isNaN(Date.parse(x));
}

export function isReading(x: unknown): x is Reading {
  if (!isObject(x)) return false;

  const rules = DOMAIN_RULES[x.domain as Domain];
  if (!rules) return false;

  const validDevice =
    typeof x.device_id === 'string' && DEVICE_ID.test(x.device_id) && x.device_id.startsWith(rules.prefix);
  const validValue =
    typeof x.value === 'number' && Number.isFinite(x.value) && x.value >= 0 && x.value <= rules.max;
  const validSeq = Number.isInteger(x.seq) && (x.seq as number) >= 0;

  return (
    validDevice &&
    validValue &&
    validSeq &&
    x.metric === rules.metric &&
    x.unit === rules.unit &&
    isUtcTimestamp(x.ts)
  );
}

/** Only open alerts with a reason are shown: the reason is what residents read. */
export function isOpenAlert(x: unknown): x is Alert {
  if (!isObject(x)) return false;

  return (
    typeof x.id === 'string' &&
    ALERT_KINDS.has(x.kind as string) &&
    typeof x.neighbourhood === 'string' &&
    typeof x.reason === 'string' &&
    x.reason.length > 0 &&
    typeof x.opened_at === 'string' &&
    !Number.isNaN(Date.parse(x.opened_at)) &&
    x.status === 'open'
  );
}
