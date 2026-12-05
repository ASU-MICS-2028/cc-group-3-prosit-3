import { useCallback, useEffect, useRef, useState } from 'react';
import { browserStore } from '../api/cache';
import type { CitizenReport } from '../api/types';
import { API_URL, OUTBOX_RETRY_MS, REQUEST_TIMEOUT_MS } from '../config';
import { newItem, readOutbox, replaceItem, waiting, writeOutbox, type OutboxItem } from '../reports/outbox';
import { sendReport } from '../reports/sendReport';

interface OutboxState {
  items: OutboxItem[];
  sending: boolean;
  /** False when the phone refused to save reports (storage full or blocked). */
  saved: boolean;
  submit: (report: CitizenReport) => void;
  sendNow: () => void;
}

/**
 * Keeps reports on the phone and sends the waiting ones: right after a report is made, when the app opens,
 * when the phone comes back online, and every OUTBOX_RETRY_MS while the app is open.
 */
export function useOutbox(): OutboxState {
  const [items, setItems] = useState<OutboxItem[]>(() => readOutbox(browserStore()));
  const [sending, setSending] = useState(false);
  const [saved, setSaved] = useState(true);
  const itemsRef = useRef(items);
  const busy = useRef(false);

  const update = useCallback((next: OutboxItem[]) => {
    itemsRef.current = next;
    setItems(next);
    setSaved(writeOutbox(browserStore(), next));
  }, []);

  const flush = useCallback(async () => {
    if (busy.current || waiting(itemsRef.current).length === 0) return;
    busy.current = true;
    setSending(true);
    try {
      // One at a time, oldest first, so a report the resident made earlier is never overtaken.
      for (const item of waiting(itemsRef.current)) {
        const result = await sendReport(item, { apiUrl: API_URL, timeoutMs: REQUEST_TIMEOUT_MS });
        update(replaceItem(itemsRef.current, result));
        if (result.status === 'waiting') break; // offline or server down: the rest would fail the same way
      }
    } finally {
      busy.current = false;
      setSending(false);
    }
  }, [update]);

  const submit = useCallback(
    (report: CitizenReport) => {
      update([newItem(report, new Date()), ...itemsRef.current]);
      void flush();
    },
    [flush, update],
  );

  useEffect(() => {
    void flush();
    const onOnline = () => void flush();
    window.addEventListener('online', onOnline);
    const timer = setInterval(() => void flush(), OUTBOX_RETRY_MS);
    return () => {
      window.removeEventListener('online', onOnline);
      clearInterval(timer);
    };
  }, [flush]);

  return { items, sending, saved, submit, sendNow: () => void flush() };
}
