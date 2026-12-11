// A small pill in the header showing Makola's weather right now, as a tiny animated sky:
// sun with turning rays, moon and stars at night, drifting clouds, falling rain, a lightning flash in a storm.
// The pill links to Open-Meteo, which the data licence (CC BY 4.0) asks for.
import { useEffect, useState } from 'react';
import { SKY_WORDS, fetchWeather, rainLikely, whenLabel, type Weather } from './weather';

export function useWeather(): Weather | null {
  const [weather, setWeather] = useState<Weather | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = () => fetchWeather().then((w) => !cancelled && setWeather(w));
    load();
    const timer = setInterval(load, 15 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);
  return weather;
}

export function WeatherCorner({ weather }: { weather: Weather | null }) {
  if (!weather) return null; // service unreachable: no corner, and the tab rules skip the rain check
  const { tempC, rainChance } = weather;
  // Demo only: ?sky=rain (or clear, cloudy, fog, drizzle, storm) and ?night previews each animation.
  const params = new URLSearchParams(window.location.search);
  const preview = params.get('sky') as Weather['sky'] | null;
  const sky = preview && preview in SKY_WORDS ? preview : weather.sky;
  const isDay = params.has('night') ? false : params.has('day') ? true : weather.isDay;
  const wet = sky === 'drizzle' || sky === 'rain' || sky === 'storm';
  const now = new Date();
  const likely = rainLikely(weather) && weather.rainFrom !== null;
  const from = likely ? whenLabel(weather.rainFrom!, now) : '';
  const size = weather.rainMm >= 10 ? 'Heavy rain' : weather.rainMm >= 5 ? 'Rain' : 'Light rain';
  const peak = weather.peakAt ? ` around ${whenLabel(weather.peakAt, now)}` : '';
  const words = `${SKY_WORDS[sky]} now, ${tempC} °C in Makola. ` +
    (likely ? `${size} likely from ${from} (up to ${rainChance} %${peak}; about ${weather.rainMm} mm in 24 h).` : 'No rain likely in the next 24 h.');

  return (
    <a className="weather" href="https://open-meteo.com/" target="_blank" rel="noreferrer" title={`${words} Weather data by Open-Meteo.com`}>
      <span className={`wx wx-${sky}${isDay ? ' day' : ' night'}`} aria-hidden="true">
        {sky === 'clear' && (isDay ? <span className="wx-sun" /> : <><span className="wx-moon" /><span className="wx-star a" /><span className="wx-star b" /></>)}
        {sky !== 'clear' && sky !== 'fog' && <span className={isDay ? 'wx-sun behind' : 'wx-moon behind'} />}
        {sky === 'fog' && <><span className="wx-fog a" /><span className="wx-fog b" /><span className="wx-fog c" /></>}
        {sky !== 'clear' && sky !== 'fog' && <span className="wx-cloud" />}
        {wet && <><span className="wx-drop a" /><span className="wx-drop b" /><span className="wx-drop c" />{sky !== 'drizzle' && <span className="wx-drop d" />}</>}
        {sky === 'storm' && <span className="wx-bolt" />}
      </span>
      <span className="wx-text">
        <span className="wx-temp">{tempC}°</span>
        {likely && <span className="wx-chance">Rain from {from.replace(' tomorrow', '')}</span>}
      </span>
      <span className="sr-only">{words} Weather data by Open-Meteo.com.</span>
    </a>
  );
}
