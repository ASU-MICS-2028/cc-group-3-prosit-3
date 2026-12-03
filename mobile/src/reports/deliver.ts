/** Sends one waiting item with a POST and says what happened to it. Shared by reports and flags. */
import { ApiError, requestJson } from '../api/http';
import type { OutboxItem, WaitingItem } from './outbox';

export interface SendOptions {
  /** Base URL of the API. Empty: sample mode, nothing is sent. */
  apiUrl: string;
  timeoutMs: number;
  fetchFn?: typeof fetch;
  now?: () => Date;
}

export interface DeliverOptions extends SendOptions {
  /** Path after the base URL, e.g. "/reports". */
  path: string;
  /** The JSON body to send: exactly what the contract allows, nothing more. */
  body: unknown;
  /** Plain-words message for sample mode ("kept on this phone"). */
  noServerMessage: string;
  /**
   * If set, a 404 means "the server can't take this yet" (an API that hasn't got the endpoint), not "refused":
   * the item keeps waiting and shows this message.
   */
  notFoundMessage?: string;
}

export async function deliver<P>(item: WaitingItem<P>, options: DeliverOptions): Promise<OutboxItem<P>> {
  if (!options.apiUrl) {
    return { ...item, lastError: options.noServerMessage };
  }

  const url = `${options.apiUrl.replace(/\/$/, '')}${options.path}`;
  const fetchFn = options.fetchFn ?? globalThis.fetch.bind(globalThis);
  const now = options.now?.() ?? new Date();

  try {
    const body = await requestJson(fetchFn, url, {
      method: 'POST',
      body: options.body,
      timeoutMs: options.timeoutMs,
    });
    return { ...core(item), status: 'sent', id: idFrom(body), sentAt: now.toISOString() };
  } catch (error) {
    if (!(error instanceof ApiError)) {
      return { ...item, lastError: 'Something went wrong. It will be tried again.' };
    }
    if (error.status !== undefined && error.status < 300) {
      // Stored, but the answer couldn't be read: sending again would make a duplicate.
      return { ...core(item), status: 'sent', id: 'unknown', sentAt: now.toISOString() };
    }
    if (error.status === 404 && options.notFoundMessage) {
      return { ...item, lastError: options.notFoundMessage };
    }
    if (error.retryable) {
      return { ...item, lastError: error.message };
    }
    const reason = error.detail ? `${error.message} (${error.detail})` : error.message;
    return { ...core(item), status: 'refused', reason };
  }
}

/** The API answers 201 {"id": "..."}. An answer without one still means the item was stored. */
function idFrom(body: unknown): string {
  if (typeof body === 'object' && body !== null && 'id' in body && typeof body.id === 'string') {
    return body.id;
  }
  return 'unknown';
}

function core<P>(item: WaitingItem<P>) {
  const { localId, payload, createdAt } = item;
  return { localId, payload, createdAt };
}
