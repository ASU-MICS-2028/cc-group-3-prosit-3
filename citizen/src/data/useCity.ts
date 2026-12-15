import { useCallback, useEffect, useRef, useState } from 'react';
import { PREVIEW, PREVIEW_NOW, REFRESH_MS } from '../config';
import { airStation, readingsIn } from '../logic/devices';
import { getAlerts, getForecast, getHourly, getLatest } from './api';
import { previewCity, previewDetail } from './preview';
import { readStore, writeStore } from './store';
import type { AreaDetail, CityData } from './types';

/** The current time, ticking every 30 s. Frozen at capture time in the preview. */
export function useNow(): Date {
  const [now, setNow] = useState(() => (PREVIEW ? new Date(PREVIEW_NOW) : new Date()));
  useEffect(() => {
    if (PREVIEW) return;
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Latest readings and alerts for the whole city, refreshed every REFRESH_MS; last good copy kept for offline. */
export function useCity(): { city: CityData | null; loading: boolean; refresh: () => void } {
  const [city, setCity] = useState<CityData | null>(() =>
    PREVIEW ? previewCity : (readStore<CityData>('city') ?? null),
  );
  const [loading, setLoading] = useState(!PREVIEW);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (PREVIEW || busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const [readings, openAlerts, closedAlerts] = await Promise.all([
        getLatest(),
        getAlerts('open'),
        getAlerts('closed').catch(() => []), // only for "this week" counts
      ]);
      const next: CityData = {
        readings,
        openAlerts,
        closedAlerts,
        fetchedAt: new Date().toISOString(),
        source: 'live',
      };
      setCity(next);
      writeStore('city', { ...next, closedAlerts: next.closedAlerts.slice(0, 200) });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Something went wrong.';
      // Keep showing the last good readings, marked as saved; with none, an empty city that carries the message.
      setCity((prev) => ({
        ...(prev ?? { readings: [], openAlerts: [], closedAlerts: [], fetchedAt: '' }),
        source: 'saved',
        error: message,
      }));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), REFRESH_MS);
    const online = () => void refresh();
    window.addEventListener('online', online);
    return () => {
      clearInterval(t);
      window.removeEventListener('online', online);
    };
  }, [refresh]);

  return { city, loading, refresh: () => void refresh() };
}

/** Last 24 hours per device in an area, and the air forecast. Loaded when the area is shown. */
export function useAreaDetail(area: string, city: CityData | null, now: Date): AreaDetail | null {
  const [detail, setDetail] = useState<AreaDetail | null>(() => (PREVIEW ? previewDetail(area) : null));
  const devices = city ? readingsIn(city.readings, area).map((r) => r.device_id) : [];
  const deviceKey = devices.join(',');
  const hour = Math.floor(now.getTime() / 3_600_000); // reload history once an hour, not every tick

  useEffect(() => {
    if (PREVIEW) {
      setDetail(previewDetail(area));
      return;
    }
    setDetail(null);
    let live = true;
    const to = new Date((hour + 1) * 3_600_000);
    const from = new Date(to.getTime() - 25 * 3_600_000);
    const ids = deviceKey ? deviceKey.split(',') : [];
    void Promise.all([
      Promise.all(
        ids.map((id) =>
          getHourly(id, from, to)
            .then((h) => [id, h] as const)
            .catch(() => [id, []] as const),
        ),
      ),
      ids.includes(airStation(area))
        ? getForecast(airStation(area), new Date()).catch(() => null)
        : Promise.resolve(null),
    ]).then(([pairs, forecast]) => {
      if (live) setDetail({ history: Object.fromEntries(pairs), forecast });
    });
    return () => {
      live = false;
    };
  }, [area, deviceKey, hour]);

  return detail;
}
