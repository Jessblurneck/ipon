/*
 * IPON offline service worker (web / home-screen app only; never registered in the
 * Capacitor native shells). Hand-written, no build step.
 *
 * - Precaches the app shell on install.
 * - Same-origin GET requests: cache first, network fallback; successful responses
 *   (including the hashed assets/* files) are cached at runtime.
 * - Navigations: network first so a new deploy shows up, cached index.html offline.
 * - Old caches are deleted on activate; skipWaiting + clients.claim let a new
 *   version take over on the next open.
 *
 * All URLs are resolved against the worker's own location, so it works when the
 * site is hosted under a sub-path (for example /ipon-app/).
 *
 * The BUILD line below is replaced at build time (vite.config.ts, "ipon-sw-precache")
 * with a version hash and the full list of built files, so every deploy changes this
 * file, gets a fresh cache and precaches every chunk, font and image.
 */
const BUILD = { version: 'dev', files: [] };
const CACHE = `ipon-${BUILD.version}`;
const BASE = new URL('./', self.location.href);
const INDEX_URL = new URL('index.html', BASE).href;

const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'apple-touch-icon.png',
  'favicon-16.png',
  'favicon-32.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  ...BUILD.files,
].map((p) => new URL(p, BASE).href);

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // One failed file must not block the install; it is fetched and cached on first use.
      await Promise.all(SHELL.map((u) => cache.add(new Request(u, { cache: 'reload' })).catch(() => undefined)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('ipon-') && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

function cacheable(res) {
  return res && res.ok && res.type === 'basic';
}

async function handleNavigation(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    // Only the app's own page is kept as the offline index; other pages on the site (such as
    // font-preview.html) must never replace it.
    const path = new URL(request.url).pathname;
    const isApp = path === new URL(BASE.href).pathname || path === new URL(INDEX_URL).pathname;
    if (isApp && cacheable(res)) cache.put(INDEX_URL, res.clone());
    return res;
  } catch {
    return (await cache.match(INDEX_URL)) || (await cache.match(BASE.href)) || Response.error();
  }
}

async function handleAsset(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (cacheable(res)) cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.href.startsWith(BASE.href)) return;
  // Never cache the large Android download.
  if (url.pathname.endsWith('.apk')) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }
  event.respondWith(handleAsset(request));
});
