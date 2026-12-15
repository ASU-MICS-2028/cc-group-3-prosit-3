// SmartCity Accra — 3D AMA Digital Twin & Live Operations Dashboard.
// Full-viewport Three.js Ghana/Accra map + dual-mode collapsible sidebar + location-reactive
// 3-domain Overview cards + 8 editorial detail & operations views.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchAlerts,
  fetchSeason,
  type Alert,
  type Domain,
  type Season,
} from './api';
import type { AccraPlaceId, SelectedLocation } from './accraPlaces';
import { AirOverviewCard } from './cards/AirOverviewCard';
import { FloodOverviewCard } from './cards/FloodOverviewCard';
import { WasteOverviewCard } from './cards/WasteOverviewCard';
import { buildOverviewBubbles } from './cards/overviewFilter';
import { DOMAINS, levelOf } from './domains';
import { FloodAlertBanner } from './FloodAlertBanner';
import { AccraMap3D } from './map/AccraMap3D';
import { AirQualityPage } from './pages/AirQualityPage';
import { AlertsPage } from './pages/AlertsPage';
import { CitizenReportsPage } from './pages/CitizenReportsPage';
import { FlagsPage } from './pages/FlagsPage';
import { FloodPage } from './pages/FloodPage';
import { ReportsSdgPage } from './pages/ReportsSdgPage';
import { SensorsPage } from './pages/SensorsPage';
import { SettingsPage } from './pages/SettingsPage';
import { WastePage } from './pages/WastePage';
import { isStale } from './readings';
import { SEASON_NAMES, chooseTab, seasonOfMonth } from './season';
import { FloatingBubbles } from './shell/FloatingBubbles';
import { NAV_ITEMS, type AlertBuckets, type MapLayer, type MapReportPin, type NavView } from './shell/nav';
import { Sidebar } from './shell/Sidebar';
import { TopBar } from './shell/TopBar';
import { useAllDomainsLive } from './useLiveReadings';
import { planWasteRoute } from './wasteRoute';
import { useWeather } from './WeatherCorner';
import { fetchWeather, rainExpected } from './weather';

type Theme = 'light' | 'dark';
export type ThemePref = 'light' | 'dark' | 'system';

const VALID_VIEWS = new Set<NavView>(NAV_ITEMS.map((i) => i.id));

function initialThemePref(): ThemePref {
  try {
    const saved = localStorage.getItem('themePref') ?? localStorage.getItem('theme');
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    // storage blocked
  }
  return 'light';
}

function resolveTheme(pref: ThemePref, systemDark: boolean): Theme {
  if (pref === 'system') return systemDark ? 'dark' : 'light';
  return pref;
}

function viewFromHash(): NavView | null {
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as NavView;
  return VALID_VIEWS.has(raw) ? raw : null;
}

