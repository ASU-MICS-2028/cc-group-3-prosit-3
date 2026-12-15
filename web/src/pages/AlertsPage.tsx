// Operations / Alerts page: live operational alert queue (API alerts + live telemetry advisories),
// sticky selected-alert inspector with session acknowledgement, and real system alert rules.
import { useMemo, useState } from 'react';
import {
  ACCRA_PLACES,
  PLACE_IDS,
  placeIdOf,
  type AccraPlaceId,
  type SelectedLocation,
} from '../accraPlaces';
import type { Alert, Domain, Reading } from '../api';
import { DOMAINS, placeOf, trendOf } from '../domains';
import { ago, isStale } from '../readings';
import type { AlertBuckets, AllDomainsLive, NavView } from '../shell/nav';
import {
  TIMEFRAMES,
  accraClockShort,
  accraDateShort,
  downloadJson,
  timeframeWindow,
  type Timeframe,
} from './pageHelpers';

export interface AlertsPageProps {
  live: AllDomainsLive;
  alerts: AlertBuckets;
  loading: boolean;
  now: number;
  selectedLocation: SelectedLocation;
  onSelectLocation: (loc: SelectedLocation) => void;
  onRefresh: () => void;
  onFocusLocation: (loc: AccraPlaceId) => void;
  onOpenView: (v: NavView) => void;
}

type Severity = 'critical' | 'warning' | 'watch';
type QueueTab = 'open' | 'acknowledged' | 'resolved';
type Owner = 'Environment desk' | 'Drainage team' | 'Waste crew' | 'Unassigned';

interface TimelineEntry {
  time: string;
  text: string;
}

interface AlertItem {
  id: string;
  severity: Severity;
  status: 'open' | 'closed';
  title: string;
  inspectorTitle: string;
  subtitle: string;
  domain: Domain;
  origin: 'API alert' | 'Live threshold' | 'Device health';
  source: string | null;
  sinceIso: string;
  latestIso: string;
  placeId: AccraPlaceId | null;
  placeName: string;
  deviceId?: string;
  owner: Owner;
  ruleName: string;
  summaryText: string;
  timeline: TimelineEntry[];
}

interface RuleSpec {
  id: string;
  name: string;
  description: string;
}

const ALERT_RULES: RuleSpec[] = [
  {
    id: 'flood_warning',
    name: 'Flood warning',
    description: 'Drain level ≥ 60 cm; closes below 50 cm (api/alerts.py)',
  },
  {
    id: 'drain_rising',
    name: 'Drain rising fast',
    description: 'Water level rises ≥ 15 cm within 15 min (api/alerts.py)',
  },
  {
    id: 'air_unhealthy',
    name: 'Air unhealthy',
    description: 'PM2.5 above 55.5 µg/m³ (sensitive watch at 35.5 µg/m³)',
  },
  {
    id: 'bin_collect',
    name: 'Bin collect soon',
    description: 'Fill ≥ 70% (urgent collect now at ≥ 90%)',
  },
  {
    id: 'device_silent',
    name: 'Device silent',
    description: 'No reading received for > 3 min',
  },
];

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 0,
  warning: 1,
  watch: 2,
};

function toPlaceId(neighbourhood: string, deviceId?: string): AccraPlaceId | null {
  if (deviceId) {
    const fromDev = placeIdOf(deviceId);
    if (fromDev) return fromDev;
  }
  const slug = neighbourhood.trim().toLowerCase().replace(/\s+/g, '-');
  return slug in ACCRA_PLACES ? (slug as AccraPlaceId) : null;
}

function isSimulatedSource(source: string | null | undefined): boolean {
  if (!source) return false;
  return source.toLowerCase().includes('sim');
}

function sourceLabel(source: string | null | undefined): string {
  if (!source) return 'live';
  if (isSimulatedSource(source)) return 'simulated';
  if (source.toLowerCase().includes('openaq')) return 'OpenAQ';
  return source;
}

