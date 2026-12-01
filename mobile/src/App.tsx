import { useState } from 'react';
import { BottomNav, type Screen } from './components/BottomNav';
import { NeighbourhoodPicker } from './components/NeighbourhoodPicker';
import { StatusBar } from './components/StatusBar';
import { useNeighbourhood } from './hooks/useNeighbourhood';
import { useNow } from './hooks/useNow';
import { useSnapshot } from './hooks/useSnapshot';
import { AlertsScreen } from './screens/AlertsScreen';
import { HomeScreen } from './screens/HomeScreen';

export default function App() {
  const [neighbourhood, setNeighbourhood] = useNeighbourhood();
  const [screen, setScreen] = useState<Screen>('home');
  const { snapshot, loading, refresh } = useSnapshot(neighbourhood);
  const now = useNow();

  return (
    <main className="screen app" data-theme="dark">
      <header className="topbar-s">
        <h1 className="app-title">SmartCity Accra</h1>
        <button type="button" className="btn ghost" onClick={refresh} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </header>

      <NeighbourhoodPicker value={neighbourhood} onChange={setNeighbourhood} />

      {snapshot ? (
        <>
          <StatusBar snapshot={snapshot} now={now} />
          {screen === 'home' ? (
            <HomeScreen snapshot={snapshot} now={now} />
          ) : (
            <AlertsScreen alerts={snapshot.alerts} neighbourhood={neighbourhood} now={now} />
          )}
        </>
      ) : (
        <p className="muted" role="status">
          Loading readings…
        </p>
      )}

      <BottomNav current={screen} openAlerts={snapshot?.alerts.length ?? 0} onNavigate={setScreen} />
    </main>
  );
}
