import type { CitizenReport } from '../api/types';
import { ReportForm } from '../components/ReportForm';
import { ReportList } from '../components/ReportList';
import type { OutboxItem } from '../reports/outbox';

interface ReportScreenProps {
  neighbourhood: string;
  now: Date;
  outbox: {
    items: OutboxItem[];
    sending: boolean;
    saved: boolean;
    submit: (report: CitizenReport) => void;
    sendNow: () => void;
  };
}

export function ReportScreen({ neighbourhood, now, outbox }: ReportScreenProps) {
  return (
    <>
      <ReportForm neighbourhood={neighbourhood} onSubmit={outbox.submit} />
      {!outbox.saved && (
        <p className="note" role="alert">
          This phone isn&apos;t letting the app save reports, so a report made offline could be lost. Send it
          while you have signal.
        </p>
      )}
      <ReportList items={outbox.items} sending={outbox.sending} now={now} onSendNow={outbox.sendNow} />
    </>
  );
}
