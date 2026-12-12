/** Sends one waiting report with POST /reports. */
import type { CitizenReport } from '../api/types';
import { deliver, type SendOptions } from './deliver';
import type { OutboxItem, WaitingItem } from './outbox';

export type { SendOptions } from './deliver';

export const NO_SERVER =
  'This app is showing sample data, so it has no server to send to. The report is kept on this phone.';

export function sendReport(
  item: WaitingItem<CitizenReport>,
  options: SendOptions,
): Promise<OutboxItem<CitizenReport>> {
  return deliver(item, {
    ...options,
    path: '/reports',
    body: item.payload,
    noServerMessage: NO_SERVER,
    keepWhenSent: ({ category }) => ({ category }),
  });
}
