// Keeps the last hour of readings for one domain on screen (contracts/mqtt-topics.md, "Dashboard over WebSockets"):
//   1. load the last hour from the API;
//   2. then add readings the moment the broker pushes them (MQTT over WebSockets, read-only `dashboard` login);
//   3. whenever the socket is down, poll the API every 5 s instead, until it reconnects.
// If everything is down, the last good data stays on screen and the error is reported.
import mqtt from 'mqtt';
import { useEffect, useState } from 'react';
import { fetchHistory, fetchLatest, type Domain, type Reading } from './api';
import { mergeReading, mergeReadings, newestOf, parseReading, trimAll, WINDOW_MS, type ByDevice } from './readings';

export const POLL_MS = 5000;

const MQTT_URL = import.meta.env.VITE_MQTT_URL as string | undefined;
const MQTT_USERNAME = import.meta.env.VITE_MQTT_USERNAME ?? 'dashboard';
const MQTT_PASSWORD = import.meta.env.VITE_MQTT_PASSWORD as string | undefined;

export type Mode = 'connecting' | 'push' | 'polling';

export interface LiveReadings {
  byDevice: ByDevice; // last hour, per device
  lastSeen: Record<string, Reading>; // newest reading per device, however old (to show stale sensors honestly)
  updatedAt: Date | null; // last time new data arrived
  mode: Mode; // how new readings are arriving right now
  error: string | null; // set while the API is unreachable
}

export function useLiveReadings(domain: Domain): LiveReadings {
  const [state, setState] = useState<LiveReadings>({ byDevice: {}, lastSeen: {}, updatedAt: null, mode: 'connecting', error: null });

  useEffect(() => {
    let cancelled = false; // the tab changed or the page closed: ignore late answers
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null; // API retries while live pushes still arrive
    setState({ byDevice: {}, lastSeen: {}, updatedAt: null, mode: 'connecting', error: null });

    // Whole last hour from the API: used at start, while polling, and to fill any gap after a reconnect.
    async function loadFromApi() {
      try {
        const now = new Date();
        const from = new Date(now.getTime() - WINDOW_MS);
        const latest = await fetchLatest(domain);
        const devices = latest.map((reading) => reading.device_id);
        const lastSeen = Object.fromEntries(latest.map((reading) => [reading.device_id, reading]));
        const histories = await Promise.all(devices.map((id) => fetchHistory(id, from, now)));
        if (cancelled) return;
        // Merge, never replace: readings pushed while this request was in flight must survive it.
        setState((s) => ({
          ...s,
          byDevice: mergeReadings({ ...Object.fromEntries(devices.map((id) => [id, []])), ...s.byDevice }, histories.flat(), Date.now()),
          lastSeen: newestOf(s.lastSeen, lastSeen),
          updatedAt: now,
          error: null,
        }));
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : String(err);
        setState((s) => ({ ...s, error: message })); // keep the data we already have
        // While polling, the next tick retries anyway. In live mode nothing else would call the API again, so the
        // note would never clear and the hour's history never load: retry every 5 s until it answers.
        if (!pollTimer && !cancelled) {
          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(loadFromApi, POLL_MS);
        }
      }
    }

    // Every 30 s, drop readings that have left the one-hour window, even from sensors that went silent.
    const trimTimer = setInterval(() => setState((s) => {
      const byDevice = trimAll(s.byDevice, Date.now());
      return byDevice === s.byDevice ? s : { ...s, byDevice };
    }), 30000);

    function startPolling() {
      if (pollTimer) return;
      setState((s) => ({ ...s, mode: 'polling' }));
      pollTimer = setInterval(loadFromApi, POLL_MS);
    }

    function stopPolling() {
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = null;
    }

    loadFromApi();

    // No broker configured (e.g. VITE_MQTT_URL not set): polling is the only way.
    if (!MQTT_URL || !MQTT_PASSWORD) {
      startPolling();
      return () => {
        cancelled = true;
        stopPolling();
        clearInterval(trimTimer);
        if (retryTimer) clearTimeout(retryTimer);
      };
    }

    const client = mqtt.connect(MQTT_URL, {
      username: MQTT_USERNAME,
      password: MQTT_PASSWORD,
      reconnectPeriod: POLL_MS, // try the socket again every 5 s
      connectTimeout: 4000,
    });

    client.on('connect', () => {
      client.subscribe(`accra/+/${domain}/+`, { qos: 1 });
      stopPolling();
      setState((s) => ({ ...s, mode: 'push' }));
      loadFromApi(); // fill whatever arrived while the socket was down
    });

    client.on('message', (_topic, payload) => {
      const reading = parseReading(payload.toString(), domain);
      if (!reading || cancelled) return;
      setState((s) => ({
        ...s,
        byDevice: mergeReading(s.byDevice, reading, Date.now()),
        lastSeen: newestOf(s.lastSeen, { [reading.device_id]: reading }),
        updatedAt: new Date(),
      }));
    });

    // Socket lost, refused or never reached: fall back to polling until it reconnects.
    client.on('close', startPolling);
    client.on('offline', startPolling);
    client.on('error', startPolling);

    return () => {
      cancelled = true;
      stopPolling();
      clearInterval(trimTimer);
      if (retryTimer) clearTimeout(retryTimer);
      client.end(true);
    };
  }, [domain]);

  return state;
}
