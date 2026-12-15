// Floating frosted metric bubbles over the 3D Accra map on Overview (location-reactive).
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

const POSITIONS: Record<OverviewBubble['id'], { left: string; top: string }> = {
  air: { left: '25%', top: '31%' },
  flood: { left: '48%', top: '26%' },
  waste: { left: '66%', top: '37%' },
  weather: { left: '36%', top: '49%' },
};

function BubbleIcon({ id }: { id: OverviewBubble['id'] }) {
  const props = { width: 19, height: 19, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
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
      <path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z" />
    </svg>
  );
}

export function FloatingBubbles({ bubbles, onOpenView }: { bubbles: OverviewBubble[]; onOpenView: (v: NavView) => void }) {
  return (
    <div className="bubbles-layer" aria-label="Live metrics at selected location">
      {bubbles.map((b) => (
        <button
          key={b.id}
          type="button"
          className={`metric-bubble tone-${b.tone}`}
          style={POSITIONS[b.id]}
          title={b.hint}
          onClick={() => onOpenView(b.targetView)}
        >
          <span className="bubble-ico"><BubbleIcon id={b.id} /></span>
          <span className="bubble-val">
            <strong>{b.value}</strong>
            {b.unit && <small>{b.unit}</small>}
          </span>
          <span className="bubble-lbl">{b.label}</span>
        </button>
      ))}
    </div>
  );
}