function useNow(everyMs = 30000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

export function App() {
  const [themePref, setThemePref] = useState<ThemePref>(initialThemePref);
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [activeView, setActiveView] = useState<NavView>(() => viewFromHash() ?? 'overview');
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocation>('all');
  const [season, setSeason] = useState<Season>('auto');
  const [why, setWhy] = useState('');
  const [alerts, setAlerts] = useState<AlertBuckets>({ open: [], closed: [] });
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [activeLayers, setActiveLayers] = useState<Set<MapLayer>>(
    () => new Set<MapLayer>(['air_quality', 'flood', 'waste', 'buildings', 'districts']),
  );
  const [reportPins, setReportPins] = useState<MapReportPin[]>([]);
  const [acknowledgedIds, setAcknowledgedIds] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState<string | null>(null);
  const workspaceRef = useRef<HTMLElement>(null);

  const live = useAllDomainsLive();
  const weather = useWeather();
  const now = useNow();

  // Watch OS color scheme when themePref === 'system'
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const theme = resolveTheme(themePref, systemDark);

  // Persist theme on <html>
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('themePref', themePref);
      localStorage.setItem('theme', theme);
    } catch {
      // ignore
    }
  }, [theme, themePref]);

  // Keep URL hash in sync with activeView & reset detail workspace scroll to top on view switch
  useEffect(() => {
    const target = `#/${activeView}`;
    if (window.location.hash !== target) {
      window.history.replaceState(null, '', target);
    }
    workspaceRef.current?.scrollTo({ top: 0 });
  }, [activeView]);

  useEffect(() => {
    const onHash = () => {
      const next = viewFromHash();
      if (next) setActiveView(next);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const loadAlerts = useCallback(async () => {
    setAlertsLoading(true);
    try {
      const [openRes, closedRes] = await Promise.allSettled([
        fetchAlerts('open'),
        fetchAlerts('closed'),
      ]);
      setAlerts((prev) => ({
        open: openRes.status === 'fulfilled' ? openRes.value : prev.open,
        closed: closedRes.status === 'fulfilled' ? closedRes.value : prev.closed,
      }));
    } finally {
      setAlertsLoading(false);
    }
  }, []);

  // Poll alerts every 30 s (matches api/alerts.py)
  useEffect(() => {
    void loadAlerts();
    const timer = setInterval(() => void loadAlerts(), 30000);
    return () => clearInterval(timer);
  }, [loadAlerts]);

  // Seasonal priority note (decision 81) — also updates after admin saves season
  const evaluateSeasonPriority = useCallback((override?: Season) => {
    const nowDate = new Date();
    Promise.allSettled([
      fetchAlerts('open'),
      override ? Promise.resolve(override) : fetchSeason(),
      fetchWeather(),
    ]).then(([openRes, settingRes, wxRes]) => {
      const openAlerts: Alert[] = openRes.status === 'fulfilled' ? openRes.value : [];
      const current: Season = settingRes.status === 'fulfilled' ? settingRes.value : 'auto';
      const wx = wxRes.status === 'fulfilled' ? wxRes.value : null;
      const { tab: chosen, reason } = chooseTab(nowDate, openAlerts, current, wx !== null && rainExpected(wx));
      const effectiveSeason = current === 'auto' ? seasonOfMonth(nowDate.getUTCMonth() + 1) : current;
      setSeason(current);
      setWhy(
        reason === 'flood-alert'
          ? 'Priority: Flood (open alert)'
          : reason === 'admin'
            ? `Season: ${SEASON_NAMES[current]} (${DOMAINS[chosen].tab} priority)`
            : reason === 'rain'
              ? 'Rain expected in 24 h · Flood watch'
              : `${SEASON_NAMES[effectiveSeason]} · ${DOMAINS[chosen].tab} priority`,
      );
      if (!override && reason === 'flood-alert' && !viewFromHash()) {
        setActiveView('flood');
      }
    });
  }, []);

  useEffect(() => {
    evaluateSeasonPriority();
  }, [evaluateSeasonPriority]);

  // Waste route plan (used by Overview Card 3, Waste page, Sidebar badge, and 3D map route polyline)
  const wastePlan = useMemo(
    () => planWasteRoute(live.byDomain.waste, live.lastSeenByDomain.waste),
    [live.byDomain.waste, live.lastSeenByDomain.waste],
  );

  // Floating frosted bubbles for Overview (strictly scoped to selectedLocation)
  const bubbles = useMemo(
    () => buildOverviewBubbles(live, selectedLocation, weather, now),
    [live, selectedLocation, weather, now],
  );

  const handleToggleAcknowledge = useCallback(
    (id: string) => {
      setAcknowledgedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) {
          next.delete(id);
          flashToast('Alert restored to active queue');
        } else {
          next.add(id);
          flashToast('Alert acknowledged');
        }
        return next;
      });
    },
    [flashToast],
  );

  const handleAcknowledgeMany = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      setAcknowledgedIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.add(id);
        return next;
      });
      flashToast(`Acknowledged ${ids.length} ${ids.length === 1 ? 'alert' : 'alerts'}`);
    },
    [flashToast],
  );

  // Sidebar live red count badges (automatically cleared as items are acknowledged on any page)
  const badges = useMemo(() => {
    const airIds = Object.values(live.lastSeenByDomain.air_quality)
      .filter((r) => !isStale(r, now) && levelOf(DOMAINS.air_quality, r.value) !== 'normal')
      .map((r) => `live:air_quality:${r.device_id}`)
      .filter((id) => !acknowledgedIds.has(id));

    const openFloodApiIds = alerts.open
      .filter((a) => a.domain === 'flood')
      .map((a) => `api:${a.id}`)
      .filter((id) => !acknowledgedIds.has(id));
    const drainIds = Object.values(live.lastSeenByDomain.flood)
      .filter((r) => !isStale(r, now) && levelOf(DOMAINS.flood, r.value) !== 'normal')
      .map((r) => `live:flood:${r.device_id}`)
      .filter((id) => !acknowledgedIds.has(id));

    const wasteDueIds = wastePlan.predictions
      .filter((p) => p.due)
      .map((p) => `live:waste:${p.deviceId}`)
      .filter((id) => !acknowledgedIds.has(id));

    const staleIds = (['air_quality', 'flood', 'waste'] as Domain[]).flatMap((domain) =>
      Object.values(live.lastSeenByDomain[domain])
        .filter((r) => isStale(r, now))
        .map((r) => `stale:${domain}:${r.device_id}`)
        .filter((id) => !acknowledgedIds.has(id)),
    );

    const openOtherApiIds = alerts.open
      .filter((a) => a.domain !== 'flood')
      .map((a) => `api:${a.id}`)
      .filter((id) => !acknowledgedIds.has(id));

    const floodCount = Math.max(openFloodApiIds.length, drainIds.length);
    const totalAlerts =
      openFloodApiIds.length + openOtherApiIds.length + airIds.length + drainIds.length + wasteDueIds.length + staleIds.length;

    return {
      air_quality: airIds.length,
      flood: floodCount,
      waste: wasteDueIds.length,
      alerts: totalAlerts,
    };
  }, [live.lastSeenByDomain, alerts.open, wastePlan.predictions, acknowledgedIds, now]);

  const openFloodAlerts = useMemo(
    () => alerts.open.filter((a) => a.domain === 'flood'),
    [alerts.open],
  );

  const offline = live.error !== null && live.mode !== 'push';
  const isMapCentric = activeView === 'overview' || activeView === 'map';

  const handleToggleLayer = useCallback((layer: MapLayer) => {
    setActiveLayers((prev) => {
      const next = new Set(prev);
      if (next.has(layer)) next.delete(layer);
      else next.add(layer);
      return next;
    });
  }, []);

  const handleFocusLocation = useCallback((loc: AccraPlaceId) => {
    setSelectedLocation(loc);
    setActiveView('map');
    flashToast(`Focused map on ${loc.replace('-', ' ')}`);
  }, [flashToast]);

  const handleOpenDomain = useCallback((domain: Domain, loc?: AccraPlaceId) => {
    if (loc) setSelectedLocation(loc);
    setActiveView(domain === 'air_quality' ? 'air_quality' : domain === 'flood' ? 'flood' : 'waste');
  }, []);

  const handleShowRouteOnMap = useCallback(() => {
    setActiveLayers((prev) => new Set([...prev, 'waste', 'route']));
    setSelectedLocation('all');
    setActiveView('map');
    flashToast(
      wastePlan.stops.length >= 2
        ? `Showing AMA waste route (${wastePlan.roundTripKm.toFixed(1)} km)`
        : 'Showing waste bins on 3D map',
    );
  }, [flashToast, wastePlan.roundTripKm, wastePlan.stops.length]);

  const handleReportsLoaded = useCallback((pins: MapReportPin[]) => {
    setReportPins(pins);
    if (pins.length > 0) {
      setActiveLayers((prev) => new Set([...prev, 'reports']));
    }
  }, []);

  const handleSelectLocation = useCallback((loc: SelectedLocation) => {
    setSelectedLocation(loc);
    if (loc === 'all') flashToast('Showing All Accra');
  }, [flashToast]);

  const handleToggleTheme = useCallback(() => {
    setThemePref((prev) => {
      const current = resolveTheme(prev, systemDark);
      return current === 'light' ? 'dark' : 'light';
    });
  }, [systemDark]);

  return (
    <div className={`app-shell${sidebarExpanded ? ' sidebar-expanded' : ''}${isMapCentric ? '' : ' editorial-mode'}`}>
      {/* Full-viewport 3D Ghana / Greater Accra WebGL Canvas (stays mounted across views) */}
      <div className={`map-stage${isMapCentric ? '' : ' hidden-behind-editorial'}`}>
        <AccraMap3D
          theme={theme}
          selectedLocation={selectedLocation}
          onSelectLocation={handleSelectLocation}
          live={live}
          activeLayers={activeLayers}
          routeStops={wastePlan.stops}
          reportPins={reportPins}
          showControls={isMapCentric}
          controlsBottomPx={activeView === 'overview' ? 276 : 24}
        />
      </div>

      {/* UI Overlay Layer */}
      <div className="ui-overlay">
        <Sidebar
          active={activeView}
          expanded={sidebarExpanded}
          onToggleExpand={() => setSidebarExpanded((e) => !e)}
          onSelect={setActiveView}
          badges={badges}
          live={live}
          now={now}
        />

        <TopBar
          sidebarExpanded={sidebarExpanded}
          activeView={activeView}
          selectedLocation={selectedLocation}
          onSelectLocation={handleSelectLocation}
          onSelectView={setActiveView}
          weather={weather}
          season={season}
          live={live}
          alertCount={badges.alerts}
          mode={live.mode}
          offline={offline}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          activeLayers={activeLayers}
          onToggleLayer={handleToggleLayer}
          why={why}
        />

        {/* Non-disruptive flood alert banner when viewing another page */}
        {activeView !== 'flood' && openFloodAlerts.length > 0 && (
          <div className={`floating-banner-wrap${sidebarExpanded ? ' shifted' : ''}`}>
            <FloodAlertBanner
              alerts={openFloodAlerts}
              onView={() => setActiveView('flood')}
            />
          </div>
        )}

        {/* API offline notice on map-centric views */}
        {isMapCentric && live.error && (
          <div className={`floating-notice-wrap${sidebarExpanded ? ' shifted' : ''}`}>
            <div className={`alert ${offline ? 'danger' : 'warn'}`} role={offline ? 'alert' : 'status'}>
              <span aria-hidden="true">!</span>
              <div>
                <p className="title">
                  {offline ? 'API unreachable — retrying every 5 s' : 'Live readings arriving over wss://, API unreachable'}
                </p>
                <p className="when">{live.error}</p>
              </div>
            </div>
          </div>
        )}

        {/* OVERVIEW: compact docked KPI ribbon + 3 real domain bottom cards */}
        {activeView === 'overview' && (
          <>
            <FloatingBubbles
              bubbles={bubbles}
              sidebarExpanded={sidebarExpanded}
              onOpenView={setActiveView}
            />
            <section
              className={`bottom-cards-section${sidebarExpanded ? ' shifted' : ''}`}
              aria-label="Live Accra environmental domain cards"
            >
              <AirOverviewCard
                selectedLocation={selectedLocation}
                live={live}
                now={now}
                onOpenAir={() => setActiveView('air_quality')}
                onSelectLocation={handleSelectLocation}
              />
              <FloodOverviewCard
                selectedLocation={selectedLocation}
                live={live}
                alerts={alerts.open}
                weather={weather}
                now={now}
                onOpenFlood={() => setActiveView('flood')}
                onSelectLocation={handleSelectLocation}
              />
              <WasteOverviewCard
                selectedLocation={selectedLocation}
                live={live}
                now={now}
                onOpenWaste={() => setActiveView('waste')}
                onSelectLocation={handleSelectLocation}
              />
            </section>
          </>
        )}

        {/* DETAIL & OPERATIONS WORKSPACES (#3–#10) */}
        {!isMapCentric && (
          <main ref={workspaceRef} className={`workspace-stage editorial-stage${sidebarExpanded ? ' shifted' : ''}`}>
            <div className="ghana-silhouette-bg" aria-hidden="true">
              <img src="/ghana-silhouette.png" alt="" />
            </div>
            {activeView === 'air_quality' && (
              <AirQualityPage
                live={live}
                now={now}
                selectedLocation={selectedLocation}
                onSelectLocation={handleSelectLocation}
                weather={weather}
                onFocusLocation={handleFocusLocation}
                acknowledgedIds={acknowledgedIds}
                onToggleAcknowledge={handleToggleAcknowledge}
                onAcknowledgeMany={handleAcknowledgeMany}
              />
            )}
            {activeView === 'flood' && (
              <FloodPage
                live={live}
                alerts={alerts}
                weather={weather}
                now={now}
                selectedLocation={selectedLocation}
                onSelectLocation={handleSelectLocation}
                onFocusLocation={handleFocusLocation}
                acknowledgedIds={acknowledgedIds}
                onToggleAcknowledge={handleToggleAcknowledge}
                onAcknowledgeMany={handleAcknowledgeMany}
              />
            )}
            {activeView === 'waste' && (
              <WastePage
                live={live}
                now={now}
                selectedLocation={selectedLocation}
                onSelectLocation={handleSelectLocation}
                onFocusLocation={handleFocusLocation}
                onShowRouteOnMap={handleShowRouteOnMap}
                acknowledgedIds={acknowledgedIds}
                onToggleAcknowledge={handleToggleAcknowledge}
                onAcknowledgeMany={handleAcknowledgeMany}
              />
            )}
            {activeView === 'alerts' && (
              <AlertsPage
                live={live}
                alerts={alerts}
                loading={alertsLoading}
                now={now}
                selectedLocation={selectedLocation}
                onSelectLocation={handleSelectLocation}
                onRefresh={() => void loadAlerts()}
                onFocusLocation={handleFocusLocation}
                onOpenView={setActiveView}
                acknowledgedIds={acknowledgedIds}
                onToggleAcknowledge={handleToggleAcknowledge}
              />
            )}
            {activeView === 'sensors' && (
              <SensorsPage
                live={live}
                now={now}
                selectedLocation={selectedLocation}
                onSelectLocation={handleSelectLocation}
                onFocusLocation={handleFocusLocation}
                onOpenDomain={handleOpenDomain}
              />
            )}
            {activeView === 'flags' && (
              <FlagsPage
                selectedLocation={selectedLocation}
                onSelectLocation={handleSelectLocation}
                onFocusLocation={handleFocusLocation}
                onOpenAlerts={() => setActiveView('alerts')}
              />
            )}
            {activeView === 'reports_sdg' && (
              <ReportsSdgPage
                live={live}
                now={now}
                selectedLocation={selectedLocation}
                onSelectLocation={handleSelectLocation}
              />
            )}
            {activeView === 'citizen_reports' && (
              <CitizenReportsPage
                selectedLocation={selectedLocation}
                onSelectLocation={handleSelectLocation}
                onFocusLocation={handleFocusLocation}
                onReportsLoaded={handleReportsLoaded}
              />
            )}
            {activeView === 'settings' && (
              <SettingsPage
                season={season}
                onSeasonSaved={(s) => {
                  evaluateSeasonPriority(s);
                  flashToast(`Season updated to ${SEASON_NAMES[s]}`);
                }}
                themePref={themePref}
                onChangeThemePref={setThemePref}
                selectedLocation={selectedLocation}
                onSelectLocation={handleSelectLocation}
                live={live}
              />
            )}
          </main>
        )}
      </div>

      {toast && (
        <div className="toast-box show" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
