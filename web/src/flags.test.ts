import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchFlags } from './api';
import { whenSent } from './FlagsPanel';

afterEach(() => vi.unstubAllGlobals());

describe('fetchFlags', () => {
  it('sends the cleaned admin token and returns the flags', async () => {
    const flags = [{ id: 'f1', alert_id: 'a1', alert_kind: 'flood_warning', neighbourhood: 'Nima', created_at: '2026-12-14T15:02:00Z' }];
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(flags), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await fetchFlags('ADMIN_TOKEN=abc ')).toEqual(flags);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/alert-flags$/);
    expect(init.headers.Authorization).toBe('Bearer abc');
  });

  it('says plainly when the token is wrong', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));
    await expect(fetchFlags('nope')).rejects.toThrow('That admin token was not accepted.');
  });
});

describe('whenSent', () => {
  it('shows the day and Accra time', () => {
    expect(whenSent('2026-12-14T15:02:00Z')).toBe('14 Dec, 15:02');
  });
});
