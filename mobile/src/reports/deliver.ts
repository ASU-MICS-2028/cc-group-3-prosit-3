/** Sends one waiting item with a POST and says what happened to it. Shared by reports and flags. */
import { ApiError, requestJson } from '../api/http';
import type { KeepWhenSent, OutboxItem, WaitingItem } from './outbox';

export interface SendOptions {
  /** Base URL of the API. Empty: sample mode, nothing is sent. */
  apiUrl: string;
  timeoutMs: number;
  fetchFn?: typeof fetch;
  now?: () => Date;
}

export interface DeliverOptions<P> extends SendOptions {
  /** Path after the base URL, e.g. "/reports". */
  path: string;
  /** The JSON body to send: exactly what the contract allows, nothing more. */
  body: unknown;
  /** Plain-words message for sample mode ("kept on this phone"). */
  noServerMessage: string;
  /** What to keep once sent: the text and location of a report must not stay on a shared phone. */
  keepWhenSent: KeepWhenSent<P>;
  /**
   * If set, a 404 means "the server can't take this yet" (an API that hasn't got the endpoint), not "refused":
   * the item keeps waiting and shows this message.
   */
  notFoundMessage?: string;
}

export async function deliver<P>(item: WaitingItem<P>, options: DeliverOptions<P>): Promise<OutboxItem<P>> {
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
    const id = idFrom(body);
    if (!id) {
      // A 2xx without the API's {"id"} may be a Wi-Fi login page, not our server: keep the item.
      return { ...item, lastError: 'The answer did not look like the city server. It will be tried again.' };
    }
    return {
      localId: item.localId,
      createdAt: item.createdAt,
      payload: options.keepWhenSent(item.payload),
      status: 'sent',
      id,
      sentAt: now.toISOString(),
    };
  } catch (error) {
    if (!(error instanceof ApiError)) {
      return { ...item, lastError: 'Something went wrong. It will be tried again.' };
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

/** The API answers 201 {"id": "..."}. Anything else is not proof the item was stored. */
function idFrom(body: unknown): string | undefined {
  if (typeof body === 'object' && body !== null && 'id' in body && typeof body.id === 'string') {
    return body.id || undefined;
  }
  return undefined;
}

function core<P>(item: WaitingItem<P>) {
  const { localId, payload, createdAt } = item;
  return { localId, payload, createdAt };
}
