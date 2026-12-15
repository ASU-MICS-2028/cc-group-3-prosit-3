// Compact docked frosted KPI ribbon on Overview (scoped to selected Accra location).
// Sits neatly beneath the top bar so the 3D Accra skyline & georeferenced beacons stay unobstructed.
import type { NavView } from './nav';

export interface OverviewBubble {
  id: 'air' | 'flood' | 'waste' | 'weather';
  label: string;
  value: string;
  unit: string;
  tone: 'normal' | 'watch' | 'danger' | 'muted';
  targetView: NavView;
  hint: string;
}

function RibbonIcon({ id }: { id: OverviewBubble['id'] }) {
  const props = {
    width: 14,
    height: 14,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  if (id === 'air') {
    return (
      <svg {...props}>
        <path d="M9.59 4.59A2 2 0 1 1 11 8H2" />
        <path d="M12.59 19.41A2 2 0 1 0 14 16H2" />
        <path d="M17.73 7.73A2.5 2.5 0 1 1 19.5 12H2" />
      </svg>
    );
  }
  if (id === 'flood') {
    return (
      <svg {...props}>
        <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
      </svg>
    );
  }
  if (id === 'waste') {
    return (
      <svg {...props}>
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="M16 13v8" />
      <path d="M8 13v8" />
      <path d="M12 15v8" />
      <path d="M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25" />
    </svg>
  );
}

export function FloatingBubbles({
  bubbles,
  sidebarExpanded = false,
  onOpenView,
}: {
  bubbles: OverviewBubble[];
  sidebarExpanded?: boolean;
  onOpenView: (v: NavView) => void;
}) {
  return (
    <div
      className={`kpi-ribbon${sidebarExpanded ? ' shifted' : ''}`}
      aria-label="Live metrics at selected location"
    >
      {bubbles.map((b) => (
        <button
          key={b.id}
          type="button"
          className={`glass-pill kpi-ribbon-pill tone-${b.tone}`}
          title={b.hint}
          onClick={() => onOpenView(b.targetView)}
        >
          <span className="kpi-ribbon-ico">
            <RibbonIcon id={b.id} />
          </span>
          <span className="kpi-ribbon-lbl">{b.label}</span>
          <span className="kpi-ribbon-val">
            <strong>{b.value}</strong>
            {b.unit && <small>{b.unit}</small>}
          </span>
        </button>
      ))}
    </div>
  );
}
