/**
 * Runs the app's own sending code against a real API. Skipped unless LIVE_API_URL is set.
 * Used by evidence/lab13/34-live-run.sh, which stops and starts the API between phases:
 *   LIVE_API_URL=http://localhost:8000 LIVE_PHASE=up|queue|resend|refused npx vitest run src/reports/live.test.ts
 * `queue` saves its waiting report to LIVE_STATE so `resend` can send the same one after the API is back.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CitizenReport } from '../api/types';
import { newItem, type OutboxItem } from './outbox';
import { sendReport } from './sendReport';

const API = process.env.LIVE_API_URL ?? '';
const PHASE = process.env.LIVE_PHASE ?? '';
const STATE = process.env.LIVE_STATE ?? '/tmp/smartcity-live-outbox.json';

type Waiting = Extract<OutboxItem, { status: 'waiting' }>;

const report = (description: string): CitizenReport => ({
  category: 'flooding',
  description,
  lat: 5.566,
  lon: -0.206,
});
const send = (item: Waiting) => sendReport(item, { apiUrl: API, timeoutMs: 5000 });
const show = (label: string, item: OutboxItem) => console.log(`${label}: ${JSON.stringify(item)}`);

describe.skipIf(!API)('live: POST /reports on a running API', () => {
  it.runIf(PHASE === 'up')('sends a report and gets its id', async () => {
    const result = await send(newItem(report('Live test: drain blocked (sent)'), new Date()) as Waiting);
    show('sent', result);
    expect(result.status).toBe('sent');
  });

  it.runIf(PHASE === 'queue')('keeps the report waiting while the API is down', async () => {
    const result = await send(newItem(report('Live test: made while offline'), new Date()) as Waiting);
    show('while API down', result);
    expect(result.status).toBe('waiting');
    writeFileSync(STATE, JSON.stringify(result));
  });

  it.runIf(PHASE === 'resend')('sends the waiting report once the API is back', async () => {
    const saved = JSON.parse(readFileSync(STATE, 'utf8')) as Waiting;
    const result = await send(saved);
    show('after API back', result);
    expect(result.status).toBe('sent');
  });

  it.runIf(PHASE === 'refused')('marks a report the API refuses, with its reason', async () => {
    // The app's own check stops this before sending; this checks the app copes if the server refuses anyway.
    const bad = { ...report('Live test: bad category'), category: 'earthquake' } as unknown as CitizenReport;
    const result = await send(newItem(bad, new Date()) as Waiting);
    show('refused', result);
    expect(result.status).toBe('refused');
  });
});
