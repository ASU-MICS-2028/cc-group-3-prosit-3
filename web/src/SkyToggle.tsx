// Theme switch drawn as a small round window onto the sky.
// Light theme = day. Switching to dark plays a sunset (sun arcs behind the hill, sky glows orange then night,
// stars and moon come out); switching back plays a sunrise. Animations only run after the first click,
// so the page doesn't animate on load, and not at all if the system asks for reduced motion.
import { useState } from 'react';

interface Props {
  dark: boolean;
  onToggle: () => void;
}

export function SkyToggle({ dark, onToggle }: Props) {
  const [animate, setAnimate] = useState(false);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark theme"
      title={dark ? 'Sunrise: switch to light theme' : 'Sunset: switch to dark theme'}
      className={`sky-toggle${animate ? ' animate' : ''}`}
      onClick={() => {
        setAnimate(true);
        onToggle();
      }}
    >
      <span className="sky" aria-hidden="true">
        <span className="layer day" />
        <span className="layer dusk" />
        <span className="layer night" />
        <span className="star s1" />
        <span className="star s2" />
        <span className="star s3" />
        <span className="sun" />
        <span className="moon" />
        <span className="hill" />
      </span>
    </button>
  );
}
