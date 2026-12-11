/** Sends one waiting report with POST /reports and says what happened to it. */
import { ApiError, requestJson } from '../api/http';
import { sentFrom, type OutboxItem } from './outbox';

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
    const id = reportId(body);
    if (!id) {
      // A 2xx without the API's {"id"} may be a Wi-Fi login page, not our server: keep the report.
      return { ...item, lastError: 'The answer did not look like the city server. It will be tried again.' };
    }
    return sentFrom(item, id, now.toISOString());
  } catch (error) {
    if (!(error instanceof ApiError)) {
      return { ...item, lastError: 'Something went wrong. It will be tried again.' };
    }
    if (error.retryable) {
      return { ...item, lastError: error.message };
    }
    const reason = error.detail ? `${error.message} (${error.detail})` : error.message;
    return { ...withoutError(item), status: 'refused', reason };
  }
}

/** The API answers 201 {"id": "..."}. Anything else is not proof the report was stored. */
function reportId(body: unknown): string | undefined {
  if (typeof body === 'object' && body !== null && 'id' in body && typeof body.id === 'string') {
    return body.id || undefined;
  }
  return undefined;
}

function withoutError(item: Waiting) {
  const { localId, report, createdAt } = item;
  return { localId, report, createdAt };
}
