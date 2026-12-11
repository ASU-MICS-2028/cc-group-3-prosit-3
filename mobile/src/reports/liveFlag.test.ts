/**
 * Runs the app's own flag and report sending code against a real API. Skipped unless LIVE_API_URL is set.
 *   LIVE_API_URL=http://localhost:8099 LIVE_ALERT_ID=<id of an open alert> LIVE_ADMIN_TOKEN=<token> npx vitest run src/reports/liveFlag.test.ts
 */
import { describe, expect, it } from 'vitest';
import { newItem } from './outbox';
import { sendFlag, type FlagPayload } from './sendFlag';
import { sendReport } from './sendReport';

const API = process.env.LIVE_API_URL ?? '';
const ALERT = process.env.LIVE_ALERT_ID ?? '';
const TOKEN = process.env.LIVE_ADMIN_TOKEN ?? '';
const options = { apiUrl: API, timeoutMs: 5000 };
const show = (label: string, value: unknown) => console.log(`${label}: ${JSON.stringify(value)}`);

describe.skipIf(!API || !ALERT)('live: flags and reports on a running API', () => {
  it('sends a flag with a comment, and the sent item forgets the comment', async () => {
    const payload: FlagPayload = { alertId: ALERT, comment: 'Live test: the drain here is dry' };
    const result = await sendFlag(newItem(payload, new Date()), options);
    show('flag sent', result);
    expect(result.status).toBe('sent');
    expect(JSON.stringify(result)).not.toContain('drain here is dry');
  });

  it('sends a flag with no comment', async () => {
    const result = await sendFlag(newItem<FlagPayload>({ alertId: ALERT }, new Date()), options);
    show('flag without comment', result);
    expect(result.status).toBe('sent');
  });

  it('keeps a flag for an alert the server does not know waiting (404), not refused', async () => {
    const unknown = '00000000-0000-0000-0000-000000000000';
    const result = await sendFlag(newItem<FlagPayload>({ alertId: unknown }, new Date()), options);
    show('flag for unknown alert', result);
    expect(result.status).toBe('waiting');
  });

  it('sends a report, and the sent item forgets its text and location', async () => {
    const report = {
      category: 'flooding' as const,
      description: 'Live test: secret words',
      lat: 5.566,
      lon: -0.206,
    };
    const result = await sendReport(newItem(report, new Date()), options);
    show('report sent', result);
    expect(result.status).toBe('sent');
    expect(JSON.stringify(result)).not.toMatch(/secret words|5\.566/);
  });

  it.runIf(TOKEN)('shows the two flags to an official', async () => {
    const response = await fetch(`${API}/alert-flags`, { headers: { Authorization: `Bearer ${TOKEN}` } });
    const body = (await response.json()) as unknown;
    show('GET /alert-flags', body);
    expect(response.status).toBe(200);
    expect(JSON.stringify(body)).toContain('drain here is dry');
  });
});
