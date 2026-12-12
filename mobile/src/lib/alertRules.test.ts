import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLOOD_CLEAR_CM, FLOOD_WARN_CM, RISE_CM, RISE_SETTLED_CM, RISE_WINDOW_MIN } from '../config';
import { ruleFor } from './alertRules';

/** The numbers residents are told must be the numbers api/alerts.py really uses. */
describe('alert rules shown to residents', () => {
  const source = readFileSync(resolve(__dirname, '../../../api/alerts.py'), 'utf8');
  const pair = (names: string) =>
    new RegExp(`${names} = ([\\d, ]+)`).exec(source)?.[1].split(',').map(Number);

  it('use the same numbers as api/alerts.py', () => {
    expect(pair('WARN_CM, CLEAR_CM')).toEqual([FLOOD_WARN_CM, FLOOD_CLEAR_CM]);
    expect(pair('RISE_CM, SETTLED_CM, WINDOW_MIN')).toEqual([RISE_CM, RISE_SETTLED_CM, RISE_WINDOW_MIN]);
  });

  it('say those numbers in the explanation', () => {
    expect(ruleFor('flood_warning')).toContain(`${FLOOD_WARN_CM} cm`);
    expect(ruleFor('flood_warning')).toContain(`${FLOOD_CLEAR_CM} cm`);
    expect(ruleFor('anomaly')).toContain(`${RISE_CM} cm`);
    expect(ruleFor('anomaly')).toContain(`${RISE_WINDOW_MIN} minutes`);
  });

  it('has an explanation for every kind of alert', () => {
    for (const kind of ['flood_warning', 'anomaly', 'bin_due'] as const) {
      expect(ruleFor(kind).length).toBeGreaterThan(20);
    }
  });
});
