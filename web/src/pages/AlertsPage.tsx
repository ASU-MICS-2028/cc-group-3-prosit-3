// Alerts operations page: tabbed Open vs History alerts table with severity chip, domain, Accra time, and map focus.
import { useState } from 'react';
import { ACCRA_PLACES, placeIdOf, type AccraPlaceId } from '../accraPlaces';
import type { Alert } from '../api';
import { DOMAINS } from '../domains';
import type { AlertBuckets } from '../shell/nav';

export interface AlertsPageProps {
  alerts: AlertBuckets;
  loading: boolean;
  onRefresh: () => void;
  onFocusLocation: (loc: AccraPlaceId) => void;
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
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function severityBadge(alert: Alert): { label: string; tone: 'danger' | 'warn' | 'stale' } {
  if (alert.status === 'closed') {
    const word =
      alert.kind === 'flood_warning'
        ? 'Flood warning'
        : alert.kind === 'anomaly'
          ? 'Anomaly'
          : 'Bin due';
    return { label: `${word} (closed)`, tone: 'stale' };
  }
  if (alert.kind === 'flood_warning') return { label: 'Critical · Flood', tone: 'danger' };
  if (alert.kind === 'anomaly') return { label: 'Watch · Anomaly', tone: 'warn' };
  return { label: 'Due · Bin full', tone: 'warn' };
}

export function AlertsPage({ alerts, loading, onRefresh, onFocusLocation }: AlertsPageProps) {
  const [tab, setTab] = useState<'open' | 'closed'>('open');
  const rows = tab === 'open' ? alerts.open : alerts.closed;

  return (
    <div className="page-shell" aria-label="Alerts management">
      <header className="page-head">
        <div>
          <h1 className="page-title">Alerts</h1>
          <p className="page-sub">
            Automated flood warnings, rapid-rise anomalies, and bin-due alerts from the AMA rule engine
          </p>
        </div>
        <div className="row">
          <button
            type="button"
            className="btn ghost small"
            onClick={onRefresh}
            disabled={loading}
          >
            {loading ? 'Refreshing…' : 'Refresh alerts'}
          </button>
        </div>
      </header>

      <section className="page-card glass">
        <div className="card-head">
          <div className="pill-tabs" role="tablist" aria-label="Alert status">
            <button
              type="button"
              role="tab"
              className={`chip${tab === 'open' ? ' active' : ''}`}
              aria-selected={tab === 'open'}
              onClick={() => setTab('open')}
            >
              Open ({alerts.open.length})
            </button>
            <button
              type="button"
              role="tab"
              className={`chip${tab === 'closed' ? ' active' : ''}`}
              aria-selected={tab === 'closed'}
              onClick={() => setTab('closed')}
            >
              History ({alerts.closed.length})
            </button>
          </div>
          <span className="muted" style={{ fontSize: '0.8125rem' }}>
            All timestamps in Accra time (GMT)
          </span>
        </div>

        {loading && rows.length === 0 ? (
          <p className="muted">Loading alerts…</p>
        ) : rows.length === 0 ? (
          <p className="muted">
            {tab === 'open'
              ? 'No open alerts right now. All monitored drains and bins are within normal thresholds.'
              : 'No closed alerts in history yet.'}
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Domain</th>
                  <th>Neighbourhood</th>
                  <th>Opened (Accra GMT)</th>
                  <th>Rule reason</th>
                  <th aria-label="Map action" />
                </tr>
              </thead>
              <tbody>
                {rows.map((alert) => {
                  const sev = severityBadge(alert);
                  const place = toPlaceId(alert.neighbourhood, alert.device_id);
                  const domainInfo = DOMAINS[alert.domain];
                  return (
                    <tr key={alert.id}>
                      <td>
                        <span className={`badge ${sev.tone}`}>{sev.label}</span>
                      </td>
                      <td>
                        <span className="chip">{domainInfo ? domainInfo.tab : alert.domain}</span>
                      </td>
                      <td>
                        <strong>{alert.neighbourhood}</strong>
                        {alert.device_id && (
                          <div className="muted" style={{ fontSize: '0.75rem' }}>
                            <code>{alert.device_id}</code>
                          </div>
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatAccraDateTime(alert.opened_at)}</td>
                      <td>{alert.reason}</td>
                      <td>
                        {place ? (
                          <button
                            type="button"
                            className="btn ghost small"
                            onClick={() => onFocusLocation(place)}
                          >
                            Focus on map
                          </button>
                        ) : (
                          <span className="muted" style={{ fontSize: '0.75rem' }}>—</span>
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
  );
}
