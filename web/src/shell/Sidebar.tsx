// Dual-mode floating sidebar (60px compact icon rail with tooltips <-> 244px expanded panel).
// Includes live Network health widget (from live MQTT/API fleet state) and AMA Officer footer.
import { useMemo, useState } from 'react';
import { placeOf } from '../domains';
import { ago, isStale } from '../readings';
import { NAV_ITEMS, type AllDomainsLive, type NavView } from './nav';

export interface SidebarProps {
  active: NavView;
  expanded: boolean;
  onToggleExpand: () => void;
  onSelect: (view: NavView) => void;
  badges: Partial<Record<NavView, number>>;
  live: AllDomainsLive;
  now: number;
}

function NavIcon({ id }: { id: NavView }) {
  const common = {
    width: 17,
    height: 17,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.85,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  switch (id) {
    case 'overview':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" />
          <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
          <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
          <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
        </svg>
      );
    case 'map':
      return (
        <svg {...common}>
          <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6" />
          <line x1="9" y1="3" x2="9" y2="18" />
          <line x1="15" y1="6" x2="15" y2="21" />
        </svg>
      );
    case 'air_quality':
      return (
        <svg {...common}>
          <path d="M9.59 4.59A2 2 0 1 1 11 8H2" />
          <path d="M12.59 19.41A2 2 0 1 0 14 16H2" />
          <path d="M17.73 7.73A2.5 2.5 0 1 1 19.5 12H2" />
        </svg>
      );
    case 'flood':
      return (
        <svg {...common}>
          <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
        </svg>
      );
    case 'waste':
      return (
        <svg {...common}>
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          <path d="M10 11v6" />
          <path d="M14 11v6" />
          <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
        </svg>
      );
    case 'alerts':
      return (
        <svg {...common}>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      );
    case 'sensors':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="2" />
          <path d="M16.24 7.76a6 6 0 0 1 0 8.49" />
          <path d="M7.76 16.24a6 6 0 0 1 0-8.49" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
          <path d="M4.93 19.07a10 10 0 0 1 0-14.14" />
        </svg>
      );
    case 'citizen_reports':
      return (
        <svg {...common}>
          <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      );
    case 'flags':
      return (
        <svg {...common}>
          <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
          <line x1="4" y1="22" x2="4" y2="15" />
        </svg>
      );
    case 'reports_sdg':
      return (
        <svg {...common}>
          <line x1="18" y1="20" x2="18" y2="10" />
          <line x1="12" y1="20" x2="12" y2="4" />
          <line x1="6" y1="20" x2="6" y2="14" />
          <line x1="3" y1="20" x2="21" y2="20" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...common}>
          <line x1="4" y1="21" x2="4" y2="14" />
          <line x1="4" y1="10" x2="4" y2="3" />
          <line x1="12" y1="21" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12" y2="3" />
          <line x1="20" y1="21" x2="20" y2="16" />
          <line x1="20" y1="12" x2="20" y2="3" />
          <line x1="1" y1="14" x2="7" y2="14" />
          <line x1="9" y1="8" x2="15" y2="8" />
          <line x1="17" y1="16" x2="23" y2="16" />
        </svg>
      );
  }
}

