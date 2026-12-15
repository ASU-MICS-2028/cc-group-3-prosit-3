// Overview Card 2 (middle): Odaw corridor drain levels, 50/60 cm thresholds, and Open-Meteo 24 h rain pill.
import { useMemo } from 'react';
import {
  ACCRA_PLACES,
  nearestWithDomain,
  placeIdOf,
  type SelectedLocation,
} from '../accraPlaces';
import type { Alert } from '../api';
import {
  DOMAINS,
  TREND_TONE,
  levelOf,
  sensorLabels,
  trendOf,
  type Level,
  type Trend,
} from '../domains';
import { ago, isStale } from '../readings';
import type { AllDomainsLive } from '../shell/nav';
import { rainExpected, rainLikely, whenLabel, type Weather } from '../weather';
import { latestReadingsForLocation } from './overviewFilter';

export interface FloodOverviewCardProps {
  selectedLocation: SelectedLocation;
  live: AllDomainsLive;
  alerts: Alert[];
  weather: Weather | null;
  now: number;
  onOpenFlood: () => void;
  onSelectLocation: (loc: SelectedLocation) => void;
}

const TREND_ARROW: Record<Trend, string> = { rising: '↑', steady: '→', falling: '↓' };

const LEVEL_COLOR: Record<Level, string> = {
  normal: '#66bb6a',
  watch: '#f59e0b',
  danger: '#ef5350',
};

