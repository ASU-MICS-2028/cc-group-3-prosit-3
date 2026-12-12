import type { CitizenReport } from '../api/types';
import { REPORTS_KEY } from '../reports/outbox';
import { sendReport } from '../reports/sendReport';
import { useOutbox, type OutboxConfig, type OutboxState } from './useOutbox';

const REPORTS: OutboxConfig<CitizenReport> = {
  storageKey: REPORTS_KEY,
  send: sendReport,
  keepWhenSent: ({ category }) => ({ category }),
};

export const useReportOutbox = (): OutboxState<CitizenReport> => useOutbox(REPORTS);
