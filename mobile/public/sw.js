// Keeps the app shell so the app opens without a network (#24). Readings are not cached here:
// the app saves the last readings itself and labels them with their time.
const CACHE = 'smartcity-shell-v2';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg'];

/**
 * Saves the page, and the scripts and styles it names, so one visit is enough to open the app offline (#43).
 * Their file names change on every build, so they are read from the page instead of listed here.
 */
async function saveShell() {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL);
  const page = await cache.match('./index.html');
  const html = await page.text();
  const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
  await cache.addAll(assets);
}

self.addEventListener('install', (e) => {
  e.waitUntil(saveShell());
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // API calls go straight to the network
  if (e.request.mode === 'navigate') {
    // the page: try the network, fall back to the saved copy
    e.respondWith(fetch(e.request).catch(() => caches.match('./index.html')));
    return;
  }
  // scripts, styles, icons: saved copy first (file names change on every build), then the network
  e.respondWith(
    caches.match(e.request).then(
      (hit) =>
        hit ||
        fetch(e.request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        }),
    ),
  );
});
