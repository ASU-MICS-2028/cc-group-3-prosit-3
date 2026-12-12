import { useState } from 'react';
import { BottomNav, type Screen } from './components/BottomNav';
import { NeighbourhoodPicker } from './components/NeighbourhoodPicker';
import { StatusBar } from './components/StatusBar';
import { useNeighbourhood } from './hooks/useNeighbourhood';
import { useNow } from './hooks/useNow';
import { useFlagOutbox } from './hooks/useFlagOutbox';
import { useReportOutbox } from './hooks/useReportOutbox';
import { useSnapshot } from './hooks/useSnapshot';
import { AlertsScreen } from './screens/AlertsScreen';
import { HomeScreen } from './screens/HomeScreen';
import { ReportScreen } from './screens/ReportScreen';

export default function App() {
  const [neighbourhood, setNeighbourhood] = useNeighbourhood();
  const [screen, setScreen] = useState<Screen>('home');
  const { snapshot, loading, refresh } = useSnapshot(neighbourhood);
  const outbox = useReportOutbox(); // here, not in ReportScreen, so waiting reports are sent from any screen
  const flags = useFlagOutbox(); // here too, so a flag made offline is sent from any screen
  const now = useNow();
  const waitingReports = outbox.items.filter((item) => item.status === 'waiting').length;

  return (
    <main className="screen app" data-theme="dark">
      <header className="topbar-s">
        <h1 className="app-title">SmartCity Accra</h1>
        <button
          type="button"
          className="icon-btn"
          onClick={refresh}
          disabled={loading}
          aria-label={loading ? 'Loading readings' : 'Refresh readings'}
        >
          <i className={loading ? 'ico i-refresh spin' : 'ico i-refresh'} aria-hidden="true" />
        </button>
      </header>

      <NeighbourhoodPicker value={neighbourhood} onChange={setNeighbourhood} />

      {screen === 'report' ? (
        <ReportScreen neighbourhood={neighbourhood} now={now} outbox={outbox} />
      ) : snapshot ? (
        <>
          <StatusBar snapshot={snapshot} now={now} />
          {screen === 'home' ? (
            <HomeScreen snapshot={snapshot} now={now} flags={flags} />
          ) : (
            <AlertsScreen alerts={snapshot.alerts} neighbourhood={neighbourhood} now={now} flags={flags} />
          )}
        </>
      ) : (
        <p className="muted" role="status">
          Loading readings…
        </p>
      )}

      <BottomNav
        current={screen}
        openAlerts={snapshot?.alerts.length ?? 0}
        waitingReports={waitingReports}
        onNavigate={setScreen}
      />
    </main>
  );
}
