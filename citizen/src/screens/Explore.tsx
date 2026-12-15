import { DRAIN_SCALE_CM, FLOOD_WARN_CM, WHO_PM25_24H } from '../config';
import type { AreaDetail, CityData } from '../data/types';
import { AIR_BANDS, airBand, summariseForecast } from '../logic/air';
import { BIN_ADVICE, binName, binState, fillRatePerHour, fullBy } from '../logic/bins';
import { airStation, areaOfDevice } from '../logic/devices';
import { drainState, RISING_ADVICE } from '../logic/drains';
import { areaName, rankByAir, type AreaSummary } from '../logic/summary';
import { ago, clock, dayAndClock } from '../logic/time';
import { Bars } from '../ui/Bars';
import { Chip, Empty, Meter, SectionTitle, Todo } from '../ui/bits';
import { Line } from '../ui/Line';
import { Ring } from '../ui/Ring';

export type ExploreTab = 'air' | 'water' | 'waste' | 'city';

const TABS: { id: ExploreTab; label: string }[] = [
  { id: 'air', label: 'Air' },
  { id: 'water', label: 'Drains' },
  { id: 'waste', label: 'Bins' },
  { id: 'city', label: 'All areas' },
];

interface Props {
  tab: ExploreTab;
  onTab: (t: ExploreTab) => void;
  summary: AreaSummary;
  city: CityData;
  detail: AreaDetail | null;
  now: Date;
  onPickArea: (id: string) => void;
}

