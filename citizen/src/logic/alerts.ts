/** Plain words for each kind of alert: what it means and what to do. */
import { BIN_FULL_PCT, FLOOD_CLEAR_CM, FLOOD_WARN_CM, RISE_CM, RISE_WINDOW_MIN } from '../config';
import type { Alert, AlertKind, Reading } from '../data/types';
import { airBand, isAirAdvisory, type Tone } from './air';
import { RISING_ADVICE } from './drains';
import { BIN_ADVICE, binName, binState } from './bins';
import { areaOfDevice } from './devices';

export interface AlertCopy {
  title: string;
  tone: Tone;
  rule: string;
  todo: string[];
}

export function copyFor(kind: AlertKind): AlertCopy {
  switch (kind) {
    case 'flood_warning':
      return {
        title: 'Flood warning',
        tone: 'bad',
        rule: `A drain sensor measured the water at or above ${FLOOD_WARN_CM} cm. The warning ends when it is back under ${FLOOD_CLEAR_CM} cm.`,
        todo: [
          'Do not walk, ride or drive through moving water.',
          'Keep children away from drains and gutters.',
          'Move valuables and documents off the floor.',
        ],
      };
    case 'anomaly':
      return {
        title: 'Water rising fast',
        tone: 'poor',
        rule: `A drain sensor saw the water rise ${RISE_CM} cm or more in ${RISE_WINDOW_MIN} minutes, often the first sign of a storm.`,
        todo: RISING_ADVICE,
      };
    case 'bin_due':
      return {
        title: 'Bin due for collection',
        tone: 'poor',
        rule: 'A bin is nearly full and due for collection.',
        todo: BIN_ADVICE,
      };
  }
}

/** Advice the app works out itself, where the API raises no alert: poor air and full bins. */
export interface Advisory {
  id: string;
  area: string;
  title: string;
  detail: string;
  tone: Tone;
  todo: string[];
}

export function advisories(readings: Reading[]): Advisory[] {
  const out: Advisory[] = [];
  for (const r of readings) {
    const area = areaOfDevice(r.device_id);
    if (r.domain === 'air_quality' && isAirAdvisory(r.value)) {
      const band = airBand(r.value);
      out.push({
        id: `air:${r.device_id}`,
        area,
        title: `Air: ${band.label.toLowerCase()}`,
        detail: `PM2.5 is ${Math.round(r.value)} µg/m³. ${band.meaning}`,
        tone: band.tone,
        todo: band.advice.slice(0, 2),
      });
    }
    if (r.domain === 'waste' && r.value >= BIN_FULL_PCT) {
      out.push({
        id: `bin:${r.device_id}`,
        area,
        title: `${binName(r.device_id).name} is ${binState(r.value).label.toLowerCase()}`,
        detail: `${Math.round(r.value)}% full.`,
        tone: 'poor',
        todo: BIN_ADVICE,
      });
    }
  }
  return out;
}

/** The reading an alert is about, if the app has it, so the card can say how things stand now. */
export function currentFor(alert: Alert, readings: Reading[]): Reading | undefined {
  return alert.device_id ? readings.find((r) => r.device_id === alert.device_id) : undefined;
}
