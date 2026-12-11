import { describe, expect, it } from 'vitest';
import { timeTicks } from './LiveChart';

const at = (hhmm: string) => Date.parse(`2026-12-05T${hhmm}:00Z`);

describe('timeTicks', () => {
  it('labels every 10 minutes across a full hour', () => {
    expect(timeTicks(at('21:00'), at('22:00'))).toHaveLength(7);
  });
  it('still labels a short span, such as 8 minutes after a restart', () => {
    expect(timeTicks(at('21:52'), at('22:00'))).toEqual([at('21:52'), at('21:54'), at('21:56'), at('21:58'), at('22:00')]);
  });
});
