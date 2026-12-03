import { useState } from 'react';

export type LocationState =
  | { status: 'idle' }
  | { status: 'locating' }
  | { status: 'found'; lat: number; lon: number; accuracyM: number }
  | { status: 'failed'; message: string };

/**
 * Asks the phone for its location only when `locate()` is called (the resident taps the button),
 * once, for one report. Nothing is tracked or kept.
 */
export function useLocation(): [LocationState, () => void, () => void] {
  const [state, setState] = useState<LocationState>({ status: 'idle' });

  function locate() {
    if (!('geolocation' in navigator)) {
      setState({ status: 'failed', message: "This phone can't share its location." });
      return;
    }
    setState({ status: 'locating' });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        setState({
          status: 'found',
          lat: round(coords.latitude),
          lon: round(coords.longitude),
          accuracyM: Math.round(coords.accuracy),
        }),
      (error) => setState({ status: 'failed', message: messageFor(error) }),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 },
    );
  }

  return [state, locate, () => setState({ status: 'idle' })];
}

/** 4 decimal places is about 11 m: enough to find a blocked drain, no finer than needed. */
function round(degrees: number): number {
  return Math.round(degrees * 10_000) / 10_000;
}

function messageFor(error: GeolocationPositionError): string {
  if (error.code === error.PERMISSION_DENIED) {
    return 'Location is off for this app. You can send your neighbourhood instead.';
  }
  if (error.code === error.TIMEOUT) {
    return 'Finding your location took too long. Try again outside, or send your neighbourhood instead.';
  }
  return "The phone couldn't find its location. You can send your neighbourhood instead.";
}
