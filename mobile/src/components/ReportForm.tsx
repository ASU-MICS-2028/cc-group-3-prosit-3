import { useCallback, useState, type FormEvent } from 'react';
import type { CitizenReport } from '../api/types';
import { NEIGHBOURHOODS, REPORT_MAX_CHARS } from '../config';
import { neighbourhoodName } from '../lib/neighbourhood';
import { CATEGORIES, checkReport, type ReportDraft, type ReportErrors } from '../reports/checkReport';
import { LocationPicker, type ChosenLocation } from './LocationPicker';

interface ReportFormProps {
  neighbourhood: string;
  onSubmit: (report: CitizenReport) => void;
}

const ICONS: Record<string, string> = {
  flooding: 'i-drop',
  waste: 'i-trash',
  air: 'i-wind',
  other: 'i-info',
};

export function ReportForm({ neighbourhood, onSubmit }: ReportFormProps) {
  const [category, setCategory] = useState<ReportDraft['category']>('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState<ChosenLocation | null>(null);
  const [errors, setErrors] = useState<ReportErrors>({});
  const onLocation = useCallback((next: ChosenLocation | null) => setLocation(next), []);

  const centre = NEIGHBOURHOODS.find((n) => n.id === neighbourhood)?.centre ?? NEIGHBOURHOODS[0].centre;

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = checkReport({ category, description, location });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    onSubmit(result.report);
    setCategory('');
    setDescription('');
    setLocation(null);
    setErrors({});
  }

  return (
    <form className="glass card" onSubmit={submit} noValidate aria-labelledby="h-report">
      <h2 id="h-report">Report a problem</h2>

      <fieldset className={errors.category ? 'field invalid' : 'field'}>
        <legend className="label">What is it about?</legend>
        <div className="options two-col">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className="option"
              aria-pressed={category === c.id}
              onClick={() => setCategory(c.id)}
            >
              <i className={`ico lg ${ICONS[c.id]}`} aria-hidden="true" />
              {c.label}
            </button>
          ))}
        </div>
        {errors.category && <p className="error">{errors.category}</p>}
      </fieldset>

      <div className={errors.description ? 'field invalid' : 'field'}>
        <label htmlFor="report-description">What do you see?</label>
        <textarea
          id="report-description"
          rows={4}
          value={description}
          maxLength={REPORT_MAX_CHARS}
          onChange={(event) => setDescription(event.target.value)}
          aria-describedby="report-description-hint"
        />
        <p className="hint" id="report-description-hint">
          {description.length}/{REPORT_MAX_CHARS}. Please don&apos;t include names or phone numbers.
        </p>
        {errors.description && <p className="error">{errors.description}</p>}
      </div>

      <LocationPicker
        neighbourhoodName={neighbourhoodName(neighbourhood)}
        neighbourhoodCentre={centre}
        value={location}
        onChange={onLocation}
        error={errors.location}
      />

      <button type="submit" className="btn block">
        <i className="ico i-send" aria-hidden="true" /> Send report
      </button>
    </form>
  );
}
