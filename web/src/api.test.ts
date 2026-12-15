// The fetchers added for the 3D dashboard's pages (#136).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAllAlerts, fetchOpenData, fetchPredictions, fetchReports, toCsv } from './api';

afterEach(() => vi.unstubAllGlobals());

function answer(...bodies: unknown[]) {
  const fetchMock = vi.fn();
  for (const b of bodies) fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(b), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('fetchReports', () => {
  it('sends the cleaned admin token to GET /reports', async () => {
    const reports = [{ id: 'r1', category: 'waste', description: 'Bin overflowing', lat: 5.55, lon: -0.21, received_at: '2026-12-15T09:00:00Z' }];
    const fetchMock = answer(reports);
    expect(await fetchReports(' "abc" ')).toEqual(reports);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/reports$/);
    expect(init.headers.Authorization).toBe('Bearer abc');
  });

  it('says plainly when the token is wrong', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"error":"admin token required"}', { status: 401 })));
    await expect(fetchReports('nope')).rejects.toThrow('That admin token was not accepted.');
  });
});

describe('fetchPredictions', () => {
  it('asks for one station and horizon', async () => {
    const fetchMock = answer({ station: 'aq-madina-001', horizon_h: 48, model_version: 'pm25-hgb-v2', points: [] });
    expect((await fetchPredictions('aq-madina-001', 48)).model_version).toBe('pm25-hgb-v2');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/predictions\/pm25\?station=aq-madina-001&horizon_h=48$/);
  });
});

describe('fetchAllAlerts', () => {
  it('joins open and closed alerts, newest first', async () => {
    answer(
      [{ id: 'a', opened_at: '2026-12-14T05:28:00Z', status: 'open' }],
      [{ id: 'b', opened_at: '2026-12-14T14:52:00Z', status: 'closed' }, { id: 'c', opened_at: '2026-12-13T10:00:00Z', status: 'closed' }],
    );
    expect((await fetchAllAlerts()).map((a) => a.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('open data', () => {
  it('asks for a domain and passes dates only when given', async () => {
    const fetchMock = answer([], []);
    await fetchOpenData('flood');
    await fetchOpenData('waste', new Date('2026-12-01T00:00:00Z'));
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/open-data\/flood\?$/);
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/open-data\/waste\?from=2026-12-01T00%3A00%3A00.000Z$/);
  });

  it('turns rows into one CSV line each', () => {
    const csv = toCsv([{ domain: 'air_quality', neighbourhood: 'madina', hour: '2026-12-14T10:00:00Z', avg: 24.5, min: 20, max: 30, count: 60, sources: ['openaq'] }]);
    expect(csv.split('\n')).toEqual([
      'domain,neighbourhood,hour,avg,min,max,count,sources',
      'air_quality,madina,2026-12-14T10:00:00Z,24.5,20,30,60,openaq',
    ]);
  });
});
