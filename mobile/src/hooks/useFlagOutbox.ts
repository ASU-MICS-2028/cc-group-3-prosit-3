import { FLAGS_KEY } from '../reports/outbox';
import { sendFlag, type FlagPayload } from '../reports/sendFlag';
import { useOutbox, type OutboxConfig, type OutboxState } from './useOutbox';

const FLAGS: OutboxConfig<FlagPayload> = {
  storageKey: FLAGS_KEY,
  send: sendFlag,
  keepWhenSent: ({ alertId }) => ({ alertId }),
};

export const useFlagOutbox = (): OutboxState<FlagPayload> => useOutbox(FLAGS);
