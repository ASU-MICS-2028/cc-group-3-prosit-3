// Flood & Drains detail page: live drain gauges, 1-hour LiveChart (50/60 cm lines), and active + closed flood alerts.
import { useMemo, useState } from 'react';
import { ACCRA_PLACES, placeIdOf, type AccraPlaceId } from '../accraPlaces';
import type { Alert, Reading } from '../api';
import {
  DOMAINS,
  TREND_TONE,
  accraTime,
  levelOf,
  sensorLabels,
  summarise,
  trendOf,
  type Trend,
} from '../domains';
import { LiveChart } from '../LiveChart';
import { ago, isStale } from '../readings';
import type { AlertBuckets, AllDomainsLive } from '../shell/nav';

export interface FloodPageProps {
  live: AllDomainsLive;
  alerts: AlertBuckets;
  now: number;
  onFocusLocation: (loc: AccraPlaceId) => void;
}

interface SensorRow {
  id: string;
  readings: Reading[];
  newest: Reading;
  stale: boolean;
}

const TREND_ARROW: Record<Trend, string> = { rising: '↑', steady: '→', falling: '↓' };

function buildRows(
  byDevice: Record<string, Reading[]>,
  lastSeen: Record<string, Reading>,
  now: number,
): SensorRow[] {
  const ids = [...new Set([...Object.keys(lastSeen), ...Object.keys(byDevice)])];
  const rows: SensorRow[] = [];
  for (const id of ids) {
    const readings = byDevice[id] ?? [];
    const newest = readings[readings.length - 1] ?? lastSeen[id];
    if (newest) rows.push({ id, readings, newest, stale: isStale(newest, now) });
  }
  const byValue = (a: SensorRow, b: SensorRow) => b.newest.value - a.newest.value;
  return [
    ...rows.filter((r) => !r.stale).sort(byValue),
    ...rows.filter((r) => r.stale).sort(byValue),
  ];
}

function toPlaceId(neighbourhood: string, deviceId?: string): AccraPlaceId | null {
  if (deviceId) {
    const fromDev = placeIdOf(deviceId);
    if (fromDev) return fromDev;
  }
  const slug = neighbourhood.trim().toLowerCase().replace(/\s+/g, '-');
  return slug in ACCRA_PLACES ? (slug as AccraPlaceId) : null;
}

function formatAccraDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Africa/Accra',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function alertKindLabel(kind: Alert['kind']): string {
  if (kind === 'flood_warning') return 'Flood warning';
  if (kind === 'anomaly') return 'Water rising fast';
  return 'Bin due';
}

