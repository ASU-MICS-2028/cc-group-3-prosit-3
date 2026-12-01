import { describe, expect, it } from 'vitest';
import { NOW } from '../test/fixtures';
import { neighbourhoodName, neighbourhoodOfDevice } from './neighbourhood';
import { isStale, timeAgo } from './time';

describe('neighbourhood', () => {
  it('reads the neighbourhood from a device id, including two-word names', () => {
    expect(neighbourhoodOfDevice('aq-asylum-down-001')).toBe('asylum-down');
    expect(neighbourhoodOfDevice('wb-makola-002')).toBe('makola');
  });

  it('shows a display name, or the id when unknown', () => {
    expect(neighbourhoodName('asylum-down')).toBe('Asylum Down');
    expect(neighbourhoodName('osu')).toBe('osu');
  });
});

describe('time', () => {
  it('marks a reading stale after 10 minutes', () => {
    expect(isStale('2026-12-01T09:50:00Z', NOW)).toBe(false);
    expect(isStale('2026-12-01T09:49:00Z', NOW)).toBe(true);
  });

  it.each([
    ['2026-12-01T09:56:00Z', '4 min'],
    ['2026-12-01T07:00:00Z', '3 h'],
    ['2026-11-28T10:00:00Z', '3 days'],
  ])('says %s was %s ago', (ts, expected) => {
    expect(timeAgo(ts, NOW)).toBe(expected);
  });
});
