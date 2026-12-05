// Keeps the last hour of readings for one domain on screen (contracts/mqtt-topics.md, "Dashboard over WebSockets"):
//   1. load the last hour from the API;
//   2. then add readings the moment the broker pushes them (MQTT over WebSockets, read-only `dashboard` login);
//   3. whenever the socket is down, poll the API every 5 s instead, until it reconnects.
// If everything is down, the last good data stays on screen and the error is reported.
import mqtt from 'mqtt';
import { useEffect, useState } from 'react';
import { fetchHistory, fetchLatest, type Domain, type Reading } from './api';
import { mergeReading, parseReading, WINDOW_MS, type ByDevice } from './readings';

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
        const byDevice = Object.fromEntries(devices.map((id, i) => [id, histories[i]]));
        setState((s) => ({ ...s, byDevice, lastSeen, updatedAt: now, error: null }));
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : String(err);
        setState((s) => ({ ...s, error: message })); // keep the data we already have
      }
    }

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
        lastSeen: { ...s.lastSeen, [reading.device_id]: reading },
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
      client.end(true);
    };
  }, [domain]);

  return state;
}
