/**
 * What a PM2.5 number means and what to do about it.
 *
 * Bands use the US EPA PM2.5 breakpoints (2024), which are meant for 24-hour averages. The app applies them to the
 * latest reading as a rough guide and says so on screen. The advice follows the EPA's general guidance for each band.
 */

export type Tone = 'good' | 'fair' | 'poor' | 'bad' | 'severe';

export interface AirBand {
  id: 'good' | 'moderate' | 'sensitive' | 'unhealthy' | 'very-unhealthy' | 'hazardous';
  label: string;
  /** Upper bound in µg/m³ (inclusive). */
  upTo: number;
  tone: Tone;
  /** One line: what this means for people. */
  meaning: string;
  /** What to do, most useful first. */
  advice: string[];
}

export const AIR_BANDS: AirBand[] = [
  {
    id: 'good',
    label: 'Good',
    upTo: 9,
    tone: 'good',
    meaning: 'Clean air. A good time to be outside.',
    advice: ['Enjoy time outside.', 'Open windows to let fresh air in.'],
  },
  {
    id: 'moderate',
    label: 'Moderate',
    upTo: 35.4,
    tone: 'fair',
    meaning: 'Fine for most people. Very sensitive people may notice it.',
    advice: [
      'If you are unusually sensitive to air, take it easy on long or hard outdoor activity.',
      'Avoid burning rubbish: smoke adds to what you breathe.',
    ],
  },
  {
    id: 'sensitive',
    label: 'Unhealthy for sensitive groups',
    upTo: 55.4,
    tone: 'poor',
    meaning: 'Children, older people and people with asthma or heart conditions may feel it.',
    advice: [
      'Children, older people and anyone with asthma or a heart condition: cut down long or hard activity outside.',
      'Keep reliever inhalers close if you use one.',
      'Plan outdoor exercise for the cleaner hours in the forecast.',
    ],
  },
  {
    id: 'unhealthy',
    label: 'Unhealthy',
    upTo: 125.4,
    tone: 'bad',
    meaning: 'Everyone may start to feel it. Sensitive groups more so.',
    advice: [
      'Everyone: cut down long or hard activity outside. Take more breaks.',
      'Sensitive groups: keep outdoor time short and move activities indoors.',
      'Keep windows closed near busy roads and smoke.',
    ],
  },
  {
    id: 'very-unhealthy',
    label: 'Very unhealthy',
    upTo: 225.4,
    tone: 'severe',
    meaning: 'A health alert: everyone is more likely to be affected.',
    advice: [
      'Everyone: avoid long or hard activity outside.',
      'Sensitive groups: stay indoors and keep activity light.',
      'Keep windows and doors closed.',
    ],
  },
  {
    id: 'hazardous',
    label: 'Hazardous',
    upTo: Infinity,
    tone: 'severe',
    meaning: 'Emergency levels: everyone is at risk.',
    advice: ['Everyone: stay indoors and avoid activity outside.', 'Keep windows and doors closed.'],
  },
];

export function airBand(pm25: number): AirBand {
  return AIR_BANDS.find((b) => pm25 <= b.upTo) ?? AIR_BANDS[AIR_BANDS.length - 1];
}

/** True from "Unhealthy for sensitive groups" up: worth an advisory in the Alerts tab. */
export const isAirAdvisory = (pm25: number) => airBand(pm25).upTo > 35.4;

export interface ForecastSummary {
  /** The cleanest stretch of up to 3 hours in the forecast. */
  best: { from: string; to: string; avg: number };
  /** The worst hour. */
  worst: { ts: string; pm25: number };
  /** Whether the next few hours get better or worse than now. */
  trend: 'better' | 'worse' | 'steady';
}

/** Summarises an hourly forecast. `points` must be in time order; returns null with fewer than 3 points. */
export function summariseForecast(
  points: { ts: string; pm25: number }[],
  nowPm25?: number,
): ForecastSummary | null {
  if (points.length < 3) return null;
  const width = 3;
  let bestStart = 0;
  let bestAvg = Infinity;
  for (let i = 0; i + width <= points.length; i++) {
    const avg = mean(points.slice(i, i + width).map((p) => p.pm25));
    if (avg < bestAvg) {
      bestAvg = avg;
      bestStart = i;
    }
  }
  const worst = points.reduce((a, b) => (b.pm25 > a.pm25 ? b : a));
  const end = points[bestStart + width - 1];
  const next = mean(points.slice(0, 3).map((p) => p.pm25));
  const base = nowPm25 ?? points[0].pm25;
  const trend = next > base * 1.1 ? 'worse' : next < base * 0.9 ? 'better' : 'steady';
  return {
    best: {
      from: points[bestStart].ts,
      to: new Date(Date.parse(end.ts) + 3_600_000).toISOString(),
      avg: bestAvg,
    },
    worst: { ts: worst.ts, pm25: worst.pm25 },
    trend,
  };
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
