// Full-page version of FlagsPanel: alerts residents say look wrong (decision 41-alert-flags). Officials only.
import { useState } from 'react';
import { fetchFlags, type AlertFlag } from '../api';
import { TokenForm } from './TokenForm';
import { KIND_WORDS, accraWhen, placeName } from './helpers';
import './pages.css';

export function FlagsPage() {
  // Flags live in this component only: leaving the page unmounts it, which forgets them.
  const [flags, setFlags] = useState<AlertFlag[] | null>(null);

  return (
    <section className="glass page-card page" aria-label="Resident flags">
      <div className="card-head">
        <h2 className="card-title">Alerts residents say look wrong</h2>
        {flags && <button type="button" className="btn ghost small" onClick={() => setFlags(null)}>Lock</button>}
      </div>
      {flags === null ? <TokenForm what="flags" onUnlock={async (t) => setFlags(await fetchFlags(t))} />
        : flags.length === 0 ? <p className="season-hint">No flags yet.</p>
        : (
          <ul className="page-list">
            {flags.map((f) => (
              <li key={f.id}>
                <div>
                  <p><strong>{KIND_WORDS[f.alert_kind]}</strong> · {placeName(f.neighbourhood)} · {accraWhen(f.created_at)}</p>
                  <p className="season-hint">{f.comment ? `“${f.comment}”` : 'No comment'}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      <p className="season-hint">Sent from the citizen app. A flag never changes the alert.</p>
    </section>
  );
}
