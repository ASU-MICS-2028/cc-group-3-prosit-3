// Waste bins: the live panel, plus when each bin will be full and the collection route (ml/waste.py's rules).
import type { BinPlanState } from '../cards/useBinPlan';
import type { SelectedLocation } from '../cards/places';
import { DOMAINS, sensorLabels } from '../domains';
import type { LiveReadings } from '../useLiveReadings';
import { DEPOT, FULL, SHIFT_H } from '../wasteRoute';
import { DomainView } from './DomainPanel';
import { FocusButton } from './TokenForm';
import { etaWords } from '../cards/cardData';
import { accraWhen, placeName } from './helpers';
import './pages.css';

export function WastePage({ live, plan, onFocus }: { live: LiveReadings; plan: BinPlanState; onFocus: (place: SelectedLocation) => void }) {
  return (
    <div className="page">
      <DomainView domain="waste" why="" live={live} />
      <RoutePanel state={plan} onFocus={onFocus} />
    </div>
  );
}

function RoutePanel({ state, onFocus }: { state: BinPlanState; onFocus: (place: SelectedLocation) => void }) {
  const { plan, error, at } = state;
  const ids = plan ? Object.keys(plan.bins).sort() : [];
  const labels = sensorLabels(DOMAINS.waste, ids);
  const stops = plan ? [DEPOT, ...plan.route, DEPOT].map(placeName).join(' → ') : '';

  return (
    <section className="glass page-card" aria-label="Bin fill and collection route">
      <h2 className="card-title">When bins will be full, and the route</h2>
      {error && <p className="season-error" role="alert">Couldn't update the plan: {error}{plan ? '. Showing the last one.' : ''}</p>}
      {!plan ? (!error && <p className="muted">Loading the last 24 h of bin readings…</p>) : (
        <>
          {ids.length === 0 ? <p className="season-hint">No bin has reported in the last 24 h.</p> : (
            <table className="page-table">
              <thead><tr><th scope="col">Bin</th><th scope="col">Fill</th><th scope="col">Rate</th><th scope="col">Time to {FULL} %</th><th scope="col">Due</th><th scope="col"><span className="sr-only">Map</span></th></tr></thead>
              <tbody>
                {ids.map((id) => {
                  const b = plan.bins[id];
                  return (
                    <tr key={id}>
                      <th scope="row">{labels[id]}{b.silentH > 0.5 && <span className="stale-note"> silent {b.silentH.toFixed(1)} h, counted as still filling</span>}</th>
                      <td>{Math.round(b.fill)} %</td>
                      <td>{b.rate === null ? 'n/a' : `${b.rate.toFixed(1)} %/h`}{b.rateFrom === 'previous fill' && <span className="stale-note"> from the previous fill</span>}</td>
                      <td>{capitalise(etaWords(b))}</td>
                      <td className={b.due ? 'level-danger' : ''}>{b.due ? 'Yes' : 'No'}</td>
                      <td><FocusButton onClick={() => onFocus(b.place as SelectedLocation)} label={labels[id]} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p className="page-route">
            {plan.route.length > 0
              ? <><strong>Route ({plan.route.length} {plan.route.length === 1 ? 'stop' : 'stops'}):</strong> {stops}, {plan.totalKm.toFixed(1)} km round trip.</>
              : plan.depotDue ? `No trip needed: the only due bins are at the depot (${placeName(DEPOT)}).`
              : `No bins due in the next ${SHIFT_H} h.`}
            {plan.route.length > 0 && plan.depotDue && ` The depot (${placeName(DEPOT)}) has due bins too: collected at the start.`}
          </p>
          <p className="season-hint">
            Due means at {FULL} % now, or reaching it within {SHIFT_H} h. Distances are straight lines between neighbourhood centres: real roads are longer.
            {at && ` Worked out at ${accraWhen(at)} (Accra), every 5 minutes.`}
          </p>
        </>
      )}
    </section>
  );
}

function capitalise(words: string): string {
  return words.charAt(0).toUpperCase() + words.slice(1);
}
