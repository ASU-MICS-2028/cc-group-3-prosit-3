import { useState } from 'react';
import type { FlagPayload } from '../App';
import { FLAG_MAX_CHARS, PREVIEW } from '../config';
import type { OutboxItem } from '../data/useOutbox';
import type { Alert, CityData } from '../data/types';
import { advisories, copyFor, currentFor, type Advisory } from '../logic/alerts';
import { areaName, type AreaSummary } from '../logic/summary';
import { ago, dayAndClock } from '../logic/time';
import { Chip, Empty, SectionTitle, Todo } from '../ui/bits';
import { Icon } from '../ui/Icon';

interface Flags {
  items: OutboxItem<FlagPayload>[];
  submit: (p: FlagPayload, label: string) => void;
}

export function AlertsScreen({
  summary: s,
  city,
  now,
  flags,
}: {
  summary: AreaSummary;
  city: CityData;
  now: Date;
  flags: Flags;
}) {
  const others = city.openAlerts.filter((a) => a.neighbourhood !== s.area);
  const otherAdvice = advisories(city.readings).filter((a) => a.area !== s.area && a.id.startsWith('bin:'));
  const past = city.closedAlerts
    .filter((a) => a.neighbourhood === s.area && now.getTime() - Date.parse(a.opened_at) < 7 * 86_400_000)
    .sort((a, b) => Date.parse(b.opened_at) - Date.parse(a.opened_at))
    .slice(0, 8);

  return (
    <div className="stack">
      <SectionTitle>In {s.name}</SectionTitle>
      {s.alerts.length === 0 && s.advisories.length === 0 && (
        <Empty icon="check">
          No alerts in {s.name} right now. Air alerts and bin alerts below are worked out by this app; flood
          alerts come from the city's sensors.
        </Empty>
      )}
      {s.alerts.map((a) => (
        <AlertCard key={a.id} alert={a} city={city} now={now} flags={flags} />
      ))}
      {s.advisories.map((a) => (
        <AdviceCard key={a.id} advice={a} />
      ))}

      {(others.length > 0 || otherAdvice.length > 0) && (
        <>
          <SectionTitle>Elsewhere in Accra</SectionTitle>
          {others.map((a) => (
            <AlertCard key={a.id} alert={a} city={city} now={now} flags={flags} compact />
          ))}
          {otherAdvice.map((a) => (
            <AdviceCard key={a.id} advice={a} compact />
          ))}
        </>
      )}

      <SectionTitle>Earlier this week in {s.name}</SectionTitle>
      {past.length === 0 ? (
        <p className="muted">Nothing closed in the past 7 days.</p>
      ) : (
        <ul className="timeline">
          {past.map((a) => (
            <li key={a.id}>
              <span className={`timeline-dot tone-${copyFor(a.kind).tone}`} aria-hidden="true" />
              <span>
                <strong>{copyFor(a.kind).title}</strong>
                <span className="muted small"> · {dayAndClock(a.opened_at, now)}</span>
                <span className="muted small block">{a.reason}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AlertCard({
  alert: a,
  city,
  now,
  flags,
  compact,
}: {
  alert: Alert;
  city: CityData;
  now: Date;
  flags: Flags;
  compact?: boolean;
}) {
  const copy = copyFor(a.kind);
  const current = currentFor(a, city.readings);
  const [flagging, setFlagging] = useState(false);
  const [comment, setComment] = useState('');
  const flagged = flags.items.find((f) => f.label === a.id);

  return (
    <article className={`card alert tone-${copy.tone}`}>
      <header className="alert-head">
        <span className="alert-icon" aria-hidden="true">
          <Icon name={a.domain === 'waste' ? 'bin' : 'drop'} />
        </span>
        <div>
          <h3>{copy.title}</h3>
          <p className="muted small">
            {areaName(a.neighbourhood)} · since {dayAndClock(a.opened_at, now)} ({ago(a.opened_at, now)})
          </p>
        </div>
      </header>
      <dl className="alert-facts">
        <div>
          <dt>When it started</dt>
          <dd>{a.reason}</dd>
        </div>
        {current && (
          <div>
            <dt>Now</dt>
            <dd>
              {Math.round(current.value)} {current.unit === 'cm' ? 'cm' : current.unit} (
              {ago(current.ts, now)})
            </dd>
          </div>
        )}
      </dl>
      {!compact && (
        <>
          <h4 className="alert-sub">What to do</h4>
          <Todo items={copy.todo} />
          <details className="why">
            <summary>Why this alert?</summary>
            <p>{copy.rule}</p>
          </details>
          {flagged ? (
            <p className="muted small" role="status">
              {flagged.status === 'sent'
                ? 'Thanks. Your note that this looks wrong was sent to the city team.'
                : flagged.status === 'preview'
                  ? 'Preview only: your note was not sent.'
                  : flagged.status === 'refused'
                    ? `Not accepted: ${flagged.note ?? ''}`
                    : 'Your note is saved and will be sent when you are online.'}
            </p>
          ) : flagging ? (
            <form
              className="flag-form"
              onSubmit={(e) => {
                e.preventDefault();
                flags.submit({ alertId: a.id, comment: comment.trim() }, a.id);
                setFlagging(false);
              }}
            >
              <label htmlFor={`flag-${a.id}`}>What looks wrong? (optional)</label>
              <textarea
                id={`flag-${a.id}`}
                value={comment}
                maxLength={FLAG_MAX_CHARS}
                rows={2}
                onChange={(e) => setComment(e.target.value)}
                placeholder="e.g. the drain here is dry"
              />
              <div className="row">
                <button type="submit" className="btn">
                  {PREVIEW ? 'Send (preview)' : 'Send'}
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => setFlagging(false)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button type="button" className="link" onClick={() => setFlagging(true)}>
              <Icon name="flag" size={16} /> This looks wrong
            </button>
          )}
        </>
      )}
    </article>
  );
}

function AdviceCard({ advice: a, compact }: { advice: Advisory; compact?: boolean }) {
  return (
    <article className={`card alert tone-${a.tone}`}>
      <header className="alert-head">
        <span className="alert-icon" aria-hidden="true">
          <Icon name={a.id.startsWith('air') ? 'wind' : 'bin'} />
        </span>
        <div>
          <h3>{a.title}</h3>
          <p className="muted small">
            {areaName(a.area)} · <Chip tone="muted">Advice from this app</Chip>
          </p>
        </div>
      </header>
      <p>{a.detail}</p>
      {!compact && <Todo items={a.todo} />}
    </article>
  );
}
