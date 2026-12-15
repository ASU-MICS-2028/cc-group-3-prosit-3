import { OPEN_DATA_URL, PREVIEW } from '../config';
import type { CityData } from '../data/types';
import { ago } from '../logic/time';

export function AboutScreen({ city, now, apiUrl }: { city: CityData | null; now: Date; apiUrl: string }) {
  const readings = city?.readings ?? [];
  const simulated = readings.filter((r) => r.source === 'simulator').length;
  const real = readings.filter((r) => r.source && r.source !== 'simulator').length;
  return (
    <div className="about stack">
      <p>
        SmartCity Accra shows what the city's sensors see in your neighbourhood (air, drain water and bins)
        and what you can do about it. It is a student project by ASU MICS 2028, Group 3.
      </p>
      <h3>Where the numbers come from</h3>
      <ul className="plain">
        <li>
          {readings.length} sensors right now: {simulated} simulated for this project and {real} real (a
          public OpenAQ air station).
        </li>
        <li>
          Flood alerts come from the city server's rules. Air and bin advice is worked out on this phone.
        </li>
        <li>The air forecast comes from the city's model and can be wrong.</li>
        {city?.fetchedAt && <li>Last update: {ago(city.fetchedAt, now)}.</li>}
      </ul>
      <h3>Your privacy</h3>
      <ul className="plain">
        <li>Your area is kept on this phone only.</li>
        <li>A report sends the kind of problem, your words and a place: never your name or phone number.</li>
        <li>Your exact location is read only when you tap "Exactly where I am", once.</li>
      </ul>
      <h3>Open data</h3>
      <p>
        Anyone can download the hourly figures:{' '}
        <a href={OPEN_DATA_URL} target="_blank" rel="noreferrer">
          open data page
        </a>
        .
      </p>
      <p className="muted small">
        {PREVIEW ? 'Preview build with captured data.' : `Connected to ${apiUrl}.`} Version 0.2 (new citizen
        app).
      </p>
    </div>
  );
}
