// The SDG 11 view (#39): the indicators our data supports, the ones it can't, and today's air against the WHO guideline.
import { useEffect, useId, useRef, useState } from 'react';
import { fetchLatest } from './api';
import { SDG11, WHO_ANNUAL_PM25, airNow } from './sdg';

const SUPPORT_WORDS = { partly: 'Partly', no: 'Can’t measure' } as const;

export function SdgPanel() {
  const [open, setOpen] = useState(false);
  const [air, setAir] = useState<ReturnType<typeof airNow> | 'error' | undefined>(undefined);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    setAir(undefined);
    fetchLatest('air_quality').then((r) => setAir(airNow(r, Date.now())), () => setAir('error'));
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="season">
      <button ref={buttonRef} type="button" className="season-button" aria-expanded={open} aria-controls={panelId}
        onClick={() => (open ? close() : setOpen(true))}>
        <strong>SDG 11</strong>
      </button>

      {open && (
        <div id={panelId} className="season-panel glass sdg-panel" role="dialog" aria-label="SDG 11: what our data can and can't show">
          <p className="season-title">SDG 11: what our data can and can&rsquo;t show</p>
          <p className="season-hint">
            {air === undefined ? 'Loading today’s air…'
              : air === 'error' ? 'Couldn’t load today’s air.'
              : air === null ? 'No air monitor is reporting right now.'
              : `Air right now: ${air.mean} µg/m³ on average across ${air.monitors} monitors, against the WHO yearly guideline of ${WHO_ANNUAL_PM25}. A snapshot, not the yearly average.`}
          </p>
          <ul className="sdg-list">
            {SDG11.map((i) => (
              <li key={i.code}>
                <p><strong>{i.code}</strong> {i.name} · <span className={`sdg-${i.support}`}>{SUPPORT_WORDS[i.support]}</span></p>
                <p className="season-hint">{i.why}</p>
              </li>
            ))}
          </ul>
          <div className="season-actions">
            <button type="button" className="btn ghost small" onClick={close}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
