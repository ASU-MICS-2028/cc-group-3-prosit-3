import { describe, expect, it } from 'vitest';
import type { Alert } from './api';
import { chooseTab, defaultTab, seasonTab } from './season';

const floodAlert: Alert = {
  id: 'a1', kind: 'flood_warning', domain: 'flood', neighbourhood: 'nima', device_id: 'fl-nima-001',
  opened_at: '2026-01-10T12:00:00Z', status: 'open', reason: 'Drain level 69 cm, at or above the 60 cm warning line',
};

describe('seasonTab', () => {
  it('shows Air in the harmattan (Dec, Jan, Feb)', () => {
    expect([12, 1, 2].map(seasonTab)).toEqual(['air_quality', 'air_quality', 'air_quality']);
  });
  it('shows Flood in both rainy seasons (Apr–Jul, Sep–Nov)', () => {
    expect([4, 5, 6, 7, 9, 10, 11].every((m) => seasonTab(m) === 'flood')).toBe(true);
  });
  it('shows Bins in the drier gaps (Mar, Aug)', () => {
    expect([3, 8].map(seasonTab)).toEqual(['waste', 'waste']);
  });
});

describe('defaultTab', () => {
  const january = new Date('2026-01-15T09:00:00Z');

  it('follows the season when no alert is open', () => {
    expect(defaultTab(january, [])).toBe('air_quality');
  });
  it('puts Flood first in the harmattan if a flood alert is open', () => {
    expect(defaultTab(january, [floodAlert])).toBe('flood');
  });
  it('ignores closed flood alerts', () => {
    expect(defaultTab(january, [{ ...floodAlert, status: 'closed' }])).toBe('air_quality');
  });
  it("follows the admin's season over the month", () => {
    expect(defaultTab(january, [], 'rainy')).toBe('flood');
    expect(defaultTab(january, [], 'dry')).toBe('waste');
    expect(defaultTab(january, [], 'auto')).toBe('air_quality');
  });
  it("still puts an open flood alert above the admin's season", () => {
    expect(chooseTab(january, [floodAlert], 'dry')).toEqual({ tab: 'flood', reason: 'flood-alert' });
    expect(chooseTab(january, [], 'dry')).toEqual({ tab: 'waste', reason: 'admin' });
  });
  it('opens Flood when rain is expected, unless an admin has set the season', () => {
    expect(chooseTab(january, [], 'auto', true)).toEqual({ tab: 'flood', reason: 'rain' });
    expect(chooseTab(january, [], 'dry', true)).toEqual({ tab: 'waste', reason: 'admin' });
  });
  it('uses Accra time at the turn of the month (GMT, no daylight saving)', () => {
    expect(defaultTab(new Date('2026-03-31T23:59:00Z'), [])).toBe('waste'); // still March
    expect(defaultTab(new Date('2026-04-01T00:00:00Z'), [])).toBe('flood'); // April: rains
  });
});

import { cleanToken } from './api';

describe('cleanToken', () => {
  it('accepts the bare token, the whole env line, quotes and stray spaces', () => {
    expect(cleanToken('abc123')).toBe('abc123');
    expect(cleanToken('ADMIN_TOKEN=abc123')).toBe('abc123');
    expect(cleanToken('  "abc123" ')).toBe('abc123');
  });
});
