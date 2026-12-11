/** Lets the resident choose which one location goes with a report: their phone's, or their neighbourhood's centre. */
import { useEffect } from 'react';
import { useLocation } from '../hooks/useLocation';

export interface ChosenLocation {
  kind: 'phone' | 'neighbourhood';
  lat: number;
  lon: number;
  label: string;
}

interface LocationPickerProps {
  neighbourhoodName: string;
  neighbourhoodCentre: { lat: number; lon: number };
  value: ChosenLocation | null;
  onChange: (location: ChosenLocation | null) => void;
  error?: string;
}

export function LocationPicker({
  neighbourhoodName,
  neighbourhoodCentre,
  value,
  onChange,
  error,
}: LocationPickerProps) {
  const [phone, locate, resetPhone] = useLocation();

  useEffect(() => {
    if (phone.status === 'found') {
      onChange({
        kind: 'phone',
        lat: phone.lat,
        lon: phone.lon,
        label: `Your location, to within about ${phone.accuracyM} m`,
      });
    }
  }, [phone, onChange]);

  function chooseNeighbourhood() {
    resetPhone();
    onChange({ kind: 'neighbourhood', ...neighbourhoodCentre, label: `The middle of ${neighbourhoodName}` });
  }

  return (
    <fieldset className={error ? 'field invalid' : 'field'}>
      <legend className="label">Where is it?</legend>
      <div className="options two-col">
        <button
          type="button"
          className="option"
          aria-pressed={value?.kind === 'phone'}
          onClick={locate}
          disabled={phone.status === 'locating'}
        >
          <i className="ico lg i-pin" aria-hidden="true" />
          {phone.status === 'locating' ? 'Finding you…' : 'My location'}
        </button>
        <button
          type="button"
          className="option"
          aria-pressed={value?.kind === 'neighbourhood'}
          onClick={chooseNeighbourhood}
        >
          <i className="ico lg i-home" aria-hidden="true" />
          {neighbourhoodName}
        </button>
      </div>
      {phone.status === 'failed' && <p className="error">{phone.message}</p>}
      {value && <p className="hint">Sending: {value.label}.</p>}
      <p className="hint">
        Only this one location is sent with the report. It isn&apos;t tracked, and once the report is sent
        this phone forgets it.
      </p>
      {error && <p className="error">{error}</p>}
    </fieldset>
  );
}
