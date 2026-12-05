// What each tab shows and how to judge a value (decisions/23-chart-status-zones.md).
import type { Domain, Reading } from './api';

export type Level = 'normal' | 'watch' | 'danger';
export type Trend = 'rising' | 'steady' | 'falling';

export interface DomainInfo {
  tab: string; // tab label
  title: string; // card title
  unit: string;
  axisLabel: string;
  watchFrom: number; // values at or above this are "watch"
  dangerFrom: number; // values at or above this are "danger"
  axisMax: number; // the y-axis always reaches at least this, so the danger zone is always visible
  levelWords: Record<Level, string>; // what each level is called on this tab (short, fits a chip)
  phrases: { watch: [string, string]; danger: [string, string] }; // summary verb phrase, [one sensor, several]
  sensor: [string, string]; // singular, plural
  trendStep: number; // change over 15 minutes that counts as rising or falling
  trendWords: Record<Trend, string>;
  howToRead: string; // tab-specific part of the "How to read" note
}

export const DOMAINS: Record<Domain, DomainInfo> = {
  flood: {
    tab: 'Flood',
    title: 'Drain water level',
    unit: 'cm',
    axisLabel: 'Water level (cm)',
    // Same lines as api/alerts.py (#25): a flood warning opens at 60 cm and closes below 50 cm.
    watchFrom: 50,
    dangerFrom: 60,
    axisMax: 80,
    levelWords: { normal: 'Normal', watch: 'Watch', danger: 'Warning' },
    phrases: { watch: ['is near the warning line', 'are near the warning line'], danger: ['is over the warning line', 'are over the warning line'] },
    sensor: ['drain', 'drains'],
    trendStep: 3,
    trendWords: { rising: 'Rising', steady: 'Steady', falling: 'Falling' },
    howToRead: 'Red: flood warning (60 cm or more), the same line as the alerts. Amber: watch it.',
  },
  air_quality: {
    tab: 'Air',
    title: 'Air quality (PM2.5)',
    unit: 'µg/m³',
    axisLabel: 'PM2.5 (µg/m³)',
    // US EPA PM2.5 categories: above 35.4 is unhealthy for sensitive groups, above 55.4 unhealthy.
    watchFrom: 35.5,
    dangerFrom: 55.5,
    axisMax: 80,
    levelWords: { normal: 'Acceptable', watch: 'At risk', danger: 'Unhealthy' },
    phrases: { watch: ['is unhealthy for sensitive groups', 'are unhealthy for sensitive groups'], danger: ['is unhealthy for everyone', 'are unhealthy for everyone'] },
    sensor: ['air sensor', 'air sensors'],
    trendStep: 5,
    trendWords: { rising: 'Worsening', steady: 'Steady', falling: 'Improving' },
    howToRead: 'Higher is worse. At risk: unhealthy for children, older people and anyone with asthma. Unhealthy: for everyone. Indicative only: the categories are set for 24-hour averages; these are one-minute readings.',
  },
  waste: {
    tab: 'Bins',
    title: 'Bin fill level',
    unit: '%',
    axisLabel: 'Fill level (%)',
    // Team assumption (to align with waste routes, #33): 70 % collect soon, 90 % collect now.
    watchFrom: 70,
    dangerFrom: 90,
    axisMax: 100,
    levelWords: { normal: 'OK', watch: 'Collect soon', danger: 'Collect now' },
    phrases: { watch: ['needs collecting soon', 'need collecting soon'], danger: ['needs collecting now', 'need collecting now'] },
    sensor: ['bin', 'bins'],
    trendStep: 3,
    trendWords: { rising: 'Filling', steady: 'Steady', falling: 'Emptied' },
    howToRead: 'Amber: collect soon (70 %). Red: collect now (90 %).',
  },
};

// On every tab, going up is the bad direction: more water, dirtier air, fuller bin.
export const TREND_TONE: Record<Trend, 'bad' | 'neutral' | 'good'> = { rising: 'bad', steady: 'neutral', falling: 'good' };

export const TAB_ORDER: Domain[] = ['flood', 'air_quality', 'waste'];

export function levelOf(info: DomainInfo, value: number): Level {
  if (value >= info.dangerFrom) return 'danger';
  if (value >= info.watchFrom) return 'watch';
  return 'normal';
}

// Compare the newest reading with the one closest to 15 minutes before it. null = not enough history yet.
export function trendOf(info: DomainInfo, readings: Reading[]): Trend | null {
  if (readings.length < 2) return null;
  const newest = readings[readings.length - 1];
  const target = Date.parse(newest.ts) - 15 * 60 * 1000;
  const earlier = readings.find((r) => Date.parse(r.ts) >= target) ?? readings[0];
  if (earlier === newest) return null;
  const change = newest.value - earlier.value;
  if (change >= info.trendStep) return 'rising';
  if (change <= -info.trendStep) return 'falling';
  return 'steady';
}

// One short sentence that answers "is everything OK?". It gives the verdict only and points to the list,
// which already shows each place and value.
export function summarise(info: DomainInfo, byDevice: Record<string, Reading[]>): { level: Level; text: string } | null {
  const values = Object.values(byDevice).filter((rs) => rs.length > 0).map((rs) => rs[rs.length - 1].value);
  if (values.length === 0) return null;
  const say = (n: number, phrase: [string, string]) =>
    `${n} ${n === 1 ? info.sensor[0] : info.sensor[1]} ${n === 1 ? phrase[0] : phrase[1]}. See the list.`;

  const danger = values.filter((v) => levelOf(info, v) === 'danger').length;
  if (danger > 0) return { level: 'danger', text: say(danger, info.phrases.danger) };
  const watch = values.filter((v) => levelOf(info, v) === 'watch').length;
  if (watch > 0) return { level: 'watch', text: say(watch, info.phrases.watch) };
  const all = values.length === 1 ? `The ${info.sensor[0]} is` : `All ${values.length} ${info.sensor[1]} are`;
  const word = info.levelWords.normal;
  return { level: 'normal', text: `${all} ${word === word.toUpperCase() ? word : word.toLowerCase()}.` }; // "OK" stays "OK"
}

// "fl-asylum-down-001" → "Asylum Down": officials see places, not codes.
export function placeOf(deviceId: string): string {
  const parts = deviceId.split('-').slice(1, -1); // drop the domain code (fl, aq, wb) and the number
  return parts.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

// Labels for a set of sensors: just the place, or "Makola · bin 2" when a place has more than one.
export function sensorLabels(info: DomainInfo, ids: string[]): Record<string, string> {
  const perPlace: Record<string, number> = {};
  for (const id of ids) perPlace[placeOf(id)] = (perPlace[placeOf(id)] ?? 0) + 1;
  return Object.fromEntries(ids.map((id) => {
    const place = placeOf(id);
    const number = Number(id.split('-').pop());
    return [id, perPlace[place] > 1 ? `${place} · ${info.sensor[0]} ${number}` : place];
  }));
}

// Times on the dashboard are Accra times (GMT all year).
export function accraTime(date: Date | number): string {
  return new Date(date).toLocaleTimeString('en-GB', { timeZone: 'Africa/Accra', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