function formatValue(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

function formatSince(iso: string, now: number): string {
  const ageMs = Math.max(0, now - Date.parse(iso));
  if (ageMs >= 24 * 60 * 60 * 1000) return ago(iso, now);
  return accraClockShort(iso);
}

function domainStationNoun(domain: Domain): string {
  if (domain === 'air_quality') return 'air station';
  if (domain === 'flood') return 'drain gauge';
  return 'bin sensor';
}

function domainOwner(domain: Domain): Owner {
  if (domain === 'air_quality') return 'Environment desk';
  if (domain === 'flood') return 'Drainage team';
  return 'Waste crew';
}

function domainNavLabel(domain: Domain): string {
  if (domain === 'air_quality') return 'Air quality';
  if (domain === 'flood') return 'Flood & drains';
  return 'Waste bins';
}

function findThresholdStartIso(series: Reading[] | undefined, threshold: number, fallbackIso: string): string {
  if (!series || series.length === 0) return fallbackIso;
  let start = series[series.length - 1].ts;
  for (let i = series.length - 1; i >= 0; i--) {
    if (series[i].value >= threshold) {
      start = series[i].ts;
    } else {
      break;
    }
  }
  return start;
}

function mapApiAlert(alert: Alert, live: AllDomainsLive, now: number): AlertItem {
  const placeId = toPlaceId(alert.neighbourhood, alert.device_id);
  const placeName = placeId ? ACCRA_PLACES[placeId].name : alert.neighbourhood;
  const info = DOMAINS[alert.domain];
  const latestMap = live.lastSeenByDomain[alert.domain] ?? {};
  const matchingReading: Reading | undefined = alert.device_id
    ? latestMap[alert.device_id]
    : Object.values(latestMap).find((r) => placeIdOf(r.device_id) === placeId);
  const series = matchingReading ? live.byDomain[alert.domain]?.[matchingReading.device_id] : undefined;
  const trend = series ? trendOf(info, series) : null;
  const source = matchingReading?.source ?? null;

  const severity: Severity =
    alert.kind === 'flood_warning'
      ? 'critical'
      : alert.kind === 'anomaly'
        ? 'warning'
        : 'watch';

  const ruleName =
    alert.kind === 'flood_warning'
      ? 'Flood warning'
      : alert.kind === 'anomaly'
        ? 'Drain rising fast'
        : 'Bin collect soon';

  const title =
    alert.kind === 'flood_warning'
      ? `${placeName} flood warning${matchingReading ? ` (${formatValue(matchingReading.value)} ${info.unit})` : ''}`
      : alert.kind === 'anomaly'
        ? `${placeName} drain rising fast${matchingReading ? ` (${formatValue(matchingReading.value)} ${info.unit})` : ''}`
        : `${placeName} bin due for collection${matchingReading ? ` (${formatValue(matchingReading.value)}%)` : ''}`;

  const inspectorTitle =
    alert.kind === 'flood_warning'
      ? `${placeName} flood warning`
      : alert.kind === 'anomaly'
        ? `${placeName} drain rising fast`
        : `${placeName} bin due for collection`;

  const simNote = isSimulatedSource(source)
    ? ' The source is a simulated monitor, so check before you go public.'
    : '';
  const readingSnippet = matchingReading
    ? ` Latest reading: ${formatValue(matchingReading.value)} ${info.unit}${trend ? ` (${info.trendWords[trend].toLowerCase()})` : ''}.`
    : '';
  const summaryText = `${alert.reason}.${readingSnippet}${simNote}`;

  const timeline: TimelineEntry[] = [
    {
      time: accraClockShort(alert.opened_at),
      text: `Alert raised by ${ruleName} (api/alerts.py)`,
    },
    {
      time: accraDateShort(alert.opened_at),
      text: alert.device_id
        ? `Device ${alert.device_id} · ${alert.neighbourhood}`
        : `Neighbourhood: ${alert.neighbourhood}`,
    },
  ];

  if (alert.status === 'closed') {
    timeline.push({
      time: matchingReading ? accraClockShort(matchingReading.ts) : 'Closed',
      text: matchingReading
        ? `Resolved · latest reading ${formatValue(matchingReading.value)} ${info.unit}`
        : 'Resolved automatically once readings returned below threshold',
    });
  } else if (matchingReading) {
    const stale = isStale(matchingReading, now);
    timeline.push({
      time: accraClockShort(matchingReading.ts),
      text: stale
        ? `Last reading ${formatValue(matchingReading.value)} ${info.unit} (${ago(matchingReading.ts, now)} ago)`
        : `${trend ? `${info.trendWords[trend]}: ` : 'Latest: '}${formatValue(matchingReading.value)} ${info.unit}`,
    });
  }

  return {
    id: `api:${alert.id}`,
    severity,
    status: alert.status,
    title,
    inspectorTitle,
    subtitle: `${info.tab} · ${sourceLabel(source)} · API alert`,
    domain: alert.domain,
    origin: 'API alert',
    source,
    sinceIso: alert.opened_at,
    latestIso: matchingReading?.ts ?? alert.opened_at,
    placeId,
    placeName,
    deviceId: alert.device_id ?? matchingReading?.device_id,
    owner: severity === 'critical' ? 'Unassigned' : domainOwner(alert.domain),
    ruleName,
    summaryText,
    timeline,
  };
}

function buildLiveAdvisories(
  live: AllDomainsLive,
  openApiAlerts: Alert[],
  now: number,
): AlertItem[] {
  const items: AlertItem[] = [];

  // Track devices/places already represented by open API alerts so we never duplicate the same alert.
  const openFloodDevices = new Set<string>();
  const openFloodPlaces = new Set<AccraPlaceId>();
  const openBinDevices = new Set<string>();
  for (const a of openApiAlerts) {
    if (a.domain === 'flood') {
      if (a.device_id) openFloodDevices.add(a.device_id);
      const pid = toPlaceId(a.neighbourhood, a.device_id);
      if (pid) openFloodPlaces.add(pid);
    }
    if (a.domain === 'waste' && a.device_id) {
      openBinDevices.add(a.device_id);
    }
  }

  let closestApproachingBin: { reading: Reading; placeId: AccraPlaceId | null; placeName: string } | null = null;

  for (const r of live.allLatest) {
    const placeId = placeIdOf(r.device_id);
    const placeName = placeId ? ACCRA_PLACES[placeId].name : placeOf(r.device_id);
    const info = DOMAINS[r.domain];
    const series = live.byDomain[r.domain]?.[r.device_id];
    const trend = series ? trendOf(info, series) : null;
    const simNote = isSimulatedSource(r.source)
      ? ' The source is a simulated monitor, so check before you go public.'
      : '';

    // 1. Device health: stale / silent sensor (> 3 min)
    if (isStale(r, now)) {
      const silentFor = ago(r.ts, now);
      const station = domainStationNoun(r.domain);
      items.push({
        id: `stale:${r.domain}:${r.device_id}`,
        severity: 'warning',
        status: 'open',
        title: `${placeName} ${station} silent for ${silentFor}`,
        inspectorTitle: `${placeName} ${station} silent`,
        subtitle: `Device health · ${sourceLabel(r.source)}`,
        domain: r.domain,
        origin: 'Device health',
        source: r.source ?? null,
        sinceIso: r.ts,
        latestIso: r.ts,
        placeId,
        placeName,
        deviceId: r.device_id,
        owner: 'Unassigned',
        ruleName: 'Device silent',
        summaryText: `No reading received from ${r.device_id} for ${silentFor}. Last value was ${formatValue(r.value)} ${info.unit} at ${accraDateShort(r.ts)} GMT. Rule: Device silent (> 3 min without telemetry).${simNote}`,
        timeline: [
          {
            time: accraClockShort(r.ts),
            text: `Last reading received: ${formatValue(r.value)} ${info.unit}`,
          },
          {
            time: accraDateShort(r.ts),
            text: `Device ${r.device_id} (${info.tab})`,
          },
          {
            time: 'Now',
            text: `Silent for ${silentFor} · exceeds 3 min health threshold`,
          },
        ],
      });
      continue;
    }

    // 2. Fresh Air Quality thresholds
    if (r.domain === 'air_quality') {
      if (r.value >= DOMAINS.air_quality.dangerFrom) {
        const sinceIso = findThresholdStartIso(series, DOMAINS.air_quality.dangerFrom, r.ts);
        const valStr = formatValue(r.value);
        const spanMin = Math.max(1, Math.round((now - Date.parse(sinceIso)) / 60000));
        items.push({
          id: `live:air_quality:${r.device_id}`,
          severity: 'critical',
          status: 'open',
          title: `${placeName} PM2.5 crossed Unhealthy (${valStr} µg/m³)`,
          inspectorTitle: `${placeName} PM2.5 crossed Unhealthy`,
          subtitle: `Air · ${sourceLabel(r.source)} · Live threshold`,
          domain: 'air_quality',
          origin: 'Live threshold',
          source: r.source ?? null,
          sinceIso,
          latestIso: r.ts,
          placeId,
          placeName,
          deviceId: r.device_id,
          owner: 'Unassigned',
          ruleName: 'Air unhealthy',
          summaryText: `${valStr} µg/m³${trend ? ` (${info.trendWords[trend].toLowerCase()})` : ''} for ${spanMin} min. Rule: PM2.5 ≥ 55.5 µg/m³ (US EPA Unhealthy).${simNote}`,
          timeline: [
            {
              time: accraClockShort(sinceIso),
              text: 'Crossed Unhealthy line (55.5 µg/m³)',
            },
            {
              time: accraClockShort(r.ts),
              text: `Live threshold check · ${r.device_id}`,
            },
            {
              time: accraClockShort(r.ts),
              text: `${trend ? `${info.trendWords[trend]}: ` : 'Latest: '}${valStr} µg/m³`,
            },
          ],
        });
      } else if (r.value >= DOMAINS.air_quality.watchFrom) {
        const sinceIso = findThresholdStartIso(series, DOMAINS.air_quality.watchFrom, r.ts);
        const valStr = formatValue(r.value);
        items.push({
          id: `live:air_quality:${r.device_id}`,
          severity: 'watch',
          status: 'open',
          title: `${placeName} PM2.5 at risk (${valStr} µg/m³)`,
          inspectorTitle: `${placeName} PM2.5 at risk`,
          subtitle: `Air · ${sourceLabel(r.source)} · Live threshold`,
          domain: 'air_quality',
          origin: 'Live threshold',
          source: r.source ?? null,
          sinceIso,
          latestIso: r.ts,
          placeId,
          placeName,
          deviceId: r.device_id,
          owner: 'Environment desk',
          ruleName: 'Air sensitive watch',
          summaryText: `${valStr} µg/m³${trend ? ` (${info.trendWords[trend].toLowerCase()})` : ''}. Rule: PM2.5 ≥ 35.5 µg/m³ (unhealthy for sensitive groups).${simNote}`,
          timeline: [
            {
              time: accraClockShort(sinceIso),
              text: 'Entered At-risk zone (≥ 35.5 µg/m³)',
            },
            {
              time: accraClockShort(r.ts),
              text: `Live threshold check · ${r.device_id}`,
            },
            {
              time: accraClockShort(r.ts),
              text: `${trend ? `${info.trendWords[trend]}: ` : 'Latest: '}${valStr} µg/m³`,
            },
          ],
        });
      }
      continue;
    }

    // 3. Fresh Flood thresholds (skip if already in open API alerts)
    if (r.domain === 'flood') {
      const coveredByApi = openFloodDevices.has(r.device_id) || (placeId !== null && openFloodPlaces.has(placeId));
      if (coveredByApi) continue;

      if (r.value >= DOMAINS.flood.dangerFrom) {
        const sinceIso = findThresholdStartIso(series, DOMAINS.flood.dangerFrom, r.ts);
        const valStr = formatValue(r.value);
        items.push({
          id: `live:flood:${r.device_id}`,
          severity: 'critical',
          status: 'open',
          title: `${placeName} drain crossed flood warning (${valStr} cm)`,
          inspectorTitle: `${placeName} drain crossed flood warning`,
          subtitle: `Flood · ${sourceLabel(r.source)} · Live threshold`,
          domain: 'flood',
          origin: 'Live threshold',
          source: r.source ?? null,
          sinceIso,
          latestIso: r.ts,
          placeId,
          placeName,
          deviceId: r.device_id,
          owner: 'Unassigned',
          ruleName: 'Flood warning',
          summaryText: `Water level at ${valStr} cm${trend ? ` (${info.trendWords[trend].toLowerCase()})` : ''}. Rule: Drain level ≥ 60 cm; closes below 50 cm.${simNote}`,
          timeline: [
            {
              time: accraClockShort(sinceIso),
              text: 'Crossed 60 cm flood warning line',
            },
            {
              time: accraClockShort(r.ts),
              text: `Live threshold check · ${r.device_id}`,
            },
            {
              time: accraClockShort(r.ts),
              text: `${trend ? `${info.trendWords[trend]}: ` : 'Latest: '}${valStr} cm`,
            },
          ],
        });
      } else if (r.value >= DOMAINS.flood.watchFrom) {
        const sinceIso = findThresholdStartIso(series, DOMAINS.flood.watchFrom, r.ts);
        const valStr = formatValue(r.value);
        items.push({
          id: `live:flood:${r.device_id}`,
          severity: 'warning',
          status: 'open',
          title: `${placeName} drain on watch (${valStr} cm)`,
          inspectorTitle: `${placeName} drain on watch`,
          subtitle: `Flood · ${sourceLabel(r.source)} · Live threshold`,
          domain: 'flood',
          origin: 'Live threshold',
          source: r.source ?? null,
          sinceIso,
          latestIso: r.ts,
          placeId,
          placeName,
          deviceId: r.device_id,
          owner: 'Drainage team',
          ruleName: 'Drain watch',
          summaryText: `Water level at ${valStr} cm${trend ? ` (${info.trendWords[trend].toLowerCase()})` : ''}. Approaching the 60 cm flood warning threshold.${simNote}`,
          timeline: [
            {
              time: accraClockShort(sinceIso),
              text: 'Entered 50 cm drain watch band',
            },
            {
              time: accraClockShort(r.ts),
              text: `Live threshold check · ${r.device_id}`,
            },
            {
              time: accraClockShort(r.ts),
              text: `${trend ? `${info.trendWords[trend]}: ` : 'Latest: '}${valStr} cm`,
            },
          ],
        });
      }
      continue;
    }

    // 4. Fresh Waste bin thresholds
    if (r.domain === 'waste') {
      if (openBinDevices.has(r.device_id)) continue;

      if (r.value >= DOMAINS.waste.dangerFrom) {
        const sinceIso = findThresholdStartIso(series, DOMAINS.waste.dangerFrom, r.ts);
        const valStr = formatValue(r.value);
        items.push({
          id: `live:waste:${r.device_id}`,
          severity: 'critical',
          status: 'open',
          title: `${placeName} bin at ${valStr}%, collect now`,
          inspectorTitle: `${placeName} bin requires immediate collection`,
          subtitle: `Bins · ${sourceLabel(r.source)} · Live threshold`,
          domain: 'waste',
          origin: 'Live threshold',
          source: r.source ?? null,
          sinceIso,
          latestIso: r.ts,
          placeId,
          placeName,
          deviceId: r.device_id,
          owner: 'Waste crew',
          ruleName: 'Bin collect now',
          summaryText: `Fill level reached ${valStr}%${trend ? ` (${info.trendWords[trend].toLowerCase()})` : ''}. Rule: Urgent collection at ≥ 90% fill.${simNote}`,
          timeline: [
            {
              time: accraClockShort(sinceIso),
              text: 'Crossed 90% urgent collection line',
            },
            {
              time: accraClockShort(r.ts),
              text: `Live threshold check · ${r.device_id}`,
            },
            {
              time: accraClockShort(r.ts),
              text: `${trend ? `${info.trendWords[trend]}: ` : 'Latest: '}${valStr}% fill`,
            },
          ],
        });
      } else if (r.value >= DOMAINS.waste.watchFrom) {
        const sinceIso = findThresholdStartIso(series, DOMAINS.waste.watchFrom, r.ts);
        const valStr = formatValue(r.value);
        items.push({
          id: `live:waste:${r.device_id}`,
          severity: 'watch',
          status: 'open',
          title: `${placeName} bin at ${valStr}%, collect soon`,
          inspectorTitle: `${placeName} bin collect soon`,
          subtitle: `Bins · ${sourceLabel(r.source)} · Live threshold`,
          domain: 'waste',
          origin: 'Live threshold',
          source: r.source ?? null,
          sinceIso,
          latestIso: r.ts,
          placeId,
          placeName,
          deviceId: r.device_id,
          owner: 'Waste crew',
          ruleName: 'Bin collect soon',
          summaryText: `Fill level at ${valStr}%${trend ? ` (${info.trendWords[trend].toLowerCase()})` : ''}. Rule: Add to next AMA collection loop at ≥ 70% fill.${simNote}`,
          timeline: [
            {
              time: accraClockShort(sinceIso),
              text: 'Reached 70% collect-soon line',
            },
            {
              time: accraClockShort(r.ts),
              text: `Live threshold check · ${r.device_id}`,
            },
            {
              time: accraClockShort(r.ts),
              text: `${trend ? `${info.trendWords[trend]}: ` : 'Latest: '}${valStr}% fill`,
            },
          ],
        });
      } else if (r.value >= 60) {
        if (!closestApproachingBin || r.value > closestApproachingBin.reading.value) {
          closestApproachingBin = { reading: r, placeId, placeName };
        }
      }
    }
  }

  // Surface the closest fresh bin ≥ 60% as a Watch advisory ("nearing collect soon") when no bin is ≥ 70% yet
  const hasHighBin = items.some((i) => i.domain === 'waste' && i.origin === 'Live threshold');
  if (!hasHighBin && closestApproachingBin) {
    const { reading: r, placeId, placeName } = closestApproachingBin;
    const info = DOMAINS.waste;
    const series = live.byDomain.waste?.[r.device_id];
    const trend = series ? trendOf(info, series) : null;
    const valStr = formatValue(r.value);
    const simNote = isSimulatedSource(r.source)
      ? ' The source is a simulated monitor, so check before you go public.'
      : '';
    items.push({
      id: `live:waste:${r.device_id}`,
      severity: 'watch',
      status: 'open',
      title: `${placeName} bin at ${valStr}%, nearing collect soon`,
      inspectorTitle: `${placeName} bin nearing collect soon`,
      subtitle: `Bins · ${sourceLabel(r.source)} · Live threshold`,
      domain: 'waste',
      origin: 'Live threshold',
      source: r.source ?? null,
      sinceIso: r.ts,
      latestIso: r.ts,
      placeId,
      placeName,
      deviceId: r.device_id,
      owner: 'Waste crew',
      ruleName: 'Bin collect soon',
      summaryText: `Fill level at ${valStr}%${trend ? ` (${info.trendWords[trend].toLowerCase()})` : ''}, approaching the 70% collect-soon threshold.${simNote}`,
      timeline: [
        {
          time: accraClockShort(r.ts),
          text: `Approaching 70% threshold (${valStr}%)`,
        },
        {
          time: accraClockShort(r.ts),
          text: `Live threshold check · ${r.device_id}`,
        },
        {
          time: accraClockShort(r.ts),
          text: `${trend ? `${info.trendWords[trend]}: ` : 'Latest: '}${valStr}% fill`,
        },
      ],
    });
  }

  return items;
}

function severityLabel(sev: Severity, status: 'open' | 'closed'): string {
  if (status === 'closed') return 'Resolved';
  if (sev === 'critical') return 'Critical';
  if (sev === 'warning') return 'Warning';
  return 'Watch';
}

function inspectorKicker(item: AlertItem, now: number): string {
  if (item.status === 'closed') return 'RESOLVED · CLOSED';
  const sevUpper = item.severity.toUpperCase();
  if (item.origin === 'Device health') {
    return `${sevUpper} · SILENT ${ago(item.sinceIso, now).toUpperCase()}`;
  }
  const ageMin = Math.max(0, Math.round((now - Date.parse(item.sinceIso)) / 60000));
  if (item.origin === 'API alert') {
    return `${sevUpper} · OPEN ${ageMin < 1 ? 'NOW' : ago(item.sinceIso, now).toUpperCase()}`;
  }
  return ageMin >= 2 ? `${sevUpper} · LIVE (${ago(item.sinceIso, now).toUpperCase()})` : `${sevUpper} · LIVE`;
}

export function AlertsPage({
  live,
  alerts,
  loading,
  now,
  selectedLocation,
  onSelectLocation,
  onRefresh,
  onFocusLocation,
  onOpenView,
}: AlertsPageProps) {
  const [timeframe, setTimeframe] = useState<Timeframe>('live');
  const [tab, setTab] = useState<QueueTab>('open');
  const [ackedIds, setAckedIds] = useState<Set<string>>(() => new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { allOpenItems, resolvedItems } = useMemo(() => {
    const apiOpen = alerts.open.map((a) => mapApiAlert(a, live, now));
    const liveAdvisories = buildLiveAdvisories(live, alerts.open, now);
    const combinedOpen = [...apiOpen, ...liveAdvisories]
      .filter((item) => selectedLocation === 'all' || item.placeId === selectedLocation)
      .sort((a, b) => {
        const diff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
        if (diff !== 0) return diff;
        return Date.parse(b.sinceIso) - Date.parse(a.sinceIso);
      });

    const win = timeframeWindow(timeframe, new Date(now));
    const fromMs = win.from.getTime();
    const closed = alerts.closed
      .map((a) => mapApiAlert(a, live, now))
      .filter((item) => selectedLocation === 'all' || item.placeId === selectedLocation)
      .filter((item) => timeframe === 'live' || Date.parse(item.sinceIso) >= fromMs)
      .sort((a, b) => Date.parse(b.sinceIso) - Date.parse(a.sinceIso));

    return { allOpenItems: combinedOpen, resolvedItems: closed };
  }, [alerts.open, alerts.closed, live, now, selectedLocation, timeframe]);

  const unackedOpenItems = useMemo(
    () => allOpenItems.filter((item) => !ackedIds.has(item.id)),
    [allOpenItems, ackedIds],
  );

  const ackedOpenItems = useMemo(
    () => allOpenItems.filter((item) => ackedIds.has(item.id)),
    [allOpenItems, ackedIds],
  );

  const displayedRows =
    tab === 'open' ? unackedOpenItems : tab === 'acknowledged' ? ackedOpenItems : resolvedItems;

  const allItemsById = useMemo(() => {
    const map = new Map<string, AlertItem>();
    for (const item of allOpenItems) map.set(item.id, item);
    for (const item of resolvedItems) map.set(item.id, item);
    return map;
  }, [allOpenItems, resolvedItems]);

  // Keep selected item visible in the inspector even right after acknowledging it,
  // otherwise default to the top item in the active queue tab.
  const selectedItem: AlertItem | null = useMemo(() => {
    if (selectedId && displayedRows.some((r) => r.id === selectedId)) {
      return allItemsById.get(selectedId) ?? null;
    }
    if (selectedId && allItemsById.has(selectedId)) {
      return allItemsById.get(selectedId) ?? null;
    }
    return displayedRows[0] ?? allOpenItems[0] ?? null;
  }, [selectedId, displayedRows, allItemsById, allOpenItems]);

  function toggleAcknowledge(id: string) {
    setAckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setSelectedId(id);
  }

  function handleExport() {
    downloadJson(`accra-alerts-${timeframe}.json`, {
      exported_at: new Date(now).toISOString(),
      timeframe,
      district: selectedLocation,
      summary: {
        open_unacknowledged: unackedOpenItems.length,
        acknowledged_this_session: ackedOpenItems.length,
        resolved: resolvedItems.length,
      },
      open_queue: unackedOpenItems,
      acknowledged_queue: ackedOpenItems,
      resolved_alerts: resolvedItems,
      rules: ALERT_RULES,
    });
  }

  return (
    <div className="ed-page" aria-label="Alerts operations">
      <style>{ALERTS_SCOPED_CSS}</style>

      {/* Header bar */}
      <header className="ed-page-head">
        <div>
          <p className="ed-crumb">Operations / Alerts</p>
          <h1 className="ed-title">Alerts</h1>
          <p className="ed-sub">
            {unackedOpenItems.length} open · {ackedOpenItems.length} acknowledged this session
          </p>
        </div>

        <div className="ed-head-controls">
          <div className="ed-seg" role="group" aria-label="Timeframe">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                className={`ed-seg-btn${timeframe === tf.id ? ' active' : ''}`}
                aria-pressed={timeframe === tf.id}
                onClick={() => setTimeframe(tf.id)}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <label className="ed-select-wrap" aria-label="Filter by district">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
              <path d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <select
              className="ed-select"
              value={selectedLocation}
              onChange={(e) => onSelectLocation(e.target.value as SelectedLocation)}
            >
              <option value="all">All districts</option>
              {PLACE_IDS.map((id) => (
                <option key={id} value={id}>
                  {ACCRA_PLACES[id].name}
                </option>
              ))}
            </select>
            <svg className="ed-select-caret" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </label>

          <button type="button" className="ed-btn-dark" onClick={handleExport}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Export report
          </button>
        </div>
      </header>

      {/* Main 64% / 36% editorial split */}
      <div className="ed-split-64">
        <div className="al-left-stack">
          {/* Row 1 Left: Alert queue */}
          <section className="ed-card al-queue-card" aria-label="Alert queue">
            <div className="al-card-head">
              <div>
                <h2 className="ed-card-title">Alert queue</h2>
                <p className="ed-card-sub">Newest critical first</p>
              </div>

              <div className="al-filter-pills" role="tablist" aria-label="Alert queue filter">
                <button
                  type="button"
                  role="tab"
                  className={`al-pill${tab === 'open' ? ' active' : ''}`}
                  aria-selected={tab === 'open'}
                  onClick={() => setTab('open')}
                >
                  Open {unackedOpenItems.length}
                </button>
                <button
                  type="button"
                  role="tab"
                  className={`al-pill${tab === 'acknowledged' ? ' active' : ''}`}
                  aria-selected={tab === 'acknowledged'}
                  onClick={() => setTab('acknowledged')}
                >
                  Acknowledged{ackedOpenItems.length > 0 ? ` ${ackedOpenItems.length}` : ''}
                </button>
                <button
                  type="button"
                  role="tab"
                  className={`al-pill${tab === 'resolved' ? ' active' : ''}`}
                  aria-selected={tab === 'resolved'}
                  onClick={() => setTab('resolved')}
                >
                  Resolved{resolvedItems.length > 0 ? ` ${resolvedItems.length}` : ''}
                </button>
                <button
                  type="button"
                  className="al-pill al-pill-ghost"
                  onClick={onRefresh}
                  disabled={loading}
                >
                  {loading ? 'Refreshing…' : 'Refresh'}
                </button>
              </div>
            </div>

            {loading && displayedRows.length === 0 ? (
              <div className="al-empty">
                <p>Loading alerts from the SmartCity API…</p>
              </div>
            ) : displayedRows.length === 0 ? (
              <div className="al-empty">
                <strong>
                  {tab === 'open'
                    ? 'No open alerts right now'
                    : tab === 'acknowledged'
                      ? 'No alerts acknowledged this session'
                      : 'No resolved alerts in this timeframe'}
                </strong>
                <p>
                  {tab === 'open'
                    ? selectedLocation === 'all'
                      ? 'All live drains, air stations, and waste bins are currently reporting within thresholds.'
                      : `No active alerts or silent devices in ${ACCRA_PLACES[selectedLocation].name}.`
                    : tab === 'acknowledged'
                      ? 'Click Acknowledge on any open alert to track it during your shift.'
                      : 'Closed alerts from api/alerts.py will appear here automatically.'}
                </p>
                {selectedLocation !== 'all' && (
                  <button
                    type="button"
                    className="ed-btn-outline"
                    onClick={() => onSelectLocation('all')}
                  >
                    Show all districts
                  </button>
                )}
              </div>
            ) : (
              <div className="al-table-wrap">
                <table className="al-table">
                  <thead>
                    <tr>
                      <th>Severity</th>
                      <th>Alert</th>
                      <th>Since</th>
                      <th>Owner</th>
                      <th aria-label="Action" />
                    </tr>
                  </thead>
                  <tbody>
                    {displayedRows.map((item) => {
                      const isSelected = selectedItem?.id === item.id;
                      const isAcked = ackedIds.has(item.id);
                      const badgeClass =
                        item.status === 'closed' ? 'resolved' : item.severity;
                      return (
                        <tr
                          key={item.id}
                          className={isSelected ? 'selected' : undefined}
                          onClick={() => setSelectedId(item.id)}
                        >
                          <td>
                            <span className={`al-sev-pill ${badgeClass}`}>
                              <span className="al-dot" aria-hidden="true" />
                              {severityLabel(item.severity, item.status)}
                            </span>
                          </td>
                          <td>
                            <div className="al-alert-title">{item.title}</div>
                            <div className="al-alert-sub">{item.subtitle}</div>
                          </td>
                          <td className="al-since">{formatSince(item.sinceIso, now)}</td>
                          <td className="al-owner">
                            {isAcked ? 'Acknowledged' : item.owner}
                          </td>
                          <td className="al-action-cell">
                            {item.status === 'open' && !isAcked ? (
                              <button
                                type="button"
                                className="al-teal-action"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleAcknowledge(item.id);
                                }}
                              >
                                Acknowledge
                              </button>
                            ) : item.placeId ? (
                              <button
                                type="button"
                                className="al-teal-action"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (item.placeId) onFocusLocation(item.placeId);
                                }}
                              >
                                Focus map
                              </button>
                            ) : (
                              <span className="al-muted-dash">—</span>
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

          {/* Row 2: Alert rules */}
          <section className="ed-card al-rules-card" aria-label="Alert rules">
            <div className="al-rules-head">
              <h2 className="ed-card-title">Alert rules</h2>
              <p className="ed-card-sub">
                What raises an alert · see{' '}
                <button
                  type="button"
                  className="al-inline-link"
                  onClick={() => onOpenView('settings')}
                >
                  Thresholds &amp; settings
                </button>
              </p>
            </div>

            <ul className="al-rules-list">
              {ALERT_RULES.map((rule) => (
                <li key={rule.id} className="al-rule-row">
                  <div>
                    <div className="al-rule-name">{rule.name}</div>
                    <div className="al-rule-desc">{rule.description}</div>
                  </div>
                  <span className="al-on-pill">
                    <span className="al-dot" aria-hidden="true" />
                    On
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Row 1 Right: Selected Alert Inspector */}
        <aside className="ed-card al-inspector" aria-label="Selected alert inspector">
          {selectedItem ? (
            <>
              <div className="al-insp-top">
                <span
                  className={`al-insp-kicker ${
                    selectedItem.status === 'closed' ? 'resolved' : selectedItem.severity
                  }`}
                >
                  {inspectorKicker(selectedItem, now)}
                </span>
                <span
                  className={`al-status-pill${ackedIds.has(selectedItem.id) ? ' acked' : ''}`}
                >
                  {selectedItem.status === 'closed'
                    ? 'Closed'
                    : ackedIds.has(selectedItem.id)
                      ? 'Acknowledged'
                      : selectedItem.owner}
                </span>
              </div>

              <h2 className="al-insp-title">{selectedItem.inspectorTitle}</h2>
              <p className="al-insp-body">{selectedItem.summaryText}</p>

              <ul className="al-timeline" aria-label="Alert timeline">
                {selectedItem.timeline.map((step, idx) => (
                  <li key={`${selectedItem.id}-step-${idx}`} className="al-timeline-row">
                    <span className="al-timeline-time">{step.time}</span>
                    <span className="al-timeline-text">{step.text}</span>
                  </li>
                ))}
              </ul>

              <div className="al-insp-actions">
                {selectedItem.status === 'open' && (
                  <button
                    type="button"
                    className="ed-btn-dark"
                    onClick={() => toggleAcknowledge(selectedItem.id)}
                  >
                    {ackedIds.has(selectedItem.id) ? 'Acknowledged ✓' : 'Acknowledge'}
                  </button>
                )}
                {selectedItem.placeId && (
                  <button
                    type="button"
                    className="ed-btn-outline"
                    onClick={() => {
                      if (selectedItem.placeId) onFocusLocation(selectedItem.placeId);
                    }}
                  >
                    Focus on 3D map
                  </button>
                )}
                <button
                  type="button"
                  className="ed-btn-outline"
                  onClick={() => onOpenView(selectedItem.domain)}
                >
                  View {domainNavLabel(selectedItem.domain)}
                </button>
              </div>
            </>
          ) : (
            <div className="al-insp-empty">
              <span className="al-on-pill">
                <span className="al-dot" aria-hidden="true" />
                All clear
              </span>
              <h2 className="al-insp-title">No alert selected</h2>
              <p className="al-insp-body">
                {live.allLatest.length} live sensors are currently monitored across Accra. Select
                any alert from the queue to inspect its live readings, source, and timeline.
              </p>
              <div className="al-insp-actions">
                <button
                  type="button"
                  className="ed-btn-outline"
                  onClick={() => onOpenView('map')}
                >
                  Open live 3D map
                </button>
                <button
                  type="button"
                  className="ed-btn-outline"
                  onClick={() => onOpenView('sensors')}
                >
                  Inspect sensors
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

const ALERTS_SCOPED_CSS = `
:where(.ed-page) {
  display: grid;
  gap: 18px;
  max-width: 1200px;
  margin: 0 auto;
  color: var(--ink);
}
:where(.ed-page-head) {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
:where(.ed-crumb) {
  margin: 0 0 2px;
  font-size: 0.76rem;
  font-weight: 500;
  color: var(--ink-muted);
}
:where(.ed-title) {
  margin: 0;
  font-size: 1.7rem;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.15;
  color: var(--ink);
}
:where(.ed-sub) {
  margin: 4px 0 0;
  font-size: 0.84rem;
  color: var(--ink-muted);
}
:where(.ed-head-controls) {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
:where(.ed-seg) {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 11px;
  background: color-mix(in srgb, var(--ink) 6%, transparent);
}
:where(.ed-seg-btn) {
  border: 0;
  background: transparent;
  color: var(--ink-muted);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 500;
  padding: 6px 11px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}
:where(.ed-seg-btn.active) {
  background: #ffffff;
  color: #18181b;
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
}
[data-theme="dark"] :where(.ed-seg-btn.active) {
  background: var(--surface-2);
  color: var(--ink);
}
:where(.ed-select-wrap) {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 0 11px;
  height: 36px;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid color-mix(in srgb, var(--border) 32%, transparent);
  color: var(--ink);
  font-size: 0.8rem;
  font-weight: 500;
}
[data-theme="dark"] :where(.ed-select-wrap) {
  background: var(--surface);
}
:where(.ed-select) {
  appearance: none;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  padding-right: 16px;
  cursor: pointer;
  outline: none;
}
:where(.ed-select-caret) {
  position: absolute;
  right: 10px;
  pointer-events: none;
  color: var(--ink-muted);
}
:where(.ed-btn-dark) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 36px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid #18181b;
  background: #18181b;
  color: #ffffff;
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 140ms ease, transform 120ms ease;
}
:where(.ed-btn-dark:hover:not(:disabled)) {
  opacity: 0.9;
}
:where(.ed-btn-dark:disabled) {
  opacity: 0.45;
  cursor: not-allowed;
}
[data-theme="dark"] :where(.ed-btn-dark) {
  background: var(--primary);
  border-color: var(--primary);
  color: var(--on-primary);
}
:where(.ed-btn-outline) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  padding: 0 13px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--border) 36%, transparent);
  background: #ffffff;
  color: var(--ink);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease;
}
:where(.ed-btn-outline:hover:not(:disabled)) {
  background: color-mix(in srgb, var(--ink) 4%, #ffffff);
}
[data-theme="dark"] :where(.ed-btn-outline) {
  background: transparent;
  border-color: color-mix(in srgb, var(--border) 50%, transparent);
}
:where(.ed-split-64) {
  display: grid;
  grid-template-columns: minmax(0, 1.78fr) minmax(300px, 1fr);
  gap: 16px;
  align-items: start;
}
@media (max-width: 960px) {
  :where(.ed-split-64) {
    grid-template-columns: 1fr;
  }
}
:where(.al-left-stack) {
  display: grid;
  gap: 16px;
  min-width: 0;
}
:where(.ed-card) {
  background: #ffffff;
  border: 1px solid color-mix(in srgb, var(--border) 22%, transparent);
  border-radius: 16px;
  padding: 18px 20px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
}
[data-theme="dark"] :where(.ed-card) {
  background: var(--surface);
  border-color: color-mix(in srgb, var(--border) 35%, transparent);
}
:where(.ed-card-title) {
  margin: 0;
  font-size: 0.98rem;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--ink);
}
:where(.ed-card-sub) {
  margin: 2px 0 0;
  font-size: 0.78rem;
  color: var(--ink-muted);
}
:where(.al-card-head) {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
:where(.al-filter-pills) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
:where(.al-pill) {
  border: 0;
  background: color-mix(in srgb, var(--ink) 6%, transparent);
  color: var(--ink-muted);
  font: inherit;
  font-size: 0.75rem;
  font-weight: 600;
  padding: 5px 11px;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}
:where(.al-pill:hover:not(.active):not(:disabled)) {
  background: color-mix(in srgb, var(--ink) 10%, transparent);
  color: var(--ink);
}
:where(.al-pill.active) {
  background: #18181b;
  color: #ffffff;
}
[data-theme="dark"] :where(.al-pill.active) {
  background: var(--primary);
  color: var(--on-primary);
}
:where(.al-pill-ghost) {
  background: transparent;
  border: 1px solid color-mix(in srgb, var(--border) 32%, transparent);
}
:where(.al-table-wrap) {
  overflow-x: auto;
}
:where(.al-table) {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.83rem;
}
:where(.al-table th) {
  text-align: left;
  padding: 8px 10px 10px;
  font-size: 0.73rem;
  font-weight: 600;
  color: var(--ink-muted);
  border-bottom: 1px solid color-mix(in srgb, var(--border) 22%, transparent);
  white-space: nowrap;
}
:where(.al-table td) {
  padding: 13px 10px;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 16%, transparent);
  vertical-align: middle;
}
:where(.al-table tbody tr) {
  cursor: pointer;
  transition: background-color 120ms ease;
}
:where(.al-table tbody tr:hover) {
  background: color-mix(in srgb, var(--ink) 3%, transparent);
}
:where(.al-table tbody tr.selected) {
  background: color-mix(in srgb, var(--ink) 5%, transparent);
}
:where(.al-table tbody tr:last-child td) {
  border-bottom: 0;
}
:where(.al-sev-pill) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 600;
  white-space: nowrap;
}
:where(.al-dot) {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
}
:where(.al-sev-pill.critical) {
  background: #fdecec;
  color: #c8372d;
}
:where(.al-sev-pill.warning) {
  background: #fef2e4;
  color: #c46d15;
}
:where(.al-sev-pill.watch) {
  background: #fef9e2;
  color: #9a7310;
}
:where(.al-sev-pill.resolved) {
  background: color-mix(in srgb, var(--ink) 7%, transparent);
  color: var(--ink-muted);
}
[data-theme="dark"] :where(.al-sev-pill.critical) {
  background: var(--danger-bg);
  color: var(--danger);
}
[data-theme="dark"] :where(.al-sev-pill.warning),
[data-theme="dark"] :where(.al-sev-pill.watch) {
  background: var(--warn-bg);
  color: var(--warn);
}
:where(.al-alert-title) {
  font-weight: 600;
  color: var(--ink);
  line-height: 1.35;
}
:where(.al-alert-sub) {
  margin-top: 2px;
  font-size: 0.75rem;
  color: var(--ink-muted);
}
:where(.al-since) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.78rem;
  color: var(--ink-muted);
  white-space: nowrap;
}
:where(.al-owner) {
  font-size: 0.8rem;
  color: var(--ink);
  white-space: nowrap;
}
:where(.al-action-cell) {
  text-align: right;
  white-space: nowrap;
}
:where(.al-teal-action) {
  border: 0;
  background: transparent;
  padding: 4px 6px;
  border-radius: 6px;
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  color: #0f766e;
  cursor: pointer;
}
:where(.al-teal-action:hover) {
  background: rgba(15, 118, 110, 0.08);
}
[data-theme="dark"] :where(.al-teal-action) {
  color: #5eead4;
}
:where(.al-muted-dash) {
  color: var(--ink-muted);
}
:where(.al-empty) {
  padding: 28px 12px;
  text-align: center;
  display: grid;
  justify-items: center;
  gap: 6px;
}
:where(.al-empty p) {
  margin: 0;
  max-width: 420px;
  font-size: 0.82rem;
  color: var(--ink-muted);
}

/* Inspector */
:where(.al-inspector) {
  position: sticky;
  top: 0;
  display: grid;
  gap: 12px;
}
:where(.al-insp-top) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
:where(.al-insp-kicker) {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
:where(.al-insp-kicker.critical) { color: #c8372d; }
:where(.al-insp-kicker.warning) { color: #c46d15; }
:where(.al-insp-kicker.watch) { color: #9a7310; }
:where(.al-insp-kicker.resolved) { color: var(--ink-muted); }
[data-theme="dark"] :where(.al-insp-kicker.critical) { color: var(--danger); }
[data-theme="dark"] :where(.al-insp-kicker.warning),
[data-theme="dark"] :where(.al-insp-kicker.watch) { color: var(--warn); }
:where(.al-status-pill) {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 0.73rem;
  font-weight: 600;
  background: color-mix(in srgb, var(--ink) 6%, transparent);
  color: var(--ink-muted);
}
:where(.al-status-pill.acked) {
  background: #e8f6ec;
  color: #1c7c43;
}
[data-theme="dark"] :where(.al-status-pill.acked) {
  background: var(--ok-bg);
  color: var(--ok);
}
:where(.al-insp-title) {
  margin: 0;
  font-size: 1.2rem;
  font-weight: 700;
  letter-spacing: -0.015em;
  line-height: 1.25;
  color: var(--ink);
}
:where(.al-insp-body) {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.55;
  color: var(--ink-muted);
}
:where(.al-timeline) {
  list-style: none;
  margin: 4px 0 0;
  padding: 12px 0 4px;
  border-top: 1px solid color-mix(in srgb, var(--border) 18%, transparent);
  display: grid;
  gap: 8px;
}
:where(.al-timeline-row) {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 12px;
  align-items: baseline;
  font-size: 0.8rem;
}
:where(.al-timeline-time) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.74rem;
  color: var(--ink-muted);
  white-space: nowrap;
}
:where(.al-timeline-text) {
  color: var(--ink);
  line-height: 1.4;
}
:where(.al-insp-actions) {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 6px;
}
:where(.al-insp-empty) {
  display: grid;
  justify-items: start;
  gap: 10px;
}

/* Alert rules card */
:where(.al-rules-head) {
  margin-bottom: 10px;
}
:where(.al-inline-link) {
  border: 0;
  background: transparent;
  padding: 0;
  font: inherit;
  font-weight: 600;
  color: #0f766e;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
}
[data-theme="dark"] :where(.al-inline-link) {
  color: #5eead4;
}
:where(.al-rules-list) {
  list-style: none;
  margin: 0;
  padding: 0;
}
:where(.al-rule-row) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 14px 0;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 18%, transparent);
}
:where(.al-rule-row:last-child) {
  border-bottom: 0;
  padding-bottom: 2px;
}
:where(.al-rule-name) {
  font-size: 0.86rem;
  font-weight: 600;
  color: var(--ink);
}
:where(.al-rule-desc) {
  margin-top: 2px;
  font-size: 0.78rem;
  color: var(--ink-muted);
}
:where(.al-on-pill) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  background: #e8f6ec;
  color: #1c7c43;
  font-size: 0.74rem;
  font-weight: 600;
  white-space: nowrap;
}
[data-theme="dark"] :where(.al-on-pill) {
  background: var(--ok-bg);
  color: var(--ok);
}
`;
