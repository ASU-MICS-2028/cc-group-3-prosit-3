// The bin plan (fill ETA, due bins, route) from the last 24 h of every bin, refreshed every 5 minutes.
// 24 h, not the chart's one hour, because a fill takes 15 to 36 hours and the rate needs the whole current fill.
import { useEffect, useState } from 'react';
import { fetchHistory, fetchLatest } from '../api';
import { planBins, type BinPlan, type Point } from '../wasteRoute';

const REFRESH_MS = 5 * 60 * 1000;
const HISTORY_MS = 24 * 60 * 60 * 1000;

export type BinPlanState = { plan: BinPlan | null; error: string | null; at: Date | null };

export function useBinPlan(): BinPlanState {
  const [state, setState] = useState<BinPlanState>({ plan: null, error: null, at: null });
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const now = new Date();
        const from = new Date(now.getTime() - HISTORY_MS);
        const ids = (await fetchLatest('waste')).map((r) => r.device_id);
        const histories = await Promise.all(ids.map((id) => fetchHistory(id, from, now)));
        const readings = Object.fromEntries(ids.map((id, i) => [id, histories[i].map((r): Point => [Date.parse(r.ts), r.value])]));
        if (!cancelled) setState({ plan: planBins(readings, now.getTime()), error: null, at: now });
      } catch (err) {
        if (!cancelled) setState((s) => ({ ...s, error: err instanceof Error ? err.message : String(err) })); // keep the last plan
      }
    }
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);
  return state;
}
