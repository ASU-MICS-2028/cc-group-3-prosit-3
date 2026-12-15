/** What a drain level means, from the same lines as api/alerts.py. */
import { FLOOD_CLEAR_CM, FLOOD_WARN_CM } from '../config';
import type { Alert } from '../data/types';
import type { Tone } from './air';

export interface DrainState {
  id: 'normal' | 'watch' | 'warning';
  label: string;
  tone: Tone;
  meaning: string;
  advice: string[];
}

const NORMAL: DrainState = {
  id: 'normal',
  label: 'Normal',
  tone: 'good',
  meaning: 'Water in the drain is well below the warning line.',
  advice: [
    'Keep drains clear: never put rubbish in them. Blocked drains are a main cause of street flooding.',
    'Report a blocked or broken drain from the Report tab.',
  ],
};

const WATCH: DrainState = {
  id: 'watch',
  label: 'Watch',
  tone: 'poor',
  meaning: `Water is up but still under the ${FLOOD_WARN_CM} cm warning line.`,
  advice: [
    'Keep an eye on the drain if it is raining.',
    'Move things you need off the floor if your home has flooded before.',
  ],
};

const WARNING: DrainState = {
  id: 'warning',
  label: 'Flood warning',
  tone: 'bad',
  meaning: `Water is at or above the ${FLOOD_WARN_CM} cm warning line. Streets nearby may flood.`,
  advice: [
    'Do not walk, ride or drive through moving water. Even shallow water can knock you over.',
    'Keep children away from drains and gutters.',
    'Move valuables, documents and electrics off the floor.',
    'Check on neighbours who may need help to move.',
  ],
};

export function drainState(levelCm: number): DrainState {
  if (levelCm >= FLOOD_WARN_CM) return WARNING;
  if (levelCm >= FLOOD_CLEAR_CM - 10) return WATCH;
  return NORMAL;
}

/** Advice when the water is rising fast (an open "anomaly" alert). */
export const RISING_ADVICE = [
  'Water is rising fast. Get ready to move to higher ground if it keeps coming up.',
  'Keep children away from drains and gutters.',
];

/** Alerts of each kind opened in an area in the 7 days before `now`. */
export function weekCounts(alerts: Alert[], area: string, now: Date): Record<Alert['kind'], number> {
  const since = now.getTime() - 7 * 86_400_000;
  const counts: Record<Alert['kind'], number> = { flood_warning: 0, anomaly: 0, bin_due: 0 };
  for (const a of alerts) {
    const t = Date.parse(a.opened_at);
    if (a.neighbourhood === area && t >= since && t <= now.getTime()) counts[a.kind] += 1;
  }
  return counts;
}
