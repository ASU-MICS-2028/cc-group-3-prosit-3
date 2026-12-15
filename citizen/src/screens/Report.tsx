import { useEffect, useRef, useState } from 'react';
import { AREAS, PREVIEW, REPORT_MAX_CHARS } from '../config';
import type { OutboxItem } from '../data/useOutbox';
import type { CitizenReport, ReportCategory } from '../data/types';
import { ago } from '../logic/time';
import { Chip, SectionTitle } from '../ui/bits';
import { Icon, type IconName } from '../ui/Icon';

const CATEGORIES: { id: ReportCategory; label: string; hint: string; icon: IconName }[] = [
  { id: 'flooding', label: 'Flooding', hint: 'Blocked drain, water on the road', icon: 'drop' },
  { id: 'waste', label: 'Rubbish', hint: 'Overflowing bin, dumping', icon: 'bin' },
  { id: 'air', label: 'Smoke or smell', hint: 'Burning, fumes, dust', icon: 'wind' },
  { id: 'other', label: 'Something else', hint: 'Anything the city should know', icon: 'city' },
];

type Where = { kind: 'area' } | { kind: 'gps'; lat: number; lon: number; accuracy: number };
type Locating = 'idle' | 'locating' | { error: string };

interface Outbox {
  items: OutboxItem<CitizenReport>[];
  submit: (p: CitizenReport, label: string) => void;
}

