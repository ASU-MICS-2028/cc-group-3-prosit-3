/** Sends one waiting alert flag with POST /alerts/{id}/flags (decision 41-alert-flags). */
import { deliver, type SendOptions } from './deliver';
import type { OutboxItem, WaitingItem } from './outbox';

/** What the app keeps for a flag. Only `comment` is sent; `alertId` goes in the path. */
export interface FlagPayload {
  alertId: string;
  comment?: string;
}

export const NO_SERVER_FLAG =
  'This app is showing sample data, so it has no server to send to. Your flag is kept on this phone.';

export const NOT_YET =
  "The city server did not find this alert, or can't take flags yet. Your flag is kept on this phone and will be tried again.";

export function sendFlag(
  item: WaitingItem<FlagPayload>,
  options: SendOptions,
): Promise<OutboxItem<FlagPayload>> {
  const { alertId, comment } = item.payload;
  return deliver(item, {
    ...options,
    path: `/alerts/${encodeURIComponent(alertId)}/flags`,
    body: comment ? { comment } : {}, // exactly the AlertFlag schema
    noServerMessage: NO_SERVER_FLAG,
    keepWhenSent: ({ alertId }) => ({ alertId }),
    notFoundMessage: NOT_YET,
  });
}
