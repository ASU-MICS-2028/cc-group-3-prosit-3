// Card 3, waste bins (%): the picked place's bins against the 70 % and 90 % lines, when each will be full
// (wasteRoute.ts, the same rules as ml/waste.py), and today's collection route.
import { DOMAINS, sensorLabels } from '../domains';
import { useNow } from '../pages/DomainPanel';
import { DEPOT } from '../wasteRoute';
import { binsAt, etaWords, sensorsAt, type AllLive } from './cardData';
import { Bar, NoSensor, OverviewCard, Waiting, type CardProps } from './OverviewCard';
import { PLACE_NAMES, type SelectedLocation } from './places';
import type { BinPlanState } from './useBinPlan';

const INFO = DOMAINS.waste;

export function WasteOverviewCard({ selectedLocation, liveData, plan, onOpenDomain, onSelectLocation }: CardProps & {
  liveData: AllLive; plan: BinPlanState;
}) {
  const now = useNow();
  const state = sensorsAt('waste', selectedLocation, liveData.waste, now);
  const eta = Object.fromEntries(binsAt(selectedLocation, plan.plan).map((b) => [b.id, b]));
  const labels = state.kind === 'sensors' ? sensorLabels(INFO, state.sensors.map((s) => s.id)) : {};

  return (
    <OverviewCard domain="waste" title="Waste bins" location={selectedLocation} onOpenDomain={onOpenDomain} foot={<RouteLine plan={plan} />}>
      {state.kind === 'empty' && <NoSensor domain="waste" location={selectedLocation} nearest={state.nearest} onSelectLocation={onSelectLocation} />}
      {state.kind === 'waiting' && <Waiting />}
      {state.kind === 'sensors' && (
        <>
          <ul className="ov-rows" aria-label="Bin fill levels, fullest first">
            {state.sensors.map((s) => (
              <li key={s.id} className="ov-row">
                <span>{labels[s.id]}{eta[s.id] ? ` · ${etaWords(eta[s.id])}` : ''}</span>
                <span className={`ov-value level-${s.stale ? 'stale' : s.level}`}>
                  {s.reading.value} {INFO.unit}{s.stale ? ' (no new reading)' : ''}
                </span>
                <Bar value={s.reading.value} max={INFO.axisMax} level={s.stale ? 'normal' : s.level} marks={[INFO.watchFrom, INFO.dangerFrom]} />
              </li>
            ))}
          </ul>
          <p className="ov-note">Lines at {INFO.watchFrom} % (collect soon) and {INFO.dangerFrom} % (collect now). Time to full from the last 24 h.</p>
        </>
      )}
    </OverviewCard>
  );
}

function RouteLine({ plan }: { plan: BinPlanState }) {
  if (!plan.plan) return <>{plan.error ? `Route not available: ${plan.error}` : 'Working out the route…'}</>;
  const { route, totalKm, depotDue } = plan.plan;
  const name = (p: string) => PLACE_NAMES[p as SelectedLocation] ?? p;
  if (route.length === 0) return <>{depotDue ? `Only ${name(DEPOT)} bins are due: no trip needed` : 'No bins due in the next 12 h'}</>;
  return <>Route: {[DEPOT, ...route, DEPOT].map(name).join(' → ')}, {totalKm.toFixed(1)} km in straight lines</>;
}