function formatCm(v: number): string {
  const rounded = Math.round(v * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function FloodOverviewCard({
  selectedLocation,
  live,
  alerts,
  weather,
  now,
  onOpenFlood,
  onSelectLocation,
}: FloodOverviewCardProps) {
  const info = DOMAINS.flood;

  const hasGaugeInPlace =
    selectedLocation === 'all' || ACCRA_PLACES[selectedLocation].domains.includes('flood');

  const scopedReadings = useMemo(
    () =>
      latestReadingsForLocation(
        live.byDomain.flood,
        live.lastSeenByDomain.flood,
        selectedLocation,
      ),
    [live.byDomain.flood, live.lastSeenByDomain.flood, selectedLocation],
  );

  // Open flood alerts matching current scope.
  const openFloodAlerts = useMemo(() => {
    return alerts.filter((a) => {
      if (a.status !== 'open' || a.domain !== 'flood') return false;
      if (selectedLocation === 'all') return true;
      const slugFromDevice = a.device_id ? placeIdOf(a.device_id) : null;
      return slugFromDevice === selectedLocation || a.neighbourhood === selectedLocation;
    });
  }, [alerts, selectedLocation]);

  const labels = useMemo(
    () => sensorLabels(info, scopedReadings.map((r) => r.device_id)),
    [info, scopedReadings],
  );

  // Order fresh worst-first, then stale worst-first.
  const rows = useMemo(() => {
    const mapped = scopedReadings.map((newest) => {
      const history = live.byDomain.flood[newest.device_id] ?? [];
      const stale = isStale(newest, now);
      const level = levelOf(info, newest.value);
      const trend = stale ? null : trendOf(info, history);
      const placeId = placeIdOf(newest.device_id);
      return { id: newest.device_id, newest, stale, level, trend, placeId };
    });
    return [...mapped.filter((r) => !r.stale), ...mapped.filter((r) => r.stale)];
  }, [scopedReadings, live.byDomain.flood, now, info]);

  const subtitle =
    selectedLocation === 'all'
      ? 'Odaw corridor · 50 / 60 cm lines'
      : `${ACCRA_PLACES[selectedLocation].name} · 50 / 60 cm lines`;

  const nearestFlood =
    selectedLocation !== 'all' ? nearestWithDomain(selectedLocation, 'flood') : null;

  // Bottom weather status pill text & tone.
  const weatherPill = useMemo(() => {
    if (!weather) {
      return { tone: 'muted' as const, text: 'Open-Meteo 24 h rain forecast unavailable' };
    }
    if (rainExpected(weather)) {
      const when = weather.rainFrom ? ` · from ${whenLabel(weather.rainFrom, new Date(now))}` : '';
      return {
        tone: 'warn' as const,
        text: `Rain expected: ${weather.rainChance}% (${weather.rainMm} mm)${when}`,
      };
    }
    if (rainLikely(weather)) {
      return {
        tone: 'normal' as const,
        text: `Rain possible: ${weather.rainChance}% (${weather.rainMm} mm in 24 h)`,
      };
    }
    return {
      tone: 'normal' as const,
      text: `Dry next 24 h · ${weather.rainMm} mm rain expected`,
    };
  }, [weather, now]);

  return (
    <article className="data-card ov-card ov-flood-card" aria-label="Flood and drains overview">
      <div className="ov-card-head">
        <div className="ov-head-text">
          <div className="ov-title-row">
            <button type="button" className="ov-card-title-btn" onClick={onOpenFlood}>
              Flood &amp; Drains
            </button>
            <button type="button" className="ov-details-link" onClick={onOpenFlood}>
              Details →
            </button>
          </div>
          <p className="ov-card-sub">{subtitle}</p>
        </div>

        {openFloodAlerts.length > 0 && (
          <button
            type="button"
            className="ov-badge ov-badge-danger"
            onClick={onOpenFlood}
            title={openFloodAlerts[0].reason}
          >
            {openFloodAlerts.length} {openFloodAlerts.length === 1 ? 'alert' : 'alerts'}
          </button>
        )}
      </div>

      <div className="ov-card-body">
        {!hasGaugeInPlace && nearestFlood ? (
          <div className="ov-empty">
            <p className="ov-empty-note">
              No drain gauge in {ACCRA_PLACES[selectedLocation].name} yet
            </p>
            <p className="ov-empty-sub">
              Odaw drainage gauges are deployed in Nima and Asylum Down.
            </p>
            <button
              type="button"
              className="ov-nearest-chip"
              onClick={() => onSelectLocation(nearestFlood)}
            >
              View nearest: {ACCRA_PLACES[nearestFlood].name} →
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="ov-empty">
            <p className="ov-empty-note">Waiting for live drain gauge readings…</p>
          </div>
        ) : (
          <ul className="ov-list" aria-label="Drain water levels in centimetres">
            {rows.map(({ id, newest, stale, level, trend, placeId }) => {
              const scaleMax = Math.max(info.axisMax, Math.ceil(newest.value / 10) * 10);
              const fillPct = Math.min(100, Math.max(2, (newest.value / scaleMax) * 100));
              const watchPos = (info.watchFrom / scaleMax) * 100;
              const dangerPos = (info.dangerFrom / scaleMax) * 100;
              const barColor = stale ? 'var(--ink-muted)' : LEVEL_COLOR[level];

              return (
                <li key={id}>
                  <button
                    type="button"
                    className={`ov-bar-row${stale ? ' stale' : ''}`}
                    onClick={() => {
                      if (placeId) onSelectLocation(placeId);
                    }}
                    title={
                      stale
                        ? `${labels[id]}: last reading ${formatCm(newest.value)} cm (${ago(newest.ts, now)} ago)`
                        : `${labels[id]}: ${formatCm(newest.value)} cm · ${info.levelWords[level]}`
                    }
                  >
                    <div className="ov-row-top">
                      <span className="ov-row-name">{labels[id]}</span>
                      <span className="ov-row-meta">
                        <strong className={`ov-row-val level-${stale ? 'stale' : level}`}>
                          {formatCm(newest.value)} cm
                        </strong>
                        {trend && (
                          <span
                            className={`ov-trend tone-${TREND_TONE[trend]}`}
                            aria-label={info.trendWords[trend]}
                            title={info.trendWords[trend]}
                          >
                            {TREND_ARROW[trend]}
                          </span>
                        )}
                        <span className={`ov-chip ov-chip-${stale ? 'stale' : level}`}>
                          {stale ? `Stale · ${ago(newest.ts, now)}` : info.levelWords[level]}
                        </span>
                      </span>
                    </div>

                    <div className="ov-progress-track" aria-hidden="true">
                      <div
                        className="ov-progress-fill"
                        style={{ width: `${fillPct}%`, backgroundColor: barColor }}
                      />
                      <span
                        className="ov-marker ov-marker-watch"
                        style={{ left: `${watchPos}%` }}
                        title="Watch line (50 cm)"
                      />
                      <span
                        className="ov-marker ov-marker-danger"
                        style={{ left: `${dangerPos}%` }}
                        title="Flood warning line (60 cm)"
                      />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Bottom Open-Meteo 24 h rain forecast pill */}
      <div className={`ov-pill-foot ov-foot-${weatherPill.tone}`}>
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="ov-foot-ico"
          aria-hidden="true"
        >
          <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
        </svg>
        <span className="ov-pill-foot-text">{weatherPill.text}</span>
      </div>
    </article>
  );
}
