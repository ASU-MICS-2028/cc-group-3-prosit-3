/**
 * Registers public/sw.js, which keeps the app shell so the app opens without a network.
 * Only in a production build: in `npm run dev` it would serve stale files.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // The app still works without it; it just can't open offline.
    });
  });
}
