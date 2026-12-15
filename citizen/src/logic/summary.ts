/** Everything the Today screen says about one area, worked out from the city data in one place. */
import { AREAS } from '../config';
import type { Alert, CityData, Reading } from '../data/types';
import { airBand, type AirBand, type Tone } from './air';
import { advisories, copyFor, type Advisory } from './alerts';
import { binName, binState, type BinState } from './bins';
import { readingsIn } from './devices';
import { drainState, RISING_ADVICE, weekCounts, type DrainState } from './drains';
import { isStale } from './time';

export interface AreaSummary {
  area: string;
  name: string;
  air?: { reading: Reading; band: AirBand; stale: boolean };
  drain?: { reading: Reading; state: DrainState; rising: boolean; stale: boolean };
  bins: { reading: Reading; state: BinState; name: string; spot: string; stale: boolean }[];
  alerts: Alert[];
  advisories: Advisory[];
  headline: { title: string; detail: string; tone: Tone };
  todo: string[];
  week: Record<Alert['kind'], number>;
}

export const areaName = (id: string) => AREAS.find((a) => a.id === id)?.name ?? id;

export function summarise(area: string, city: CityData, now: Date): AreaSummary {
  const name = areaName(area);
  const mine = readingsIn(city.readings, area);
  const alerts = city.openAlerts.filter((a) => a.neighbourhood === area);
  const air = mine.find((r) => r.domain === 'air_quality');
  const drainR = mine.find((r) => r.domain === 'flood');
  const rising = alerts.some((a) => a.kind === 'anomaly');
  const warning = alerts.some((a) => a.kind === 'flood_warning');

  const s: AreaSummary = {
    area,
    name,
    air: air && { reading: air, band: airBand(air.value), stale: isStale(air.ts, now) },
    drain: drainR && {
      reading: drainR,
      state: drainState(drainR.value),
      rising,
      stale: isStale(drainR.ts, now),
    },
    bins: mine
      .filter((r) => r.domain === 'waste')
      .map((r) => ({
        reading: r,
        state: binState(r.value),
        ...binName(r.device_id),
        stale: isStale(r.ts, now),
      }))
      .sort((a, b) => b.reading.value - a.reading.value),
    alerts,
    advisories: advisories(mine.filter((r) => !isStale(r.ts, now))),
    headline: { title: `All calm in ${name}`, detail: 'Nothing here needs you right now.', tone: 'good' },
    todo: [],
    week: weekCounts([...city.openAlerts, ...city.closedAlerts], area, now),
  };

  const todo: string[] = [];
  const freshAir = s.air && !s.air.stale ? s.air : undefined;
  const fullBin = s.bins.find((b) => b.state.id === 'full' && !b.stale);

  if (warning) {
    s.headline = {
      title: `Flood warning in ${name}`,
      detail: 'A drain is at or above its warning line.',
      tone: 'bad',
    };
    todo.push(...copyFor('flood_warning').todo);
  } else if (rising) {
    s.headline = {
      title: 'Drain water rising fast',
      detail: `Water in ${name}'s drain jumped in a short time.`,
      tone: 'poor',
    };
    todo.push(...RISING_ADVICE);
  }
  if (freshAir && freshAir.band.tone !== 'good' && freshAir.band.tone !== 'fair') {
    if (!warning && !rising) {
      s.headline = {
        title: `Air is ${freshAir.band.label.toLowerCase()}`,
        detail: freshAir.band.meaning,
        tone: freshAir.band.tone,
      };
    }
    todo.push(freshAir.band.advice[0]);
  }
  if (fullBin) {
    if (s.headline.tone === 'good') {
      s.headline = {
        title: `${fullBin.name} is full`,
        detail: 'Hold on to your rubbish until it is emptied.',
        tone: 'poor',
      };
    }
    todo.push('Keep your rubbish bag at home until the full bin is emptied.');
  }
  if (todo.length === 0) {
    todo.push(
      freshAir ? freshAir.band.advice[0] : 'Keep drains clear: never put rubbish in them.',
      'Seen a blocked drain, overflowing bin or smoke? Report it from the Report tab.',
    );
  }
  s.todo = [...new Set(todo)].slice(0, 4);
  return s;
}

/** All areas with an air reading, cleanest first, for the City view. */
export function rankByAir(
  city: CityData,
  now: Date,
): { area: string; name: string; reading: Reading; stale: boolean }[] {
  return AREAS.flatMap((a) => {
    const r = readingsIn(city.readings, a.id, 'air_quality')[0];
    return r ? [{ area: a.id, name: a.name, reading: r, stale: isStale(r.ts, now) }] : [];
  }).sort((a, b) => Number(a.stale) - Number(b.stale) || a.reading.value - b.reading.value);
}
