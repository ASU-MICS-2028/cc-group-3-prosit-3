/** Test data and fakes shared by the unit tests. */

export const NOW = new Date('2026-12-01T10:00:00Z');

export function aReading(change: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    device_id: 'aq-nima-001',
    domain: 'air_quality',
    metric: 'pm25',
    value: 31,
    unit: 'ug/m3',
    ts: '2026-12-01T09:59:00Z',
    seq: 7,
    ...change,
  };
}

export function anAlert(change: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: '1',
    kind: 'flood_warning',
    domain: 'flood',
    neighbourhood: 'nima',
    opened_at: '2026-12-01T09:40:00Z',
    status: 'open',
    reason: 'Drain level 69 cm, at or above the 60 cm warning line',
    ...change,
  };
}

/** An in-memory stand-in for localStorage. */
export function memoryStore() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
  };
}

type Route = () => Response | Promise<Response>;

/** A fetch that answers by URL path. Unknown paths fail like a network error. */
export function fakeFetch(routes: Record<string, Route>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const route = routes[new URL(String(input)).pathname];
    if (!route) throw new TypeError('Failed to fetch');
    return route();
  }) as typeof fetch;
}

export const respondJson =
  (body: unknown, status = 200): Route =>
  () =>
    new Response(JSON.stringify(body), { status });

export const networkDown: Route = () => {
  throw new TypeError('Failed to fetch');
};

/** A fetch that never answers until aborted. */
export const neverAnswers = ((_input: RequestInfo | URL, init?: RequestInit) =>
  new Promise<Response>((_, reject) => {
    init?.signal?.addEventListener('abort', () => {
      reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    });
  })) as typeof fetch;
