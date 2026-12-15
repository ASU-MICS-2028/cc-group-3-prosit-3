// Settings: the season every dashboard follows, light or dark, the alert lines per domain, and how live data arrives.
import type { Domain, Season } from '../api';
import { DOMAINS, TAB_ORDER, accraTime } from '../domains';
import { SeasonControl } from '../SeasonControl';
import { SkyToggle } from '../SkyToggle';
import type { LiveReadings, Mode } from '../useLiveReadings';
import './pages.css';

const MODE_WORDS: Record<Mode, string> = {
  push: 'Live: readings arrive the moment sensors send them (MQTT over WebSockets)',
  polling: 'Backup: the live connection is down, so the API is checked every 5 s',
  connecting: 'Connecting…',
};

interface Props {
  season: Season;
  onSeasonSaved: (season: Season) => void;
  dark: boolean;
  onToggleTheme: () => void;
  live: Record<Domain, LiveReadings>;
}

export function SettingsPage({ season, onSeasonSaved, dark, onToggleTheme, live }: Props) {
  return (
    <div className="page">
      <section className="glass page-card" aria-label="Season and theme">
        <h2 className="card-title">Season and theme</h2>
        <div className="page-controls">
          <SeasonControl season={season} onSaved={onSeasonSaved} />
          <SkyToggle dark={dark} onToggle={onToggleTheme} />
        </div>
        <p className="season-hint">The season decides which tab opens first, for every official. Changing it needs the admin token.</p>
      </section>

      <section className="glass page-card" aria-label="Alert lines">
        <h2 className="card-title">Alert lines</h2>
        <table className="page-table">
          <thead><tr><th scope="col">Domain</th><th scope="col">Normal</th><th scope="col">Amber from</th><th scope="col">Red from</th></tr></thead>
          <tbody>
            {TAB_ORDER.map((d) => {
              const info = DOMAINS[d];
              return (
                <tr key={d}>
                  <th scope="row">{info.title}</th>
                  <td className="level-normal">{info.levelWords.normal}</td>
                  <td className="level-watch">{info.levelWords.watch}: {info.watchFrom} {info.unit}</td>
                  <td className="level-danger">{info.levelWords.danger}: {info.dangerFrom} {info.unit}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="season-hint">Set in code (web/src/domains.ts, and api/alerts.py for flood warnings), not here: changing a line is a reviewed pull request.</p>
      </section>

      <section className="glass page-card" aria-label="Connection">
        <h2 className="card-title">Connection</h2>
        <ul className="page-list">
          {TAB_ORDER.map((d) => {
            const { mode, error, updatedAt } = live[d];
            return (
              <li key={d}>
                <div>
                  <p><strong>{DOMAINS[d].tab}</strong> · {MODE_WORDS[mode]}</p>
                  <p className="season-hint">
                    {updatedAt ? `Last new data ${accraTime(updatedAt)} (Accra).` : 'No data yet.'}
                    {error && <span className="season-error"> API unreachable: {error}</span>}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
