/** Vertical drain gauge with the warning line (design/components.css `.vslider`). */
import { DRAIN_SCALE_CM, FLOOD_WARN_CM } from '../config';

interface DrainGaugeProps {
  cm: number;
}

export function DrainGauge({ cm }: DrainGaugeProps) {
  const level = toPercent(cm);
  const line = toPercent(FLOOD_WARN_CM);
  const overLine = cm >= FLOOD_WARN_CM;
  const shown = Math.round(cm);

  return (
    <div
      className="vslider"
      role="img"
      aria-label={`Drain water level ${shown} cm. Warning line ${FLOOD_WARN_CM} cm.`}
    >
      <div className="vtrack" aria-hidden="true">
        <div className={overLine ? 'vfill over' : 'vfill'} style={{ height: level }} />
        <div className="vline" style={{ bottom: line }}>
          <span>{FLOOD_WARN_CM} cm line</span>
        </div>
        <div className="vhandle" style={{ bottom: level }}>
          <i className="ico i-drop" />
        </div>
        <div className="vbubble" style={{ bottom: level }}>
          {shown}
          <br />
          cm
        </div>
      </div>
      <div className="vscale" aria-hidden="true">
        <span>{DRAIN_SCALE_CM}</span>
        <span>0</span>
      </div>
    </div>
  );
}

function toPercent(cm: number): string {
  const pct = Math.min(100, Math.max(0, (cm / DRAIN_SCALE_CM) * 100));
  return `${pct}%`;
}
