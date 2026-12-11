export type Screen = 'home' | 'alerts' | 'report';

interface BottomNavProps {
  current: Screen;
  openAlerts: number;
  waitingReports: number;
  onNavigate: (screen: Screen) => void;
}

export function BottomNav({ current, openAlerts, waitingReports, onNavigate }: BottomNavProps) {
  const alertsLabel = openAlerts > 0 ? `Alerts, ${openAlerts} open` : 'Alerts';
  const reportLabel =
    waitingReports > 0 ? `Report a problem, ${waitingReports} waiting to send` : 'Report a problem';

  return (
    <nav className="nav" aria-label="Main">
      <NavButton label="Home" icon="i-home" active={current === 'home'} onClick={() => onNavigate('home')} />
      <NavButton
        label={alertsLabel}
        icon="i-bell"
        active={current === 'alerts'}
        onClick={() => onNavigate('alerts')}
      />
      <NavButton
        label={reportLabel}
        icon="i-plus"
        active={current === 'report'}
        onClick={() => onNavigate('report')}
      />
    </nav>
  );
}

interface NavButtonProps {
  label: string;
  icon: string;
  active: boolean;
  onClick: () => void;
}

function NavButton({ label, icon, active, onClick }: NavButtonProps) {
  return (
    <button type="button" aria-label={label} aria-current={active ? 'page' : undefined} onClick={onClick}>
      <i className={`ico ${icon}`} aria-hidden="true" />
    </button>
  );
}
