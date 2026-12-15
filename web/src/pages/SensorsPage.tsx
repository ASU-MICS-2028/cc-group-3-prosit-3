// Every device in the fleet: is it reporting, its battery, where its data comes from, and when we last heard from it.
import type { Domain } from '../api';
import { placeOfDevice, type SelectedLocation } from '../cards/places';
import { DOMAINS } from '../domains';
import { ago } from '../readings';
import type { LiveReadings } from '../useLiveReadings';
import { useNow } from './DomainPanel';
import { FocusButton } from './TokenForm';
import { accraWhen, sensorRows } from './helpers';
import './pages.css';

export function SensorsPage({ live, onFocus }: { live: Record<Domain, LiveReadings>; onFocus: (place: SelectedLocation) => void }) {
  const now = useNow();
  const rows = sensorRows({ air_quality: live.air_quality.lastSeen, flood: live.flood.lastSeen, waste: live.waste.lastSeen }, now);
  const silent = rows.filter((r) => r.stale).length;

  return (
    <section className="glass page-card page" aria-label="Sensors and devices">
      <div className="card-head">
        <h2 className="card-title">Sensors and devices</h2>
        <span className={`badge ${silent ? 'warn' : 'live'}`}>{rows.length - silent} of {rows.length} reporting</span>
      </div>
      {rows.length === 0 ? <p className="season-hint">No device has reported yet.</p> : (
        <table className="page-table">
          <thead>
            <tr><th scope="col">Device</th><th scope="col">Type</th><th scope="col">Latest</th><th scope="col">Status</th><th scope="col">Battery</th><th scope="col">Source</th><th scope="col">Last seen (Accra)</th><th scope="col"><span className="sr-only">Map</span></th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row">{r.label}<span className="stale-note"> {r.id}</span></th>
                <td>{DOMAINS[r.domain].tab}</td>
                <td>{r.reading.value} {DOMAINS[r.domain].unit}</td>
                <td className={r.stale ? 'level-watch' : 'level-normal'}>{r.stale ? `Silent ${ago(r.reading.ts, now)}` : 'Online'}</td>
                <td>{r.reading.battery_pct === undefined ? 'n/a' : `${r.reading.battery_pct} %`}</td>
                <td>{r.reading.source === 'openaq' ? 'OpenAQ (real)' : r.reading.source ?? 'n/a'}</td>
                <td>{accraWhen(r.reading.ts)}</td>
                <td><FocusButton onClick={() => onFocus(placeOfDevice(r.id) as SelectedLocation)} label={r.label} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="season-hint">Silent means no reading for more than 3 minutes: the sensor or its connection may be down. Its last values stay on screen.</p>
    </section>
  );
}
