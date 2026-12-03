import { NEIGHBOURHOODS } from '../config';

interface NeighbourhoodPickerProps {
  value: string;
  onChange: (id: string) => void;
}

export function NeighbourhoodPicker({ value, onChange }: NeighbourhoodPickerProps) {
  return (
    <label className="field">
      <span className="label">Your neighbourhood</span>
      <span className="select">
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          {NEIGHBOURHOODS.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name}
            </option>
          ))}
        </select>
      </span>
    </label>
  );
}
