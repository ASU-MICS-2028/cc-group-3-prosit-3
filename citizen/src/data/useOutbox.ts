/**
 * Things the resident sends (reports, flags), kept on the phone until the server has them, and retried when the
 * phone comes back online. In the preview nothing is ever sent.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { PREVIEW } from '../config';
import { ApiError } from './api';
import { readStore, writeStore } from './store';

export type OutboxStatus = 'waiting' | 'sent' | 'refused' | 'preview';

export interface OutboxItem<P> {
  localId: string;
  createdAt: string;
  status: OutboxStatus;
  /** Cleared once sent, so a report's text and location don't stay on a shared phone. */
  payload: P | null;
  /** What to show in the list once the payload is gone. */
  label: string;
  serverId?: string;
  note?: string;
}

export function useOutbox<P>(key: string, send: (payload: P) => Promise<string>) {
  const [items, setItems] = useState<OutboxItem<P>[]>(() => readStore<OutboxItem<P>[]>(key) ?? []);
  const ref = useRef(items);
  const busy = useRef(false);

  const save = useCallback(
    (next: OutboxItem<P>[]) => {
      ref.current = next;
      setItems(next);
      writeStore(key, next.slice(0, 30));
    },
    [key],
  );

  const flush = useCallback(async () => {
    if (PREVIEW || busy.current) return;
    busy.current = true;
    try {
      for (const item of [...ref.current].reverse()) {
        if (item.status !== 'waiting' || !item.payload) continue;
        let next: OutboxItem<P>;
        try {
          const serverId = await send(item.payload);
          next = { ...item, status: 'sent', payload: null, serverId, note: undefined };
        } catch (error) {
          const retry = !(error instanceof ApiError) || error.retryable;
          next = {
            ...item,
            status: retry ? 'waiting' : 'refused',
            note: error instanceof Error ? error.message : undefined,
          };
          save(ref.current.map((i) => (i.localId === item.localId ? next : i)));
          if (retry) break; // offline: the rest would fail the same way
          continue;
        }
        save(ref.current.map((i) => (i.localId === item.localId ? next : i)));
      }
    } finally {
      busy.current = false;
    }
  }, [save, send]);

  const submit = useCallback(
    (payload: P, label: string) => {
      const item: OutboxItem<P> = {
        localId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        status: PREVIEW ? 'preview' : 'waiting',
        payload: PREVIEW ? null : payload,
        label,
        note: PREVIEW ? 'Preview only: nothing was sent.' : undefined,
      };
      save([item, ...ref.current]);
      void flush();
    },
    [flush, save],
  );

  useEffect(() => {
    void flush();
    const online = () => void flush();
    window.addEventListener('online', online);
    const t = setInterval(() => void flush(), 60_000);
    return () => {
      window.removeEventListener('online', online);
      clearInterval(t);
    };
  }, [flush]);

  return { items, submit };
}