export function Sidebar({
  active,
  expanded,
  onToggleExpand,
  onSelect,
  badges,
  live,
  now,
}: SidebarProps) {
  const [tooltip, setTooltip] = useState<{ label: string; top: number } | null>(null);
  const monitor = NAV_ITEMS.filter((i) => i.section === 'monitor');
  const operations = NAV_ITEMS.filter((i) => i.section === 'operations');

  const health = useMemo(() => {
    const air = Object.values(live.lastSeenByDomain.air_quality);
    const flood = Object.values(live.lastSeenByDomain.flood);
    const waste = Object.values(live.lastSeenByDomain.waste);
    const all = [...air, ...flood, ...waste];
    const total = all.length;
    const stale = all.filter((r) => isStale(r, now));
    const liveCount = total - stale.length;
    const pct = total > 0 ? Math.round((liveCount / total) * 100) : 0;
    const drainsLive = flood.length > 0 && flood.every((r) => !isStale(r, now));
    const binsLive = waste.length > 0 && waste.every((r) => !isStale(r, now));

    let note = 'Connecting to live sensor fleet…';
    if (total > 0 && stale.length === 0) {
      note = 'All air, drain and bin sensors live.';
    } else if (stale.length === 1) {
      const s = stale[0];
      const place = placeOf(s.device_id);
      const kind =
        s.domain === 'air_quality'
          ? 'air station'
          : s.domain === 'flood'
            ? 'drain gauge'
            : 'bin sensor';
      const age = ago(s.ts, now);
      const tail =
        s.domain === 'air_quality' && drainsLive && binsLive
          ? 'Drains and bins live.'
          : 'Inspect in Sensors & devices.';
      note = `${place} ${kind} silent ${age}. ${tail}`;
    } else if (stale.length > 1) {
      note = `${stale.length} sensors silent. ${drainsLive && binsLive ? 'Drains and bins live.' : 'Open Sensors & devices.'}`;
    }

    const tone: 'ok' | 'warn' | 'danger' =
      total === 0 ? 'warn' : pct >= 80 ? 'ok' : pct >= 50 ? 'warn' : 'danger';

    return { total, liveCount, pct, note, tone };
  }, [live.lastSeenByDomain, now]);

  function showTip(e: React.MouseEvent<HTMLElement>, label: string) {
    if (expanded) return;
    const r = e.currentTarget.getBoundingClientRect();
    setTooltip({ label, top: r.top + r.height / 2 - 13 });
  }

  function renderItem(item: (typeof NAV_ITEMS)[number]) {
    const count = badges[item.id] ?? 0;
    const isActive = active === item.id;
    const tipText = count > 0 ? `${item.label} (${count})` : item.label;
    return (
      <button
        key={item.id}
        type="button"
        className={`nav-item${isActive ? ' active' : ''}`}
        aria-current={isActive ? 'page' : undefined}
        aria-label={tipText}
        onClick={() => onSelect(item.id)}
        onMouseEnter={(e) => showTip(e, tipText)}
        onMouseLeave={() => setTooltip(null)}
      >
        <NavIcon id={item.id} />
        <span className="nav-label">{item.label}</span>
        {count > 0 && (
          <>
            <span className="badge-compact" aria-hidden="true">{count}</span>
            <span className="badge-expanded" aria-hidden="true">{count}</span>
          </>
        )}
      </button>
    );
  }

  return (
    <>
      <aside className={`main-sidebar${expanded ? ' expanded' : ''}`} aria-label="Primary Navigation">
        <div className="sidebar-header">
          <button
            type="button"
            className="sidebar-brand"
            title={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
            onClick={onToggleExpand}
          >
            <span className="brand-mark" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <g transform="translate(12,12)" fill="#72b563">
                  {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                    <rect key={deg} x="-1.35" y="-9.5" width="2.7" height="6.6" rx="1.35" transform={`rotate(${deg})`} />
                  ))}
                </g>
              </svg>
            </span>
            <span className="brand-text">
              <strong>SmartCity Accra</strong>
            </span>
          </button>

          {expanded && (
            <button type="button" className="sidebar-collapse-btn" title="Collapse sidebar" aria-label="Collapse sidebar" onClick={onToggleExpand}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          )}
        </div>

        {!expanded && (
          <button type="button" className="sidebar-expand-btn" title="Expand sidebar" aria-label="Expand sidebar" onClick={onToggleExpand}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        )}

        <nav className="sidebar-nav">
          <div className="nav-section-label">Monitor</div>
          {monitor.map(renderItem)}
          <div className="nav-divider" aria-hidden="true" />
          <div className="nav-section-label">Operations</div>
          {operations.map(renderItem)}
        </nav>

        {/* Bottom Footer: Live Network Health + AMA Officer */}
        <div className="sidebar-footer">
          {expanded ? (
            <button
              type="button"
              className={`sb-health-card tone-${health.tone}`}
              onClick={() => onSelect('sensors')}
              aria-label={`Network health: ${health.liveCount} of ${health.total} sensors live. Open Sensors & devices.`}
            >
              <div className="sb-health-top">
                <span className="sb-health-label">Network health</span>
                <span className="sb-health-count">
                  {health.total > 0 ? `${health.liveCount} / ${health.total} live` : 'Connecting…'}
                </span>
              </div>
              <div className="sb-health-track" aria-hidden="true">
                <span className="sb-health-fill" style={{ width: `${health.pct}%` }} />
              </div>
              <p className="sb-health-note">{health.note}</p>
            </button>
          ) : (
            <button
              type="button"
              className={`sb-health-compact tone-${health.tone}`}
              aria-label={`Network health: ${health.liveCount} of ${health.total} live`}
              onClick={() => onSelect('sensors')}
              onMouseEnter={(e) =>
                showTip(
                  e,
                  health.total > 0
                    ? `Network health: ${health.liveCount}/${health.total} live · ${health.note}`
                    : 'Network health: Connecting…',
                )
              }
              onMouseLeave={() => setTooltip(null)}
            >
              <span className="sb-health-dot" aria-hidden="true" />
              <span className="sb-health-mini">
                {health.total > 0 ? `${health.liveCount}/${health.total}` : '…'}
              </span>
            </button>
          )}

          <button
            type="button"
            className="sb-user-row"
            onClick={() => onSelect('settings')}
            aria-label="AMA Officer · Environment desk"
            onMouseEnter={(e) => showTip(e, 'AMA Officer · Environment desk')}
            onMouseLeave={() => setTooltip(null)}
          >
            <span className="sb-avatar" aria-hidden="true">AO</span>
            <span className="sb-user-meta">
              <strong>AMA Officer</strong>
              <small>Environment desk</small>
            </span>
          </button>
        </div>
      </aside>

      {!expanded && tooltip && (
        <div className="nav-tooltip visible" style={{ top: tooltip.top }} role="tooltip">
          {tooltip.label}
        </div>
      )}
    </>
  );
}
