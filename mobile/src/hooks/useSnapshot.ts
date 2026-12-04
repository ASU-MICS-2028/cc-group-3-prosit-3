import { useCallback, useEffect, useRef, useState } from 'react';
import { sampleData } from '../api/sample';
import { loadSnapshot } from '../api/snapshot';
import type { Snapshot } from '../api/types';
import { API_URL, REFRESH_MS, REQUEST_TIMEOUT_MS } from '../config';

interface SnapshotState {
  snapshot: Snapshot | null;
  loading: boolean;
  refresh: () => void;
}

/** Loads readings for a neighbourhood now and every REFRESH_MS, ignoring answers for a neighbourhood no longer shown. */
export function useSnapshot(neighbourhood: string): SnapshotState {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const latestRequest = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoading(true);

    const result = await loadSnapshot(neighbourhood, {
      apiUrl: API_URL,
      timeoutMs: REQUEST_TIMEOUT_MS,
      sample: sampleData,
    });

    if (request === latestRequest.current) {
      setSnapshot(result);
      setLoading(false);
    }
  }, [neighbourhood]);

  useEffect(() => {
    setSnapshot(null);
    void refresh();
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  return { snapshot, loading, refresh: () => void refresh() };
}
