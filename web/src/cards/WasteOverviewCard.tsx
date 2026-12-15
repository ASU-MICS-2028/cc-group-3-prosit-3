// Overview Card 3 (right): Live waste bin fill levels, ETA to full, and AMA Makola depot collection route.
import { useMemo } from 'react';
import {
  ACCRA_PLACES,
  nearestWithDomain,
  type SelectedLocation,
} from '../accraPlaces';
import { DOMAINS, levelOf, sensorLabels, type Level } from '../domains';
import { ago, isStale } from '../readings';
import type { AllDomainsLive } from '../shell/nav';
import { planWasteRoute, type BinPrediction } from '../wasteRoute';

export interface WasteOverviewCardProps {
  selectedLocation: SelectedLocation;
  live: AllDomainsLive;
  now: number;
  onOpenWaste: () => void;
  onSelectLocation: (loc: SelectedLocation) => void;
}

const FILL_COLOR: Record<Level, string> = {
  normal: '#66bb6a',
  watch: '#f59e0b',
  danger: '#ef5350',
};

function etaLabel(bin: BinPrediction): string {
  if (bin.latestPct >= 90 || bin.hoursToFull === 0) return 'Now';
  if (bin.hoursToFull !== null) return `~${bin.hoursToFull.toFixed(1)} h`;
  return 'Steady';
}

export function WasteOverviewCard({
  selectedLocation,
  live,
  now,
  onOpenWaste,
  onSelectLocation,
}: WasteOverviewCardProps) {
  const info = DOMAINS.waste;

  const hasBinInPlace =
    selectedLocation === 'all' || ACCRA_PLACES[selectedLocation].domains.includes('waste');

  const plan = useMemo(
    () => planWasteRoute(live.byDomain.waste, live.lastSeenByDomain.waste),
    [live.byDomain.waste, live.lastSeenByDomain.waste],
  );

  // Label using all known waste devices so Makola's two bins always keep "Makola · bin 1 / bin 2".
  const labels = useMemo(
    () => sensorLabels(info, plan.predictions.map((p) => p.deviceId)),
    [info, plan.predictions],
  );

  const scopedBins = useMemo(() => {
    const filtered =
      selectedLocation === 'all'
        ? plan.predictions
        : plan.predictions.filter((p) => p.placeId === selectedLocation);

    return [...filtered].sort((a, b) =>
      b.latestPct !== a.latestPct
        ? b.latestPct - a.latestPct
        : a.deviceId.localeCompare(b.deviceId),
    );
  }, [plan.predictions, selectedLocation]);

  const scopedDueCount =
    selectedLocation === 'all'
      ? plan.dueCount
      : scopedBins.filter((b) => b.due).length;

  const subtitle =
    selectedLocation === 'all'
      ? '70% soon · 90% collect now'
      : `${ACCRA_PLACES[selectedLocation].name} · 70% soon · 90% collect now`;

  const nearestWaste =
    selectedLocation !== 'all' ? nearestWithDomain(selectedLocation, 'waste') : null;

  // Route summary bottom pill (always truthful about depot vs round-trip stops).
  const routeSummary = useMemo(() => {
    if (plan.stops.length > 0) {
      const path = plan.stops.map((id) => ACCRA_PLACES[id].name).join(' → ');
      return {
        tone: 'warn' as const,
        text: `Route: ${path} (${plan.roundTripKm.toFixed(1)} km)`,
      };
    }
    if (plan.dueCount > 0) {
      return {
        tone: 'warn' as const,
        text: 'Due bin at Makola depot · no off-site trip needed',
      };
    }
    return {
      tone: 'normal' as const,
      text: 'All monitored bins below 90% threshold',
    };
  }, [plan]);

  return (
    <article className="data-card ov-card ov-waste-card" aria-label="Waste bins overview">
      <div className="ov-card-head">
        <div className="ov-head-text">
          <div className="ov-title-row">
            <button type="button" className="ov-card-title-btn" onClick={onOpenWaste}>
              Waste Bins
            </button>
            <button type="button" className="ov-details-link" onClick={onOpenWaste}>
              Details →
            </button>
          </div>
          <p className="ov-card-sub">{subtitle}</p>
        </div>

        {scopedDueCount > 0 && (
          <button
            type="button"
            className="ov-badge ov-badge-warn"
            onClick={onOpenWaste}
            title="Bins at 90% or projected full within 12 hours"
          >
            {scopedDueCount} due
          </button>
        )}
      </div>

      <div className="ov-card-body">
        {!hasBinInPlace && nearestWaste ? (
          <div className="ov-empty">
            <p className="ov-empty-note">
              No bin sensor in {ACCRA_PLACES[selectedLocation].name} yet
            </p>
            <p className="ov-empty-sub">
              Smart bin sensors are deployed in Makola, Jamestown, and Nima.
            </p>
            <button
              type="button"
              className="ov-nearest-chip"
              onClick={() => onSelectLocation(nearestWaste)}
            >
              View nearest: {ACCRA_PLACES[nearestWaste].name} →
            </button>
          </div>
        ) : scopedBins.length === 0 ? (
          <div className="ov-empty">
            <p className="ov-empty-note">Waiting for live waste bin readings…</p>
          </div>
        ) : (
          <ul className="ov-list" aria-label="Waste bin fill percentages">
            {scopedBins.map((bin) => {
              const history = live.byDomain.waste[bin.deviceId] ?? [];
              const newest = history[history.length - 1] ?? live.lastSeenByDomain.waste[bin.deviceId];
              const stale = newest ? isStale(newest, now) : false;
              const level = levelOf(info, bin.latestPct);
              const barColor = stale ? 'var(--ink-muted)' : FILL_COLOR[level];
              const widthPct = Math.min(100, Math.max(2, bin.latestPct));
              const eta = stale && newest ? `Stale · ${ago(newest.ts, now)}` : etaLabel(bin);

              return (
                <li key={bin.deviceId}>
                  <button
                    type="button"
                    className={`ov-bar-row${stale ? ' stale' : ''}`}
                    onClick={() => onSelectLocation(bin.placeId)}
                    title={`${labels[bin.deviceId]}: ${Math.round(bin.latestPct)}% · ${eta}`}
                  >
                    <div className="ov-row-top">
                      <span className="ov-row-name">{labels[bin.deviceId]}</span>
                      <span className="ov-row-meta">
                        <strong className={`ov-row-val level-${stale ? 'stale' : level}`}>
                          {Math.round(bin.latestPct)}%
                        </strong>
                        <span
                          className={`ov-chip ov-chip-${
                            stale
                              ? 'stale'
                              : bin.status === 'collect_now'
                                ? 'danger'
                                : bin.status === 'due_soon'
                                  ? 'watch'
                                  : 'normal'
                          }`}
                        >
                          {eta}
                        </span>
                      </span>
                    </div>

                    <div className="ov-progress-track" aria-hidden="true">
                      <div
                        className="ov-progress-fill"
                        style={{ width: `${widthPct}%`, backgroundColor: barColor }}
                      />
                      <span
                        className="ov-marker ov-marker-watch"
                        style={{ left: '70%' }}
                        title="Collect soon (70%)"
                      />
                      <span
                        className="ov-marker ov-marker-danger"
                        style={{ left: '90%' }}
                        title="Collect now (90%)"
                      />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Bottom AMA collection route pill */}
      <div className={`ov-pill-foot ov-foot-${routeSummary.tone}`}>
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
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
        <span className="ov-pill-foot-text">{routeSummary.text}</span>
      </div>
    </article>
  );
}
