/** "Why am I seeing this?" for one alert, and a way to say it looks wrong. */
import { useState, type FormEvent } from 'react';
import type { Alert } from '../api/types';
import type { OutboxState } from '../hooks/useOutbox';
import { FLAG_MAX_CHARS } from '../config';
import { ruleFor } from '../lib/alertRules';
import type { FlagPayload } from '../reports/sendFlag';

export type FlagOutbox = OutboxState<FlagPayload>;

interface AlertWhyProps {
  alert: Alert;
  flags: FlagOutbox;
}

export function AlertWhy({ alert, flags }: AlertWhyProps) {
  const flag = flags.items.find((item) => item.payload.alertId === alert.id);

  return (
    <details className="why">
      <summary>
        <i className="ico i-info" aria-hidden="true" /> Why am I seeing this?
      </summary>
      <div className="why-body">
        <p>{ruleFor(alert.kind)}</p>
        <p>
          A computer rule raised this alert. A person has not checked it. If it looks wrong to you, say so:
          AMA officials will see your flag. It does not switch the alert off.
        </p>
        {flag ? <FlagStatus item={flag} /> : <FlagForm alertId={alert.id} onSend={flags.submit} />}
      </div>
    </details>
  );
}

function FlagForm({ alertId, onSend }: { alertId: string; onSend: (payload: FlagPayload) => void }) {
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState('');

  if (!open) {
    return (
      <button type="button" className="btn ghost" onClick={() => setOpen(true)}>
        <i className="ico i-flag" aria-hidden="true" /> This looks wrong
      </button>
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const text = comment.trim();
    onSend(text ? { alertId, comment: text } : { alertId });
  }

  const inputId = `flag-${alertId}`;
  return (
    <form className="flag-form" onSubmit={submit}>
      <div className="field">
        <label htmlFor={inputId}>What do you see instead? (optional)</label>
        <textarea
          id={inputId}
          rows={3}
          value={comment}
          maxLength={FLAG_MAX_CHARS}
          onChange={(event) => setComment(event.target.value)}
          aria-describedby={`${inputId}-hint`}
        />
        <p className="hint" id={`${inputId}-hint`}>
          {comment.length}/{FLAG_MAX_CHARS}. Please don&apos;t include names or phone numbers.
        </p>
      </div>
      <div className="flag-actions">
        <button type="submit" className="btn">
          <i className="ico i-send" aria-hidden="true" /> Send flag
        </button>
        <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function FlagStatus({ item }: { item: FlagOutbox['items'][number] }) {
  if (item.status === 'sent') {
    return (
      <p className="flag-status">
        <span className="badge ok">
          <i className="ico i-check" aria-hidden="true" />
          Flag sent
        </span>{' '}
        Thank you. Officials will see it.
      </p>
    );
  }
  if (item.status === 'refused') {
    return (
      <p className="flag-status">
        <span className="badge danger">
          <i className="ico i-alert" aria-hidden="true" />
          Not accepted
        </span>{' '}
        {item.reason} It won&apos;t be sent again.
      </p>
    );
  }
  return (
    <p className="flag-status">
      <span className="badge warn">
        <i className="ico i-clock" aria-hidden="true" />
        Waiting to send
      </span>{' '}
      {item.lastError ?? 'It will be sent when the phone is back online.'}
    </p>
  );
}
