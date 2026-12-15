// Waste Bins detail page: live bin fill sensors, 1-hour LiveChart (70%/90%), and Bin Fill ETA & Collection Route planner.
import { useMemo, useState } from 'react';
import { ACCRA_PLACES, placeIdOf, type AccraPlaceId } from '../accraPlaces';
import type { Reading } from '../api';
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
import type { AllDomainsLive } from '../shell/nav';
import { FULL_PCT, SHIFT_H, planWasteRoute, type BinPrediction } from '../wasteRoute';

export interface WastePageProps {
  live: AllDomainsLive;
  now: number;
  onFocusLocation: (loc: AccraPlaceId) => void;
  onShowRouteOnMap: () => void;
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

function formatStopName(placeId: AccraPlaceId, depot: AccraPlaceId): string {
  const name = ACCRA_PLACES[placeId].name;
  return placeId === depot ? `${name} Depot` : name;
}

function predictionBadge(pred: BinPrediction): { label: string; tone: 'danger' | 'warn' | 'ok' } {
  if (pred.status === 'collect_now') return { label: 'Collect now', tone: 'danger' };
  if (pred.due) return { label: `Due ≤${SHIFT_H}h`, tone: 'warn' };
  if (pred.status === 'due_soon') return { label: 'Collect soon', tone: 'warn' };
  return { label: 'OK', tone: 'ok' };
}

function formatEta(pred: BinPrediction): string {
  if (pred.hoursToFull === 0) return 'Now (≥90%)';
  if (pred.hoursToFull === null) {
    return pred.fillRatePctPerHour === null ? 'Too few points' : 'Not filling';
  }
  return `${pred.hoursToFull.toFixed(1)} h`;
}

export function WastePage({
  live,
  now,
  onFocusLocation,
  onShowRouteOnMap,
}: WastePageProps) {
  const info = DOMAINS.waste;
  const byDevice = live.byDomain.waste;
  const lastSeen = live.lastSeenByDomain.waste;
  const rows = useMemo(() => buildRows(byDevice, lastSeen, now), [byDevice, lastSeen, now]);
  const labels = useMemo(() => sensorLabels(info, rows.map((r) => r.id)), [info, rows]);

  const [picked, setPicked] = useState<string | null>(null);
  const selected =
    (picked && (byDevice[picked]?.length || lastSeen[picked]) ? picked : null) ??
    rows.find((r) => r.readings.length > 0)?.id ??
    rows[0]?.id ??
    null;

  const focusPlace: AccraPlaceId = (selected ? placeIdOf(selected) : null) ?? 'makola';

  const routePlan = useMemo(
    () => planWasteRoute(byDevice, lastSeen),
    [byDevice, lastSeen],
  );

  const sortedPredictions = useMemo(() => {
    const rank = (p: BinPrediction) =>
      p.status === 'collect_now' ? 0 : p.due ? 1 : p.status === 'due_soon' ? 2 : 3;
    return [...routePlan.predictions].sort((a, b) => {
      const r = rank(a) - rank(b);
      if (r !== 0) return r;
      return b.latestPct - a.latestPct;
    });
  }, [routePlan.predictions]);

  const freshRows = rows.filter((r) => !r.stale);
  const silentCount = rows.length - freshRows.length;
  const verdict = summarise(
    info,
    Object.fromEntries(freshRows.map((r) => [r.id, [r.newest]])),
  );
  const nothingRecent = rows.length > 0 && rows.every((r) => r.readings.length === 0);

  return (
    <div className="page-shell" aria-label="Waste bins and collection route">
      <header className="page-head">
        <div>
          <h1 className="page-title">Waste bins &amp; collection routes</h1>
          <p className="page-sub">
            Ultrasonic bin fill levels · Collect soon at 70% · Collect now at {FULL_PCT}% · 12 h shift route planning
          </p>
        </div>
        <div className="row">
          {routePlan.dueCount > 0 && (
            <span className="badge warn">
              {routePlan.dueCount} {routePlan.dueCount === 1 ? 'bin' : 'bins'} due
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

      {/* Top card: Bin sensors list + LiveChart */}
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
              <span>No new bin readings in the last 3 min. Showing last known fill percentages.</span>
            </p>
          ) : verdict ? (
            <p className={`headline level-${verdict.level}`}>
              <i className={`ico ${verdict.level === 'normal' ? 'i-check' : 'i-alert'}`} aria-hidden="true" />
              <span>
                {verdict.text}
                {silentCount > 0 ? ` ${silentCount} ${silentCount === 1 ? 'bin is' : 'bins are'} stale (>3 min).` : ''}
              </span>
            </p>
          ) : null
        )}

        <div className="panel-body">
          {rows.length === 0 ? (
            <p className="muted">Waiting for waste bin sensor readings…</p>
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
                <span className="legend-trend">↑ filling · → steady · ↓ emptied</span>
              </p>
              <ul className="sensor-list" aria-label="Waste bins, fullest first, in percent">
                {rows.map(({ id, readings, newest, stale }) => {
                  const level = levelOf(info, newest.value);
                  const trend = stale ? null : trendOf(info, readings);
                  const placeSlug = placeIdOf(id);
                  const words = stale
                    ? `Last reading ${ago(newest.ts, now)} ago: ${newest.value}%.`
                    : `${newest.value}%, ${info.levelWords[level]}${trend ? `, ${info.trendWords[trend].toLowerCase()}` : ''}`;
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
              <p><strong>No bin readings in the last hour.</strong></p>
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

      {/* Bottom card: Bin Fill ETA & Collection Route */}
      <section className="page-card glass" aria-label="Bin fill ETA and suggested collection route">
        <div className="card-head">
          <div>
            <h2 className="card-title">Bin fill ETA &amp; collection route</h2>
            <p className="page-sub">
              Linear fill-rate projection to {FULL_PCT}% and shortest round trip from Makola Depot (mirrors <code>ml/waste.py</code>)
            </p>
          </div>
          <button
            type="button"
            className="btn small"
            onClick={onShowRouteOnMap}
          >
            Show route on 3D map
          </button>
        </div>

        {/* Suggested collection route strip */}
        <div
          className={`alert ${routePlan.stops.length > 0 ? 'warn' : 'ok'}`}
          role="region"
          aria-label="Suggested collection route summary"
        >
          <span aria-hidden="true">{routePlan.stops.length > 0 ? '→' : '✓'}</span>
          <div style={{ width: '100%' }}>
            {routePlan.stops.length > 0 ? (
              <>
                <p className="title">
                  {routePlan.stops.map((s) => formatStopName(s, routePlan.depot)).join(' → ')}
                </p>
                <p className="when">
                  <strong>{routePlan.roundTripKm.toFixed(1)} km</strong> straight-line round trip across{' '}
                  {routePlan.stops.length - 2} off-depot{' '}
                  {routePlan.stops.length - 2 === 1 ? 'neighbourhood' : 'neighbourhoods'} ({routePlan.dueCount}{' '}
                  {routePlan.dueCount === 1 ? 'bin' : 'bins'} due). Straight-line distances between approximate
                  neighbourhood centres — real Accra roads are longer.
                </p>
              </>
            ) : routePlan.dueCount > 0 ? (
              <>
                <p className="title">Only Makola Depot bins are due — no off-depot trip needed</p>
                <p className="when">
                  {routePlan.dueCount} {routePlan.dueCount === 1 ? 'bin' : 'bins'} at Makola Depot due within{' '}
                  {SHIFT_H} h.
                </p>
              </>
            ) : (
              <>
                <p className="title">No bins due within the next {SHIFT_H} h shift</p>
                <p className="when">
                  All monitored bins are below {FULL_PCT}% and not projected to reach {FULL_PCT}% in the next{' '}
                  {SHIFT_H} hours.
                </p>
              </>
            )}
          </div>
        </div>

        {/* Predictions table */}
        {sortedPredictions.length === 0 ? (
          <p className="muted">Waiting for waste bin telemetry to calculate fill rates and collection ETAs…</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Bin</th>
                  <th>Neighbourhood</th>
                  <th>Live fill</th>
                  <th>Fill rate</th>
                  <th>Hours to {FULL_PCT}%</th>
                  <th>Status</th>
                  <th aria-label="Map action" />
                </tr>
              </thead>
              <tbody>
                {sortedPredictions.map((pred) => {
                  const badge = predictionBadge(pred);
                  const latestReading = lastSeen[pred.deviceId];
                  const stale = latestReading ? isStale(latestReading, now) : false;
                  return (
                    <tr key={pred.deviceId}>
                      <td>
                        <code>{pred.deviceId}</code>
                        {stale && (
                          <div className="muted" style={{ fontSize: '0.75rem' }}>
                            Stale ({ago(latestReading.ts, now)} ago)
                          </div>
                        )}
                      </td>
                      <td><strong>{ACCRA_PLACES[pred.placeId].name}</strong></td>
                      <td style={{ fontVariantNumeric: 'tabular-nums' }}>
                        <strong>{Math.round(pred.latestPct * 10) / 10}%</strong>
                      </td>
                      <td style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {pred.fillRatePctPerHour === null
                          ? '—'
                          : `${pred.fillRatePctPerHour > 0 ? '+' : ''}${pred.fillRatePctPerHour.toFixed(2)} %/h`}
                      </td>
                      <td style={{ fontVariantNumeric: 'tabular-nums' }}>{formatEta(pred)}</td>
                      <td>
                        <span className={`badge ${badge.tone}`}>{badge.label}</span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn ghost small"
                          onClick={() => onFocusLocation(pred.placeId)}
                        >
                          Focus on map
                        </button>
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
  );
}