export function ExploreScreen(p: Props) {
  return (
    <div className="stack">
      <div className="segments" role="tablist" aria-label="What to explore">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={p.tab === t.id}
            className={p.tab === t.id ? 'segment is-on' : 'segment'}
            onClick={() => p.onTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {p.tab === 'air' && <Air {...p} />}
        {p.tab === 'water' && <Water {...p} />}
        {p.tab === 'waste' && <Waste {...p} />}
        {p.tab === 'city' && <City {...p} />}
      </div>
    </div>
  );
}

function History({ detail, deviceId }: { detail: AreaDetail | null; deviceId: string }) {
  if (!detail) return <p className="muted small">Loading the last 24 hours…</p>;
  const h = detail.history[deviceId];
  if (!h || h.length < 2) return <p className="muted small">No history for the last 24 hours.</p>;
  return null;
}

function Air({ summary: s, detail, now }: Props) {
  if (!s.air)
    return <Empty icon="wind">{s.name} has no air sensor. Try All areas to see the nearest one.</Empty>;
  const { reading, band, stale } = s.air;
  const forecast = detail?.forecast?.station === airStation(s.area) ? detail.forecast : null;
  const fs = summariseForecast(forecast?.points ?? [], reading.value);
  const best = new Set<string>();
  if (fs && forecast) {
    const start = forecast.points.findIndex((pt) => pt.ts === fs.best.from);
    forecast.points.slice(start, start + 3).forEach((pt) => best.add(pt.ts));
  }
  const hist = detail?.history[reading.device_id] ?? [];
  return (
    <div className="stack">
      <section className={`card air-now tone-${band.tone}`}>
        <Ring
          value={reading.value}
          max={125}
          tone={band.tone}
          label={stale ? 'Not recent' : band.label}
          unit="PM2.5 µg/m³"
        />
        <div>
          <p className="kicker">Air in {s.name}</p>
          <p className="big-line">{band.meaning}</p>
          <p className="muted small">
            {stale
              ? `Last reading ${ago(reading.ts, now)}: may not match today.`
              : `Updated ${ago(reading.ts, now)}`}
            {reading.source === 'openaq' ? ' · Public OpenAQ station' : ''}
          </p>
        </div>
      </section>

      <section className="card">
        <SectionTitle>What to do</SectionTitle>
        <Todo items={band.advice} />
      </section>

      <section className="card">
        <SectionTitle>Next 24 hours</SectionTitle>
        {forecast && fs ? (
          <>
            <Bars
              bars={forecast.points.map((pt) => ({ ts: pt.ts, value: pt.pm25, tone: airBand(pt.pm25).tone }))}
              unit="µg/m³"
              max={80}
              highlight={best}
            />
            <ul className="facts">
              <li>
                <span>Cleanest</span>
                <strong>
                  {dayAndClock(fs.best.from, now)} to {clock(fs.best.to)}
                </strong>
              </li>
              <li>
                <span>Worst</span>
                <strong>
                  {dayAndClock(fs.worst.ts, now)}, {Math.round(fs.worst.pm25)} µg/m³
                </strong>
              </li>
            </ul>
            <p className="muted small">
              A forecast from the city's model ({forecast.model_version}). It can be wrong.
            </p>
          </>
        ) : (
          <p className="muted small">
            {detail ? 'No forecast for this area right now.' : 'Loading the forecast…'}
          </p>
        )}
      </section>

      <section className="card">
        <SectionTitle>Last 24 hours</SectionTitle>
        <History detail={detail} deviceId={reading.device_id} />
        <Line
          values={hist.map((h) => h.avg)}
          max={60}
          refLine={WHO_PM25_24H}
          refLabel={`Dashed line: WHO daily guideline, ${WHO_PM25_24H} µg/m³`}
          tone={band.tone}
          label={`Hourly PM2.5 over the last day, between ${Math.round(Math.min(...hist.map((h) => h.avg)))} and ${Math.round(Math.max(...hist.map((h) => h.avg)))} µg/m³`}
        />
      </section>

      <section className="card">
        <SectionTitle>What the colours mean</SectionTitle>
        <ul className="legend">
          {AIR_BANDS.slice(0, 5).map((b, i) => (
            <li key={b.id} className={b.id === band.id ? 'is-on' : ''}>
              <Chip tone={b.tone}>{b.label}</Chip>
              <span className="muted small">
                {i === 0 ? 0 : Math.floor(AIR_BANDS[i - 1].upTo) + 1}
                {b.upTo === Infinity ? '+' : `–${Math.floor(b.upTo)}`} µg/m³
              </span>
            </li>
          ))}
        </ul>
        <p className="muted small">
          Bands from the US EPA PM2.5 scale, meant for a day's average. Here they're applied to the latest
          reading as a rough guide.
        </p>
      </section>
    </div>
  );
}

function Water({ summary: s, detail, now }: Props) {
  if (!s.drain) {
    return (
      <Empty icon="drop">{s.name} has no drain sensor. Asylum Down and Nima have one: see All areas.</Empty>
    );
  }
  const { reading, state, rising, stale } = s.drain;
  const hist = detail?.history[reading.device_id] ?? [];
  const peak = hist.length ? Math.max(...hist.map((h) => h.max)) : null;
  const hoursOver = hist.filter((h) => h.max >= FLOOD_WARN_CM).length;
  return (
    <div className="stack">
      <section className={`card drain-now tone-${state.tone}`}>
        <div
          className="gauge"
          role="img"
          aria-label={`Water ${Math.round(reading.value)} cm, warning line ${FLOOD_WARN_CM} cm`}
        >
          <span
            className="gauge-fill"
            style={{ height: `${Math.min(100, (reading.value / DRAIN_SCALE_CM) * 100)}%` }}
          />
          <span className="gauge-line" style={{ bottom: `${(FLOOD_WARN_CM / DRAIN_SCALE_CM) * 100}%` }}>
            <span>{FLOOD_WARN_CM} cm</span>
          </span>
        </div>
        <div>
          <p className="kicker">Drain in {s.name}</p>
          <p className="big-number">
            {Math.round(reading.value)}
            <small> cm</small>
          </p>
          <Chip tone={state.tone}>{state.label}</Chip>
          {rising && <Chip tone="poor">Rising fast</Chip>}
          <p className="muted small">
            {stale ? `Last reading ${ago(reading.ts, now)}` : `Updated ${ago(reading.ts, now)}`}
          </p>
        </div>
      </section>

      <section className="card">
        <SectionTitle>What to do</SectionTitle>
        <p className="muted">{state.meaning}</p>
        <Todo items={rising && state.id !== 'warning' ? [...RISING_ADVICE, ...state.advice] : state.advice} />
      </section>

      <section className="card">
        <SectionTitle>Last 24 hours</SectionTitle>
        <History detail={detail} deviceId={reading.device_id} />
        <Line
          values={hist.map((h) => h.max)}
          max={DRAIN_SCALE_CM * 0.8}
          refLine={FLOOD_WARN_CM}
          refLabel={`Dashed line: warning line, ${FLOOD_WARN_CM} cm. Highest level each hour.`}
          tone={state.tone}
          label={`Highest drain level each hour over the last day, peaking at ${Math.round(peak ?? 0)} cm`}
        />
        {peak !== null && (
          <ul className="facts">
            <li>
              <span>Highest</span>
              <strong>{Math.round(peak)} cm</strong>
            </li>
            <li>
              <span>Hours at the warning line</span>
              <strong>{hoursOver}</strong>
            </li>
            <li>
              <span>Flood warnings, 7 days</span>
              <strong>{s.week.flood_warning}</strong>
            </li>
          </ul>
        )}
      </section>
    </div>
  );
}

function Waste({ summary: s, detail, now }: Props) {
  return (
    <div className="stack">
      {s.bins.length === 0 ? (
        <Empty icon="bin">
          {s.name} has no bin sensors. Makola, Jamestown and Nima have them: see All areas.
        </Empty>
      ) : (
        s.bins.map((b) => {
          const rate = detail ? fillRatePerHour(detail.history[b.reading.device_id] ?? []) : null;
          const by = fullBy(b.reading.value, rate, now);
          return (
            <section key={b.reading.device_id} className="card bin">
              <div className="bin-head">
                <div>
                  <h3>{b.name}</h3>
                  <p className="muted small">{b.spot}</p>
                </div>
                <Chip tone={b.state.tone}>{b.state.label}</Chip>
              </div>
              <p className="big-number">
                {Math.round(b.reading.value)}
                <small>% full</small>
              </p>
              <Meter
                value={b.reading.value}
                max={100}
                mark={90}
                tone={b.state.tone}
                label={`${Math.round(b.reading.value)}% full`}
              />
              <ul className="facts">
                <li>
                  <span>Full by</span>
                  <strong>
                    {b.state.id === 'full'
                      ? 'Now'
                      : by
                        ? dayAndClock(by, now)
                        : detail
                          ? 'Not filling right now'
                          : '…'}
                  </strong>
                </li>
                <li>
                  <span>Filling</span>
                  <strong>{rate ? `${rate.toFixed(1)}% an hour` : '—'}</strong>
                </li>
                <li>
                  <span>Updated</span>
                  <strong>{ago(b.reading.ts, now)}</strong>
                </li>
              </ul>
            </section>
          );
        })
      )}
      <section className="card">
        <SectionTitle>What to do</SectionTitle>
        <Todo items={BIN_ADVICE} />
        <p className="muted small">
          "Full by" is worked out on this phone from the bin's last day. Collections can change it.
        </p>
      </section>
    </div>
  );
}

function City({ city, now, summary, onPickArea }: Props) {
  const ranked = rankByAir(city, now);
  const drains = city.readings.filter((r) => r.domain === 'flood');
  const bins = city.readings.filter((r) => r.domain === 'waste').sort((a, b) => b.value - a.value);
  return (
    <div className="stack">
      <section className="card">
        <SectionTitle>Air across Accra</SectionTitle>
        <ol className="rank">
          {ranked.map((r, i) => {
            const band = airBand(r.reading.value);
            return (
              <li key={r.area}>
                <button
                  type="button"
                  className={r.area === summary.area ? 'rank-row is-on' : 'rank-row'}
                  onClick={() => onPickArea(r.area)}
                >
                  <span className="rank-n">{i + 1}</span>
                  <span className="rank-name">
                    {r.name}
                    {r.stale && <span className="muted small"> · last reading {ago(r.reading.ts, now)}</span>}
                  </span>
                  <Chip tone={r.stale ? 'muted' : band.tone}>{Math.round(r.reading.value)}</Chip>
                </button>
              </li>
            );
          })}
        </ol>
        <p className="muted small">Cleanest first. Tap an area to switch to it.</p>
      </section>
      <section className="card">
        <SectionTitle>Drains</SectionTitle>
        <ul className="rank">
          {drains.map((d) => {
            const area = areaOfDevice(d.device_id);
            const st = drainState(d.value);
            const name = areaName(area);
            return (
              <li key={d.device_id}>
                <button type="button" className="rank-row" onClick={() => onPickArea(area)}>
                  <span className="rank-name">{name}</span>
                  <Chip tone={st.tone}>
                    {Math.round(d.value)} cm · {st.label}
                  </Chip>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="card">
        <SectionTitle>Bins</SectionTitle>
        <ul className="rank">
          {bins.map((b) => {
            const area = areaOfDevice(b.device_id);
            const st = binState(b.value);
            return (
              <li key={b.device_id}>
                <button type="button" className="rank-row" onClick={() => onPickArea(area)}>
                  <span className="rank-name">{binName(b.device_id).name}</span>
                  <Chip tone={st.tone}>{Math.round(b.value)}%</Chip>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