export function ReportScreen({
  area,
  areaName,
  now,
  outbox,
}: {
  area: string;
  areaName: string;
  now: Date;
  outbox: Outbox;
}) {
  const [category, setCategory] = useState<ReportCategory | ''>('');
  const [text, setText] = useState('');
  const [where, setWhere] = useState<Where>({ kind: 'area' });
  const [locating, setLocating] = useState<Locating>('idle');
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);
  const watch = useRef<number | null>(null);

  useEffect(() => () => cancelLocate(), []);

  const errors = {
    category: category ? '' : 'Choose what the problem is about.',
    text: !text.trim()
      ? 'Say what you see, in a few words.'
      : text.length > REPORT_MAX_CHARS
        ? `Please keep it under ${REPORT_MAX_CHARS} characters.`
        : '',
  };
  const ok = !errors.category && !errors.text;

  function locate() {
    if (!('geolocation' in navigator)) {
      setLocating({ error: "This phone can't share its location. Your area's centre will be used." });
      return;
    }
    setLocating('locating');
    watch.current = window.setTimeout(
      () => setLocating({ error: 'That took too long. Your area’s centre will be used.' }),
      20_000,
    );
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        cancelLocate();
        setLocating('idle');
        setWhere({
          kind: 'gps',
          lat: Math.round(pos.coords.latitude * 10_000) / 10_000, // about 11 m: enough to find a drain
          lon: Math.round(pos.coords.longitude * 10_000) / 10_000,
          accuracy: Math.round(pos.coords.accuracy),
        });
      },
      (err) => {
        cancelLocate();
        setLocating({
          error:
            err.code === err.PERMISSION_DENIED
              ? "Location is off for this app. Your area's centre will be used."
              : "The phone couldn't find its location. Your area's centre will be used.",
        });
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 },
    );
  }

  function cancelLocate() {
    if (watch.current !== null) window.clearTimeout(watch.current);
    watch.current = null;
  }

  function send(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!ok || !category) return;
    const centre = AREAS.find((a) => a.id === area)?.centre ?? AREAS[0].centre;
    const spot = where.kind === 'gps' ? { lat: where.lat, lon: where.lon } : centre;
    outbox.submit({ category, description: text.trim(), ...spot }, category);
    setCategory('');
    setText('');
    setWhere({ kind: 'area' });
    setTried(false);
    setDone(true);
  }

  return (
    <div className="stack">
      {done && (
        <section className="card tone-good done" role="status">
          <h2>
            <Icon name="check" /> {PREVIEW ? 'Saved (preview only, not sent)' : 'Report saved'}
          </h2>
          <p>
            {PREVIEW
              ? 'In the real app it goes to the city.'
              : "It is sent as soon as your phone is online. You'll see it below."}{' '}
            City officials see it on their dashboard with the place you chose. Your name is never sent.
          </p>
          <button type="button" className="link" onClick={() => setDone(false)}>
            Report something else
          </button>
        </section>
      )}

      {!done && (
        <form className="stack" onSubmit={send} noValidate>
          <fieldset className="card">
            <legend className="step">
              <span>1</span> What is it about?
            </legend>
            <div className="cat-grid">
              {CATEGORIES.map((c) => (
                <label key={c.id} className={category === c.id ? 'cat is-on' : 'cat'}>
                  <input
                    type="radio"
                    name="category"
                    value={c.id}
                    checked={category === c.id}
                    onChange={() => setCategory(c.id)}
                  />
                  <Icon name={c.icon} size={26} />
                  <strong>{c.label}</strong>
                  <span className="small muted">{c.hint}</span>
                </label>
              ))}
            </div>
            {tried && errors.category && <p className="error">{errors.category}</p>}
          </fieldset>

          <div className="card">
            <label className="step" htmlFor="report-text">
              <span>2</span> What do you see?
            </label>
            <textarea
              id="report-text"
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={tried && !!errors.text}
              aria-describedby="report-count"
              placeholder="e.g. Drain on the corner by the school is full of plastic"
            />
            <p id="report-count" className="small muted right">
              {text.length} / {REPORT_MAX_CHARS}
            </p>
            {tried && errors.text && <p className="error">{errors.text}</p>}
          </div>

          <fieldset className="card">
            <legend className="step">
              <span>3</span> Where?
            </legend>
            <div className="where">
              <button
                type="button"
                className={where.kind === 'area' ? 'choice is-on' : 'choice'}
                aria-pressed={where.kind === 'area'}
                onClick={() => {
                  cancelLocate();
                  setLocating('idle');
                  setWhere({ kind: 'area' });
                }}
              >
                <Icon name="city" size={18} /> Somewhere in {areaName}
              </button>
              <button
                type="button"
                className={where.kind === 'gps' ? 'choice is-on' : 'choice'}
                aria-pressed={where.kind === 'gps'}
                onClick={locate}
                disabled={locating === 'locating'}
              >
                <Icon name="pin" size={18} />{' '}
                {locating === 'locating' ? 'Finding you…' : 'Exactly where I am'}
              </button>
            </div>
            {locating === 'locating' && (
              <button
                type="button"
                className="link"
                onClick={() => {
                  cancelLocate();
                  setLocating('idle');
                }}
              >
                Stop looking
              </button>
            )}
            {where.kind === 'gps' && (
              <p className="small muted">
                Found you, to about {where.accuracy} m. Only this one spot is sent.
              </p>
            )}
            {typeof locating === 'object' && <p className="error">{locating.error}</p>}
          </fieldset>

          <button type="submit" className="btn btn-big">
            {PREVIEW ? 'Send report (preview)' : 'Send report'}
          </button>
          <p className="small muted center">
            What's sent: the kind of problem, your words and the place. Never your name.
          </p>
        </form>
      )}

      {outbox.items.length > 0 && (
        <section>
          <SectionTitle>Your reports</SectionTitle>
          <ul className="sent">
            {outbox.items.slice(0, 6).map((r) => (
              <li key={r.localId}>
                <span>
                  <strong>{CATEGORIES.find((c) => c.id === r.label)?.label ?? 'Report'}</strong>
                  <span className="muted small"> · {ago(r.createdAt, now)}</span>
                  {r.note && <span className="muted small block">{r.note}</span>}
                </span>
                <Chip tone={r.status === 'sent' ? 'good' : r.status === 'refused' ? 'bad' : 'muted'}>
                  {r.status === 'sent'
                    ? 'Sent'
                    : r.status === 'refused'
                      ? 'Not accepted'
                      : r.status === 'preview'
                        ? 'Not sent'
                        : 'Waiting'}
                </Chip>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
