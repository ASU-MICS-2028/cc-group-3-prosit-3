export type Screen = 'home' | 'alerts';

interface BottomNavProps {
  current: Screen;
  openAlerts: number;
  onNavigate: (screen: Screen) => void;
}

export function BottomNav({ current, openAlerts, onNavigate }: BottomNavProps) {
  const alertsLabel = openAlerts > 0 ? `Alerts, ${openAlerts} open` : 'Alerts';

  return (
    <nav className="nav" aria-label="Main">
      <NavButton label="Home" icon="i-home" active={current === 'home'} onClick={() => onNavigate('home')} />
      <NavButton
        label={alertsLabel}
        icon="i-bell"
        active={current === 'alerts'}
        onClick={() => onNavigate('alerts')}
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
