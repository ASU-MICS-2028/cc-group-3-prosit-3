import { describe, expect, it } from 'vitest';
import type { CitizenReport } from '../api/types';
import { fakeFetch, memoryStore, networkDown, neverAnswers, NOW, respondJson } from '../test/fixtures';
import {
  newItem,
  readOutbox,
  REPORTS_KEY,
  replaceItem,
  waiting,
  writeOutbox,
  type OutboxItem,
} from './outbox';
import { NO_SERVER, sendReport, type SendOptions } from './sendReport';

const REPORT: CitizenReport = { category: 'waste', description: 'Bin overflowing', lat: 5.548, lon: -0.209 };
const waitingItem = () => newItem(REPORT, NOW);

const options = (change: Partial<SendOptions>): SendOptions => ({
  apiUrl: 'http://api.test',
  timeoutMs: 1000,
  now: () => NOW,
  ...change,
});

describe('outbox storage', () => {
  it('keeps reports across app restarts', () => {
    const store = memoryStore();
    const item = waitingItem();

    expect(writeOutbox(store, REPORTS_KEY, [item])).toBe(true);
    expect(readOutbox(store, REPORTS_KEY)).toEqual([item]);
  });

  it('starts empty, and ignores a corrupted or foreign saved value', () => {
    const store = memoryStore();
    expect(readOutbox(store, REPORTS_KEY)).toEqual([]);

    store.setItem('smartcity:outbox', '{oops');
    expect(readOutbox(store, REPORTS_KEY)).toEqual([]);

    store.setItem('smartcity:outbox', JSON.stringify([{ hello: 1 }, waitingItem()]));
    expect(readOutbox(store, REPORTS_KEY)).toHaveLength(1);
  });

  it('reports when the phone cannot save', () => {
    expect(writeOutbox(null, REPORTS_KEY, [waitingItem()])).toBe(false);
  });

  it('replaces one item and lists the waiting ones', () => {
    const a = waitingItem();
    const b = { ...waitingItem(), localId: 'b' };
    const sent: OutboxItem = { ...a, status: 'sent', id: '42', sentAt: NOW.toISOString() };

    const items = replaceItem([a, b], sent);

    expect(items[0]).toEqual(sent);
    expect(waiting(items)).toEqual([b]);
  });
});

describe('sendReport', () => {
  it('marks a report sent and keeps the id the API returns', async () => {
    let posted: unknown;
    const fetchFn = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      posted = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ id: '17' }), { status: 201 });
    }) as typeof fetch;

    const result = await sendReport(waitingItem(), options({ fetchFn }));

    expect(posted).toEqual(REPORT);
    expect(result).toMatchObject({ status: 'sent', id: '17', sentAt: NOW.toISOString() });
  });

  it('keeps a report waiting when the phone is offline', async () => {
    const result = await sendReport(
      waitingItem(),
      options({ fetchFn: fakeFetch({ '/reports': networkDown }) }),
    );

    expect(result.status).toBe('waiting');
    expect(result).toMatchObject({ lastError: expect.stringMatching(/Can't reach/) });
  });

  it('keeps a report waiting when the database is down (503) or the server is too slow', async () => {
    const down = await sendReport(
      waitingItem(),
      options({ fetchFn: fakeFetch({ '/reports': respondJson({ error: 'database unavailable' }, 503) }) }),
    );
    const slow = await sendReport(waitingItem(), options({ fetchFn: neverAnswers, timeoutMs: 20 }));

    expect(down.status).toBe('waiting');
    expect(slow.status).toBe('waiting');
  });

  it('marks a refused report (400) with the server reason, so it is not retried', async () => {
    const fetchFn = fakeFetch({
      '/reports': respondJson({ error: "'other' is not one of ['flooding']" }, 400),
    });

    const result = await sendReport(waitingItem(), options({ fetchFn }));

    expect(result.status).toBe('refused');
    expect(result).toMatchObject({ reason: expect.stringContaining('is not one of') });
  });

  it('counts a stored report with an unreadable answer as sent, so it is not sent twice', async () => {
    const fetchFn = fakeFetch({ '/reports': () => new Response('not json', { status: 201 }) });

    const result = await sendReport(waitingItem(), options({ fetchFn }));

    expect(result).toMatchObject({ status: 'sent', id: 'unknown' });
  });

  it('sends nothing in sample mode and says why', async () => {
    const result = await sendReport(waitingItem(), options({ apiUrl: '' }));

    expect(result).toMatchObject({ status: 'waiting', lastError: NO_SERVER });
  });
});
