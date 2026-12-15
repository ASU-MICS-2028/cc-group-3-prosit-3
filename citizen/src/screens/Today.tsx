import type { Tab } from '../App';
import { FLOOD_WARN_CM } from '../config';
import type { AreaDetail } from '../data/types';
import { airBand, summariseForecast } from '../logic/air';
import { fillRatePerHour, fullBy } from '../logic/bins';
import { airStation } from '../logic/devices';
import type { AreaSummary } from '../logic/summary';
import { ago, clock, dayAndClock } from '../logic/time';
import { Bars } from '../ui/Bars';
import { Chip, Meter, SectionTitle, Todo } from '../ui/bits';
import { Icon } from '../ui/Icon';
import { Ring } from '../ui/Ring';
import type { ExploreTab } from './Explore';

export function TodayScreen({
  summary: s,
  detail,
  now,
  go,
}: {
  summary: AreaSummary;
  detail: AreaDetail | null;
  now: Date;
  go: (tab: Tab, explore?: ExploreTab) => void;
}) {
  const forecast = detail?.forecast?.station === airStation(s.area) ? detail.forecast : null;
  const upcoming =
    forecast?.points.filter((p) => Date.parse(p.ts) > now.getTime() - 3_600_000).slice(0, 12) ?? [];
  const fs = summariseForecast(forecast?.points ?? [], s.air?.reading.value);
  const fullest = s.bins[0];
  const fullestBy =
    fullest && detail
      ? fullBy(fullest.reading.value, fillRatePerHour(detail.history[fullest.reading.device_id] ?? []), now)
      : null;
  const weekTotal = s.week.flood_warning + s.week.anomaly + s.week.bin_due;

  return (
    <div className="stack">
      <section className={`hero tone-${s.headline.tone}`} aria-live="polite">
        <p className="hero-kicker">Right now in {s.name}</p>
        <h1 className="hero-title">{s.headline.title}</h1>
        <p className="hero-detail">{s.headline.detail}</p>
        {s.alerts.length + s.advisories.length > 0 && (
          <button type="button" className="hero-link" onClick={() => go('alerts')}>
            See {s.alerts.length + s.advisories.length} alert
            {s.alerts.length + s.advisories.length === 1 ? '' : 's'} and what to do{' '}
            <Icon name="chevron" size={18} />
          </button>
        )}
      </section>

      <section aria-labelledby="todo-h" className="card">
        <SectionTitle>
          <span id="todo-h">What you can do</span>
        </SectionTitle>
        <Todo items={s.todo} />
      </section>

      <section aria-label="Readings" className="tiles">
        <button type="button" className="tile tile-air" onClick={() => go('explore', 'air')}>
          <span className="tile-head">
            <Icon name="wind" size={18} /> Air
          </span>
          {s.air ? (
            <>
              <Ring
                value={s.air.reading.value}
                max={125}
                tone={s.air.band.tone}
                label={s.air.stale ? 'Not recent' : s.air.band.label}
                unit="PM2.5 µg/m³"
                size={124}
              />
              <span className="tile-foot">
                {s.air.stale ? `Last reading ${ago(s.air.reading.ts, now)}` : 'Tap for forecast'}
              </span>
            </>
          ) : (
            <span className="tile-none">No air sensor here</span>
          )}
        </button>

        <div className="tile-col">
          <button type="button" className="tile" onClick={() => go('explore', 'water')}>
            <span className="tile-head">
              <Icon name="drop" size={18} /> Drain
            </span>
            {s.drain ? (
              <>
                <span className="tile-value">
                  {Math.round(s.drain.reading.value)}
                  <small> cm</small>
                </span>
                <Meter
                  value={s.drain.reading.value}
                  max={100}
                  mark={FLOOD_WARN_CM}
                  tone={s.drain.state.tone}
                  label={`${Math.round(s.drain.reading.value)} cm, warning line at ${FLOOD_WARN_CM} cm`}
                />
                <Chip tone={s.drain.rising && s.drain.state.id === 'normal' ? 'poor' : s.drain.state.tone}>
                  {s.drain.rising && s.drain.state.id !== 'warning' ? 'Rising fast' : s.drain.state.label}
                </Chip>
              </>
            ) : (
              <span className="tile-none">No drain sensor here</span>
            )}
          </button>
          <button type="button" className="tile" onClick={() => go('explore', 'waste')}>
            <span className="tile-head">
              <Icon name="bin" size={18} /> Bins
            </span>
            {fullest ? (
              <>
                <span className="tile-value">
                  {Math.round(fullest.reading.value)}
                  <small>% full</small>
                </span>
                <Meter
                  value={fullest.reading.value}
                  max={100}
                  tone={fullest.state.tone}
                  label={`${fullest.name} is ${Math.round(fullest.reading.value)}% full`}
                />
                <span className="tile-foot">
                  {fullest.state.id === 'full'
                    ? `${fullest.name} is full`
                    : fullestBy
                      ? `Full by ${dayAndClock(fullestBy, now)}`
                      : fullest.name}
                </span>
              </>
            ) : (
              <span className="tile-none">No bin sensor here</span>
            )}
          </button>
        </div>
      </section>

      {upcoming.length > 0 && fs && (
        <section className="card" aria-labelledby="next-h">
          <SectionTitle
            action={
              <button type="button" className="link" onClick={() => go('explore', 'air')}>
                24 hours
              </button>
            }
          >
            <span id="next-h">Air in the next 12 hours</span>
          </SectionTitle>
          <Bars
            bars={upcoming.map((p) => ({ ts: p.ts, value: p.pm25, tone: airBand(p.pm25).tone }))}
            unit="µg/m³"
            max={80}
          />
          <p className="note">
            <Icon name="clock" size={16} /> Cleanest air: {dayAndClock(fs.best.from, now)} to{' '}
            {clock(fs.best.to)}
            {fs.trend !== 'steady' && <> · Getting {fs.trend} over the next 3 hours</>}
          </p>
        </section>
      )}

      <section className="card" aria-labelledby="week-h">
        <SectionTitle>
          <span id="week-h">The past 7 days in {s.name}</span>
        </SectionTitle>
        {weekTotal === 0 ? (
          <p className="muted">No alerts here in the past week.</p>
        ) : (
          <ul className="stats">
            <li>
              <strong>{s.week.flood_warning}</strong>
              <span>flood warning{s.week.flood_warning === 1 ? '' : 's'}</span>
            </li>
            <li>
              <strong>{s.week.anomaly}</strong>
              <span>sudden rise{s.week.anomaly === 1 ? '' : 's'}</span>
            </li>
            <li>
              <strong>{s.week.bin_due}</strong>
              <span>bin alert{s.week.bin_due === 1 ? '' : 's'}</span>
            </li>
          </ul>
        )}
      </section>

      <button type="button" className="cta" onClick={() => go('report')}>
        <Icon name="megaphone" />
        <span>
          <strong>See a problem?</strong>
          <span>Report a blocked drain, overflowing bin or smoke</span>
        </span>
        <Icon name="chevron" />
      </button>
    </div>
  );
}
