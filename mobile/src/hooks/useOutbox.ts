import { useCallback, useEffect, useRef, useState } from 'react';
import { browserStore } from '../api/cache';
import { API_URL, OUTBOX_RETRY_MS, REQUEST_TIMEOUT_MS } from '../config';
import type { SendOptions } from '../reports/deliver';
import {
  newItem,
  readOutbox,
  replaceItem,
  waiting,
  writeOutbox,
  type KeepWhenSent,
  type OutboxItem,
  type WaitingItem,
} from '../reports/outbox';

/** What an outbox needs to know: where it is kept on the phone and how to send one item. Define it outside components. */
export interface OutboxConfig<P> {
  storageKey: string;
  /** What a sent item keeps; also applied to items saved by an older version. */
  keepWhenSent: KeepWhenSent<P>;
  send: (item: WaitingItem<P>, options: SendOptions) => Promise<OutboxItem<P>>;
}

export interface OutboxState<P> {
  items: OutboxItem<P>[];
  sending: boolean;
  /** False when the phone refused to save (storage full or blocked). */
  saved: boolean;
  submit: (payload: P) => void;
  sendNow: () => void;
}

/**
 * Keeps items on the phone and sends the waiting ones: right after one is made, when the app opens,
 * when the phone comes back online, and every OUTBOX_RETRY_MS while the app is open.
 */
export function useOutbox<P>({ storageKey, send, keepWhenSent }: OutboxConfig<P>): OutboxState<P> {
  const [items, setItems] = useState<OutboxItem<P>[]>(() =>
    readOutbox<P>(browserStore(), storageKey, keepWhenSent),
  );
  const [sending, setSending] = useState(false);
  const [saved, setSaved] = useState(true);
  const itemsRef = useRef(items);
  const busy = useRef(false);

  const update = useCallback(
    (next: OutboxItem<P>[]) => {
      itemsRef.current = next;
      setItems(next);
      setSaved(writeOutbox(browserStore(), storageKey, next));
    },
    [storageKey],
  );

  const flush = useCallback(async () => {
    if (busy.current || waiting(itemsRef.current).length === 0) return;
    busy.current = true;
    setSending(true);
    try {
      // One at a time, oldest first, so something the resident did earlier is never overtaken.
      for (const item of [...waiting(itemsRef.current)].reverse()) {
        const result = await send(item, { apiUrl: API_URL, timeoutMs: REQUEST_TIMEOUT_MS });
        update(replaceItem(itemsRef.current, result));
        if (result.status === 'waiting') break; // offline or server down: the rest would fail the same way
      }
    } finally {
      busy.current = false;
      setSending(false);
    }
  }, [send, update]);

  const submit = useCallback(
    (payload: P) => {
      update([newItem(payload, new Date()), ...itemsRef.current]);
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