export function FloodPage({ live, alerts, now, onFocusLocation }: FloodPageProps) {
  const info = DOMAINS.flood;
  const byDevice = live.byDomain.flood;
  const lastSeen = live.lastSeenByDomain.flood;
  const rows = useMemo(() => buildRows(byDevice, lastSeen, now), [byDevice, lastSeen, now]);
  const labels = useMemo(() => sensorLabels(info, rows.map((r) => r.id)), [info, rows]);

  const [picked, setPicked] = useState<string | null>(null);
  const selected =
    (picked && (byDevice[picked]?.length || lastSeen[picked]) ? picked : null) ??
    rows.find((r) => r.readings.length > 0)?.id ??
    rows[0]?.id ??
    null;

  const focusPlace: AccraPlaceId = (selected ? placeIdOf(selected) : null) ?? 'asylum-down';

  const openFloodAlerts = useMemo(
    () => alerts.open.filter((a) => a.domain === 'flood'),
    [alerts.open],
  );
  const closedFloodAlerts = useMemo(
    () => alerts.closed.filter((a) => a.domain === 'flood').slice(0, 12),
    [alerts.closed],
  );

  const freshRows = rows.filter((r) => !r.stale);
  const silentCount = rows.length - freshRows.length;
  const verdict = summarise(
    info,
    Object.fromEntries(freshRows.map((r) => [r.id, [r.newest]])),
  );
  const nothingRecent = rows.length > 0 && rows.every((r) => r.readings.length === 0);

  return (
    <div className="page-shell" aria-label="Flood and drain monitoring">
      <header className="page-head">
        <div>
          <h1 className="page-title">Flood &amp; drains</h1>
          <p className="page-sub">
            Odaw channel &amp; tributary water levels · Watch at 50 cm · Flood warning opens at 60 cm
          </p>
        </div>
        <div className="row">
          {openFloodAlerts.length > 0 && (
            <span className="badge danger">
              {openFloodAlerts.length} active flood {openFloodAlerts.length === 1 ? 'alert' : 'alerts'}
            </span>
          )}
          {live.updatedAt && (
            <span className="chip">Updated {accraTime(live.updatedAt).slice(0, 5)} GMT</span>
          )}
          <button
            type="button"
            className="btn ghost small"
            onClick={() => onFocusLocation(focusPlace)}
          >
            View {ACCRA_PLACES[focusPlace].name} on 3D map
          </button>
        </div>
      </header>

      {/* Top card: Drain gauges list + LiveChart */}
      <section className="page-card glass chart" aria-live="polite">
        <div className="card-head">
          <h2 className="card-title">{info.title} — last hour</h2>
          <span className={`badge ${live.mode === 'push' ? 'live' : live.mode === 'polling' ? 'warn' : 'stale'}`}>
            {live.mode === 'push' ? 'Live, instant' : live.mode === 'polling' ? 'Live, every 5 s' : 'Connecting…'}
          </span>
        </div>

        {rows.length > 0 && (
          freshRows.length === 0 ? (
            <p className="headline level-watch">
              <i className="ico i-clock" aria-hidden="true" />
              <span>
                No new drain readings in the last 3 min. Showing last received water levels.
              </span>
            </p>
          ) : verdict ? (
            <p className={`headline level-${verdict.level}`}>
              <i className={`ico ${verdict.level === 'normal' ? 'i-check' : 'i-alert'}`} aria-hidden="true" />
              <span>
                {verdict.text}
                {silentCount > 0 ? ` ${silentCount} ${silentCount === 1 ? 'drain is' : 'drains are'} stale (>3 min).` : ''}
              </span>
            </p>
          ) : null
        )}

        <div className="panel-body">
          {rows.length === 0 ? (
            <p className="muted">Waiting for drain gauge readings…</p>
          ) : (
            <div className="sensor-box">
              <p className="list-head" aria-hidden="true">
                <span>Latest</span>
                <span>{info.unit}</span>
              </p>
              <p className="legend" aria-hidden="true">
                <span className="level-normal">{info.levelWords.normal}</span> ·{' '}
                <span className="level-watch">{info.levelWords.watch}</span> ·{' '}
                <span className="level-danger">{info.levelWords.danger}</span>
                <span className="legend-trend">↑ rising · → steady · ↓ falling</span>
              </p>
              <ul className="sensor-list" aria-label="Drain gauges, worst first, in cm">
                {rows.map(({ id, readings, newest, stale }) => {
                  const level = levelOf(info, newest.value);
                  const trend = stale ? null : trendOf(info, readings);
                  const placeSlug = placeIdOf(id);
                  const words = stale
                    ? `Last reading ${ago(newest.ts, now)} ago: ${newest.value} cm.`
                    : `${newest.value} cm, ${info.levelWords[level]}${trend ? `, ${info.trendWords[trend].toLowerCase()}` : ''}`;
                  return (
                    <li key={id} className="row between" style={{ gap: '4px', flexWrap: 'nowrap' }}>
                      <button
                        type="button"
                        className={`sensor-row${id === selected ? ' selected' : ''}${stale ? ' stale' : ''}`}
                        aria-pressed={id === selected}
                        onClick={() => setPicked(id)}
                        title={words}
                      >
                        <span className="sensor-name">
                          {labels[id]}
                          {stale && <span className="stale-note">{ago(newest.ts, now)} ago</span>}
                        </span>
                        <span className={`sensor-value level-${stale ? 'stale' : level}`}>
                          {newest.value}
                        </span>
                        <i
                          className={`ico ${stale ? 'i-clock level-stale' : `level-${level} ${level === 'normal' ? 'i-check' : 'i-alert'}`}`}
                          aria-hidden="true"
                        />
                        <span className={`trend tone-${trend ? TREND_TONE[trend] : 'neutral'}`} aria-hidden="true">
                          {trend ? TREND_ARROW[trend] : ''}
                        </span>
                        <span className="sr-only">{words}</span>
                      </button>
                      {placeSlug && (
                        <button
                          type="button"
                          className="btn ghost small"
                          title={`Focus ${ACCRA_PLACES[placeSlug].name} on 3D map`}
                          onClick={() => onFocusLocation(placeSlug)}
                        >
                          Map
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {nothingRecent ? (
            <div className="plot empty-plot stale-plot">
              <i className="ico lg i-clock" aria-hidden="true" />
              <p><strong>No drain readings in the last hour.</strong></p>
              <p>Last reading {ago(rows[0].newest.ts, now)} ago.</p>
            </div>
          ) : (
            <LiveChart info={info} byDevice={byDevice} selected={selected} />
          )}
        </div>

        <footer className="panel-foot">
          <span>{info.howToRead}</span>
        </footer>
      </section>

      {/* Bottom section: Active Flood Alerts + Recent Closed Flood Alerts */}
      <div className="page-grid">
        <section className="page-card glass" aria-label="Active flood alerts">
          <div className="card-head">
            <h2 className="card-title">Active flood alerts</h2>
            <span className={`badge ${openFloodAlerts.length > 0 ? 'danger' : 'ok'}`}>
              {openFloodAlerts.length} open
            </span>
          </div>

          {openFloodAlerts.length === 0 ? (
            <p className="muted">No active flood warnings or rapid-rise anomalies right now.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Alert</th>
                    <th>Neighbourhood</th>
                    <th>Opened (Accra)</th>
                    <th>Reason</th>
                    <th aria-label="Map action" />
                  </tr>
                </thead>
                <tbody>
                  {openFloodAlerts.map((a) => {
                    const place = toPlaceId(a.neighbourhood, a.device_id);
                    return (
                      <tr key={a.id}>
                        <td>
                          <span className={`badge ${a.kind === 'flood_warning' ? 'danger' : 'warn'}`}>
                            {alertKindLabel(a.kind)}
                          </span>
                        </td>
                        <td><strong>{a.neighbourhood}</strong></td>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatAccraDateTime(a.opened_at)} GMT</td>
                        <td>{a.reason}</td>
                        <td>
                          {place && (
                            <button
                              type="button"
                              className="btn ghost small"
                              onClick={() => onFocusLocation(place)}
                            >
                              Focus on map
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="page-card glass" aria-label="Recent closed flood alerts">
          <div className="card-head">
            <h2 className="card-title">Recent closed flood alerts</h2>
            <span className="chip">{closedFloodAlerts.length} recent</span>
          </div>

          {closedFloodAlerts.length === 0 ? (
            <p className="muted">No closed flood alerts recorded yet.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Alert</th>
                    <th>Neighbourhood</th>
                    <th>Opened (Accra)</th>
                    <th>Reason</th>
                    <th aria-label="Map action" />
                  </tr>
                </thead>
                <tbody>
                  {closedFloodAlerts.map((a) => {
                    const place = toPlaceId(a.neighbourhood, a.device_id);
                    return (
                      <tr key={a.id}>
                        <td>
                          <span className="badge stale">{alertKindLabel(a.kind)}</span>
                        </td>
                        <td>{a.neighbourhood}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatAccraDateTime(a.opened_at)} GMT</td>
                        <td>{a.reason}</td>
                        <td>
                          {place && (
                            <button
                              type="button"
                              className="btn ghost small"
                              onClick={() => onFocusLocation(place)}
                            >
                              Focus on map
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
