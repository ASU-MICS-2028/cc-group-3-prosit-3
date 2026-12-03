import type { ReactNode } from 'react';
import type { Reading, Snapshot } from '../api/types';
import { AlertCard } from '../components/AlertCard';
import type { FlagOutbox } from '../components/AlertWhy';
import { Dial } from '../components/Dial';
import { DrainGauge } from '../components/DrainGauge';
import { Freshness } from '../components/Freshness';
import { FLOOD_WARN_CM, PM25_SCALE_MAX, WHO_PM25_24H } from '../config';
import { neighbourhoodName } from '../lib/neighbourhood';
import { isStale, timeAgo } from '../lib/time';

interface HomeScreenProps {
  snapshot: Snapshot;
  now: Date;
  flags: FlagOutbox;
}

export function HomeScreen({ snapshot, now, flags }: HomeScreenProps) {
  if (snapshot.source === 'none') return null; // StatusBar already explains why

  const place = neighbourhoodName(snapshot.neighbourhood);
  const alertsHere = snapshot.alerts.filter((a) => a.neighbourhood === snapshot.neighbourhood);
  const air = highest(snapshot.readings, 'air_quality');
  const drain = highest(snapshot.readings, 'flood');
  const bins = byValue(snapshot.readings, 'waste');

  return (
    <>
      {alertsHere.map((alert) => (
        <AlertCard key={alert.id} alert={alert} now={now} flags={flags} />
      ))}
      <AirCard reading={air} place={place} now={now} />
      <DrainCard reading={drain} place={place} now={now} />
      <BinsCard readings={bins} place={place} now={now} />
    </>
  );
}

interface CardProps {
  reading: Reading | undefined;
  place: string;
  now: Date;
}

function AirCard({ reading, place, now }: CardProps) {
  return (
    <Card id="air" title="Air" icon="i-wind">
      {reading ? (
        <>
          <Dial value={reading.value} max={PM25_SCALE_MAX} unit="PM2.5 µg/m³" label="Fine dust (PM2.5)" />
          <p className="muted center">
            {reading.value > WHO_PM25_24H ? 'Above' : 'Within'} the WHO daily guideline of {WHO_PM25_24H}
            &nbsp;µg/m³.
          </p>
          <Freshness ts={reading.ts} now={now} />
        </>
      ) : (
        <NoSensor kind="air" place={place} />
      )}
    </Card>
  );
}

function DrainCard({ reading, place, now }: CardProps) {
  return (
    <Card id="drain" title="Drain" icon="i-drop">
      {reading ? (
        <>
          <DrainGauge cm={reading.value} />
          <p className="muted">
            {reading.value >= FLOOD_WARN_CM ? 'At or above' : 'Below'} the {FLOOD_WARN_CM} cm warning line.
          </p>
          <Freshness ts={reading.ts} now={now} />
        </>
      ) : (
        <NoSensor kind="drain" place={place} />
      )}
    </Card>
  );
}

function BinsCard({ readings, place, now }: { readings: Reading[]; place: string; now: Date }) {
  return (
    <Card id="bins" title="Bins" icon="i-trash">
      {readings.length > 0 ? (
        <ul className="bins">
          {readings.map((bin, i) => (
            <li key={bin.device_id}>
              <span>Bin {i + 1}</span>
              <span className="bar" aria-hidden="true">
                <span style={{ width: `${Math.min(100, bin.value)}%` }} />
              </span>
              <strong>{Math.round(bin.value)}% full</strong>
              {isStale(bin.ts, now) && (
                <span className="badge stale">No reading for {timeAgo(bin.ts, now)}</span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <NoSensor kind="bin" place={place} />
      )}
    </Card>
  );
}

function Card({
  id,
  title,
  icon,
  children,
}: {
  id: string;
  title: string;
  icon: string;
  children: ReactNode;
}) {
  const headingId = `h-${id}`;
  return (
    <section className="glass card" aria-labelledby={headingId}>
      <h2 id={headingId}>
        <i className={`ico ${icon}`} aria-hidden="true" /> {title}
      </h2>
      {children}
    </section>
  );
}

function NoSensor({ kind, place }: { kind: string; place: string }) {
  return (
    <p className="muted">
      No {kind} sensor in {place} yet.
    </p>
  );
}

function byValue(readings: Reading[], domain: Reading['domain']): Reading[] {
  return readings.filter((r) => r.domain === domain).sort((a, b) => b.value - a.value);
}

/** Where a neighbourhood has several sensors of a kind, show the worst one. */
function highest(readings: Reading[], domain: Reading['domain']): Reading | undefined {
  return byValue(readings, domain)[0];
}
