// Shows the season every dashboard follows, and lets an admin change it (decision 81).
// The admin token is typed in each time and lives only in this component while the panel is open:
// it is never saved to the browser or built into the code.
import { useId, useRef, useState } from 'react';
import { useDismiss } from './useDismiss';
import { saveSeason, type Season } from './api';
import { SEASON_NAMES, seasonOfMonth } from './season';

interface Props {
  season: Season;
  onSaved: (season: Season) => void;
}

const CHOICES: Season[] = ['auto', 'rainy', 'harmattan', 'dry'];

export function SeasonControl({ season, onSaved }: Props) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<Season>(season);
  const [token, setToken] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const monthSeason = SEASON_NAMES[seasonOfMonth(new Date().getUTCMonth() + 1)];
  const current = season === 'auto' ? `${monthSeason} (by month)` : `${SEASON_NAMES[season]} (set by admin)`;

  function close() {
    setOpen(false);
    setToken(''); // forget the token as soon as the panel closes
    setError(null);
    buttonRef.current?.focus();
  }

  useDismiss(rootRef, open, close);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await saveSeason(choice, token);
      onSaved(choice);
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="season" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="season-button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => (open ? close() : (setChoice(season), setOpen(true)))}
      >
        Season: <strong>{current}</strong>
      </button>

      {open && (
        <form id={panelId} className="season-panel glass" onSubmit={submit} aria-label="Change the season for every dashboard">
          <p className="season-title">Season for every dashboard</p>
          <p className="season-hint">Sets which tab dashboards open on. An open flood alert still opens Flood first.</p>
          <div className="season-choices" role="radiogroup" aria-label="Season">
            {CHOICES.map((s) => (
              <label key={s} className={`season-choice${choice === s ? ' picked' : ''}`}>
                <input type="radio" name="season" value={s} checked={choice === s} onChange={() => setChoice(s)} />
                {s === 'auto' ? `Auto (now ${monthSeason})` : SEASON_NAMES[s]}
              </label>
            ))}
          </div>
          <p className="season-hint">Saving needs the admin token from the AMA's system admin (kept in AWS Secrets Manager).</p>
          <label className="season-token">
            Admin token
            <input type="password" autoComplete="off" required value={token} onChange={(e) => setToken(e.target.value)} />
          </label>
          {error && <p className="season-error" role="alert">{error}</p>}
          <div className="season-actions">
            <button type="button" className="btn ghost small" onClick={close}>Cancel</button>
            <button type="submit" className="btn small" disabled={saving || token === ''}>{saving ? 'Saving…' : 'Save'}</button>
          </div>
        </form>
      )}
    </div>
  );
}
