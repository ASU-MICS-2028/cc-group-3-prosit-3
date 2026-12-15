// Card 2, flood and drains (cm): the picked place's drain gauges against the 50 cm watch and 60 cm warning
// lines, the 15-minute trend, open flood alerts, and Open-Meteo's rain for the next 24 h. Rain shows even where
// there is no gauge, because it is forecast for the whole pilot area, not measured at one drain.
import type { Alert } from '../api';
import { DOMAINS, TREND_TONE, type Trend } from '../domains';
import { useNow } from '../pages/DomainPanel';
import type { Weather } from '../weather';
import { floodAlertsAt, sensorsAt, type AllLive } from './cardData';
import { Bar, NoSensor, OverviewCard, Waiting, type CardProps } from './OverviewCard';
import { PLACE_NAMES, type SelectedLocation } from './places';

const INFO = DOMAINS.flood;
const ARROW: Record<Trend, string> = { rising: '↑', steady: '→', falling: '↓' };

export function FloodOverviewCard({ selectedLocation, liveData, openAlerts, weather, onOpenDomain, onSelectLocation }: CardProps & {
  liveData: AllLive; openAlerts: Alert[]; weather: Weather | null;
}) {
  const now = useNow();
  const state = sensorsAt('flood', selectedLocation, liveData.flood, now);
  const alerts = floodAlertsAt(selectedLocation, openAlerts);
  const rain = <RainLine weather={weather} />;

  return (
    <OverviewCard domain="flood" title="Flood and drains" location={selectedLocation} onOpenDomain={onOpenDomain}
      foot={alerts.length > 0 ? <strong className="ov-value level-danger">{alerts.length} open flood alert{alerts.length > 1 ? 's' : ''}</strong> : 'No open flood alerts here'}>
      {state.kind === 'empty' && <NoSensor domain="flood" location={selectedLocation} nearest={state.nearest} onSelectLocation={onSelectLocation} extra={rain} />}
      {state.kind === 'waiting' && <Waiting />}
      {state.kind === 'sensors' && (
        <>
          <ul className="ov-rows" aria-label={`Drain levels in ${INFO.unit}, highest first`}>
            {state.sensors.map((s) => (
              <li key={s.id} className="ov-row">
                <span>{PLACE_NAMES[s.place as SelectedLocation] ?? s.place}</span>
                <span className={`ov-value level-${s.stale ? 'stale' : s.level}`}>
                  {s.reading.value} {INFO.unit}{' '}
                  {s.stale ? '(no new reading)' : s.trend && <span className={`trend tone-${TREND_TONE[s.trend]}`} title={INFO.trendWords[s.trend]}>{ARROW[s.trend]}</span>}
                </span>
                <Bar value={s.reading.value} max={INFO.axisMax} level={s.stale ? 'normal' : s.level} marks={[INFO.watchFrom, INFO.dangerFrom]} />
              </li>
            ))}
          </ul>
          <p className="ov-note">Lines at {INFO.watchFrom} cm (watch) and {INFO.dangerFrom} cm (warning). Arrow: last 15 minutes.</p>
          {rain}
        </>
      )}
    </OverviewCard>
  );
}

function RainLine({ weather }: { weather: Weather | null }) {
  if (!weather) return <p className="ov-note">Rain forecast not loaded.</p>;
  return (
    <p className="ov-note">
      Next 24 h: up to {weather.rainChance} % chance of rain, {weather.rainMm.toFixed(1)} mm expected (Open-Meteo, Makola).
    </p>
  );
}
