// Theme switch drawn as a small sky: light theme is sunrise, dark theme is sunset.
// Switching to dark sets the sun below the horizon and brings up the moon and stars; switching back is sunrise.
interface Props {
  dark: boolean;
  onToggle: () => void;
}

export function SkyToggle({ dark, onToggle }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark theme"
      title={dark ? 'Sunrise: switch to light theme' : 'Sunset: switch to dark theme'}
      className="sky-toggle"
      onClick={onToggle}
    >
      <span className="sky" aria-hidden="true">
        <span className="star s1" />
        <span className="star s2" />
        <span className="star s3" />
        <span className="sun" />
        <span className="moon" />
        <span className="horizon" />
      </span>
    </button>
  );
}
