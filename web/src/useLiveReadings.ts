// Keeps the last hour of readings for one domain on screen (contracts/mqtt-topics.md, "Dashboard over WebSockets"):
//   1. load the last hour from the API;
//   2. then add readings the moment the broker pushes them (MQTT over WebSockets, read-only `dashboard` login);
//   3. whenever the socket is down, poll the API every 5 s instead, until it reconnects.
// If everything is down, the last good data stays on screen and the error is reported.
import mqtt from 'mqtt';
import { useEffect, useState } from 'react';
import { fetchHistory, fetchLatest, type Domain, type Reading } from './api';
import { mergeReading, mergeReadings, newestOf, parseReading, trimAll, WINDOW_MS, type ByDevice } from './readings';
import type { AllDomainsLive } from './shell/nav';

const ALL_DOMAINS: Domain[] = ['flood', 'air_quality', 'waste'];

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
      keepalive: 30,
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

function emptyByDomain(): Record<Domain, ByDevice> {
  return { flood: {}, air_quality: {}, waste: {} };
}

function emptyLastSeenByDomain(): Record<Domain, Record<string, Reading>> {
  return { flood: {}, air_quality: {}, waste: {} };
}

function flattenLatest(lastSeenByDomain: Record<Domain, Record<string, Reading>>): Reading[] {
  return ALL_DOMAINS.flatMap((d) => Object.values(lastSeenByDomain[d]));
}

// Keeps the last hour of readings for ALL 3 domains on screen over a single MQTT-over-WebSockets connection
// (`accra/#`), with 5 s API polling fallback and 30 s window trimming.
export function useAllDomainsLive(): AllDomainsLive {
  const [state, setState] = useState<AllDomainsLive>(() => ({
    byDomain: emptyByDomain(),
    lastSeenByDomain: emptyLastSeenByDomain(),
    allLatest: [],
    updatedAt: null,
    mode: 'connecting',
    error: null,
  }));

  useEffect(() => {
    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    async function loadFromApi() {
      try {
        const now = new Date();
        const from = new Date(now.getTime() - WINDOW_MS);
        // Stage 1: fetch latest per domain fast and render immediately (~300 ms).
        const latestPerDomain = await Promise.all(ALL_DOMAINS.map((domain) => fetchLatest(domain)));
        if (cancelled) return;
        const stage1Now = Date.now();
        setState((s) => {
          const nextByDomain: Record<Domain, ByDevice> = { ...s.byDomain };
          const nextLastSeen: Record<Domain, Record<string, Reading>> = { ...s.lastSeenByDomain };
          ALL_DOMAINS.forEach((domain, idx) => {
            const latest = latestPerDomain[idx];
            const devices = latest.map((reading) => reading.device_id);
            const domainLastSeen = Object.fromEntries(latest.map((reading) => [reading.device_id, reading]));
            const seed = { ...Object.fromEntries(devices.map((id) => [id, []])), ...s.byDomain[domain] };
            nextByDomain[domain] = mergeReadings(seed, latest, stage1Now);
            nextLastSeen[domain] = newestOf(s.lastSeenByDomain[domain], domainLastSeen);
          });
          return {
            ...s,
            byDomain: nextByDomain,
            lastSeenByDomain: nextLastSeen,
            allLatest: flattenLatest(nextLastSeen),
            updatedAt: now,
            error: null,
          };
        });

        // Stage 2: backfill 1-hour histories in parallel without failing the whole batch on one slow device.
        const historiesPerDomain = await Promise.all(
          latestPerDomain.map((latest) =>
            Promise.allSettled(latest.map((reading) => fetchHistory(reading.device_id, from, now))),
          ),
        );
        if (cancelled) return;
        const stage2Now = Date.now();
        setState((s) => {
          const nextByDomain: Record<Domain, ByDevice> = { ...s.byDomain };
          ALL_DOMAINS.forEach((domain, idx) => {
            const settled = historiesPerDomain[idx];
            const rows: Reading[] = [];
            for (const r of settled) {
              if (r.status === 'fulfilled') rows.push(...r.value);
            }
            if (rows.length > 0) {
              nextByDomain[domain] = mergeReadings(s.byDomain[domain], rows, stage2Now);
            }
          });
          return {
            ...s,
            byDomain: nextByDomain,
            updatedAt: new Date(),
            error: null,
          };
        });
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : String(err);
        setState((s) => ({ ...s, error: message }));
        if (!pollTimer && !cancelled) {
          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(loadFromApi, POLL_MS);
        }
      }
    }

    const trimTimer = setInterval(() => {
      const nowMs = Date.now();
      setState((s) => {
        let changed = false;
        const nextByDomain: Record<Domain, ByDevice> = { ...s.byDomain };
        for (const domain of ALL_DOMAINS) {
          const trimmed = trimAll(s.byDomain[domain], nowMs);
          if (trimmed !== s.byDomain[domain]) {
            nextByDomain[domain] = trimmed;
            changed = true;
          }
        }
        return changed ? { ...s, byDomain: nextByDomain } : s;
      });
    }, 30000);

    function startPolling() {
      if (pollTimer) return;
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      setState((s) => ({ ...s, mode: 'polling' }));
      pollTimer = setInterval(loadFromApi, POLL_MS);
    }

    function stopPolling() {
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = null;
    }

    loadFromApi();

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
      keepalive: 30,
      reconnectPeriod: POLL_MS,
      connectTimeout: 4000,
    });

    client.on('connect', () => {
      client.subscribe('accra/#', { qos: 1 });
      stopPolling();
      setState((s) => ({ ...s, mode: 'push' }));
      loadFromApi();
    });

    client.on('message', (_topic, payload) => {
      if (cancelled) return;
      const text = payload.toString();
      let reading: Reading | null = null;
      for (const domain of ALL_DOMAINS) {
        reading = parseReading(text, domain);
        if (reading) break;
      }
      if (!reading) return;
      const domain = reading.domain;
      const incoming = reading;
      setState((s) => {
        const nextLastSeen: Record<Domain, Record<string, Reading>> = {
          ...s.lastSeenByDomain,
          [domain]: newestOf(s.lastSeenByDomain[domain], { [incoming.device_id]: incoming }),
        };
        return {
          ...s,
          byDomain: {
            ...s.byDomain,
            [domain]: mergeReading(s.byDomain[domain], incoming, Date.now()),
          },
          lastSeenByDomain: nextLastSeen,
          allLatest: flattenLatest(nextLastSeen),
          updatedAt: new Date(),
        };
      });
    });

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
  }, []);

  return state;
}
