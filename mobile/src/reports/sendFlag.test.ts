import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLAG_MAX_CHARS } from '../config';
import { fakeFetch, networkDown, NOW, respondJson } from '../test/fixtures';
import { newItem } from './outbox';
import { NO_SERVER_FLAG, NOT_YET, sendFlag, type FlagPayload } from './sendFlag';

const flag = (payload: FlagPayload = { alertId: 'abc-123', comment: 'The drain is dry' }) =>
  newItem(payload, NOW);
const options = (change: Record<string, unknown> = {}) => ({
  apiUrl: 'http://api.test',
  timeoutMs: 1000,
  now: () => NOW,
  ...change,
});

describe('sendFlag', () => {
  it('posts only the comment to /alerts/{id}/flags and keeps the id it gets back', async () => {
    let url = '';
    let body: unknown;
    const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
      url = String(input);
      body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ id: '9' }), { status: 201 });
    }) as typeof fetch;

    const result = await sendFlag(flag(), options({ fetchFn }));

    expect(url).toBe('http://api.test/alerts/abc-123/flags');
    expect(body).toEqual({ comment: 'The drain is dry' }); // no alert id, no resident details in the body
    expect(result).toMatchObject({ status: 'sent', id: '9' });
  });

  it('sends an empty body when there is no comment, and escapes the id in the path', async () => {
    let url = '';
    let body: unknown;
    const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
      url = String(input);
      body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ id: '1' }), { status: 201 });
    }) as typeof fetch;

    await sendFlag(flag({ alertId: 'a/b c' }), options({ fetchFn }));

    expect(url).toBe('http://api.test/alerts/a%2Fb%20c/flags');
    expect(body).toEqual({});
  });

  it('keeps waiting, with an honest message, while the server has no flag endpoint yet (404)', async () => {
    const fetchFn = fakeFetch({ '/alerts/abc-123/flags': respondJson({ error: 'not found' }, 404) });

    const result = await sendFlag(flag(), options({ fetchFn }));

    expect(result).toMatchObject({ status: 'waiting', lastError: NOT_YET });
  });

  it('keeps waiting when offline, marks a refused flag (400), and says why in sample mode', async () => {
    const offline = await sendFlag(
      flag(),
      options({ fetchFn: fakeFetch({ '/alerts/abc-123/flags': networkDown }) }),
    );
    const refused = await sendFlag(
      flag(),
      options({
        fetchFn: fakeFetch({ '/alerts/abc-123/flags': respondJson({ error: 'comment too long' }, 400) }),
      }),
    );
    const sample = await sendFlag(flag(), options({ apiUrl: '' }));

    expect(offline.status).toBe('waiting');
    expect(refused).toMatchObject({ status: 'refused', reason: expect.stringContaining('comment too long') });
    expect(sample).toMatchObject({ status: 'waiting', lastError: NO_SERVER_FLAG });
  });
});

describe('matches the contract (AlertFlag, decision 41-alert-flags)', () => {
  const yaml = readFileSync(resolve(__dirname, '../../../contracts/api.openapi.yaml'), 'utf8');
  const block = yaml.slice(yaml.indexOf('    AlertFlag:'), yaml.indexOf('    AlertFlagRecord:'));

  it('allows only a comment, at the same length the app enforces', () => {
    const properties = [...block.matchAll(/^ {8}(\w+):/gm)].map((m) => m[1]);

    expect(block).toContain('additionalProperties: false');
    expect(properties).toEqual(['comment']);
    expect(Number(/maxLength: (\d+)/.exec(block)?.[1])).toBe(FLAG_MAX_CHARS);
  });
});
