/** Sends one waiting report with POST /reports and says what happened to it. */
import { ApiError, requestJson } from '../api/http';
import type { OutboxItem } from './outbox';

export interface SendOptions {
  /** Base URL of the API. Empty: sample mode, nothing is sent. */
  apiUrl: string;
  timeoutMs: number;
  fetchFn?: typeof fetch;
  now?: () => Date;
}

type Waiting = Extract<OutboxItem, { status: 'waiting' }>;

export const NO_SERVER =
  'This app is showing sample data, so it has no server to send to. The report is kept on this phone.';

export async function sendReport(item: Waiting, options: SendOptions): Promise<OutboxItem> {
  if (!options.apiUrl) {
    return { ...item, lastError: NO_SERVER };
  }

  const url = `${options.apiUrl.replace(/\/$/, '')}/reports`;
  const fetchFn = options.fetchFn ?? globalThis.fetch.bind(globalThis);
  const now = options.now?.() ?? new Date();

  try {
    const body = await requestJson(fetchFn, url, {
      method: 'POST',
      body: item.report,
      timeoutMs: options.timeoutMs,
    });
    return { ...withoutError(item), status: 'sent', id: reportId(body), sentAt: now.toISOString() };
  } catch (error) {
    if (!(error instanceof ApiError)) {
      return { ...item, lastError: 'Something went wrong. It will be tried again.' };
    }
    if (error.status !== undefined && error.status < 300) {
      // Stored, but the answer couldn't be read: sending again would make a duplicate.
      return { ...withoutError(item), status: 'sent', id: 'unknown', sentAt: now.toISOString() };
    }
    if (error.retryable) {
      return { ...item, lastError: error.message };
    }
    const reason = error.detail ? `${error.message} (${error.detail})` : error.message;
    return { ...withoutError(item), status: 'refused', reason };
  }
}

/** The API answers 201 {"id": "..."}. An answer without one still means the report was stored. */
function reportId(body: unknown): string {
  if (typeof body === 'object' && body !== null && 'id' in body && typeof body.id === 'string') {
    return body.id;
  }
  return 'unknown';
}

function withoutError(item: Waiting) {
  const { localId, report, createdAt } = item;
  return { localId, report, createdAt };
}
