// The frame every overview card shares, and the honest "no sensor here" state.
import type { ReactNode } from 'react';
import type { Domain } from '../api';
import { DOMAINS } from '../domains';
import { NO_SENSOR, PLACE_NAMES, type AccraPlaceId, type SelectedLocation } from './places';
import './cards.css';

export interface CardProps {
  selectedLocation: SelectedLocation;
  onOpenDomain: (domain: Domain) => void;
  onSelectLocation: (location: SelectedLocation) => void;
}

export function OverviewCard({ domain, title, location, onOpenDomain, children, foot }: {
  domain: Domain; title: string; location: SelectedLocation; onOpenDomain: (d: Domain) => void; children: ReactNode; foot?: ReactNode;
}) {
  return (
    <section className="glass ov-card" aria-label={`${title}, ${PLACE_NAMES[location]}`}>
      <div className="ov-head">
        <h2 className="ov-title">{title}</h2>
        <span className="ov-place">{PLACE_NAMES[location]}</span>
      </div>
      {children}
      <div className="ov-foot">
        <span>{foot}</span>
        <button type="button" className="ov-link" onClick={() => onOpenDomain(domain)}>Open {DOMAINS[domain].tab.toLowerCase()} page</button>
      </div>
    </section>
  );
}

// Said plainly instead of showing another place's number.
export function NoSensor({ domain, location, nearest, onSelectLocation, extra }: {
  domain: Domain; location: SelectedLocation; nearest: AccraPlaceId | null;
  onSelectLocation: (l: SelectedLocation) => void; extra?: ReactNode;
}) {
  return (
    <div className="ov-empty">
      <p>No {NO_SENSOR[domain]} in {PLACE_NAMES[location]}.</p>
      {nearest && (
        <button type="button" className="ov-link" onClick={() => onSelectLocation(nearest)}>
          Nearest: {PLACE_NAMES[nearest]}
        </button>
      )}
      {extra}
    </div>
  );
}

export function Waiting() {
  return <p className="ov-note">Waiting for the first readings…</p>;
}

// A thin fill bar with tick marks at the watch and danger lines.
export function Bar({ value, max, level, marks }: { value: number; max: number; level: string; marks: number[] }) {
  return (
    <span className={`ov-bar level-${level}`} aria-hidden="true">
      <span style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
      {marks.map((m) => <i key={m} style={{ left: `${(m / max) * 100}%` }} />)}
    </span>
  );
}
