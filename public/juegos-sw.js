const CACHE_VERSION = 'xiviot-juegos-v1';
const FONT_CACHE = 'xiviot-juegos-fonts-v1';

const INJECTED_ASSETS = /* __PRECACHE_MANIFEST__ */ [];

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './data/palabras.txt',
  './pwa-192x192.png',
  './pwa-512x512.png',
  './pwa-maskable-512x512.png',
  './apple-touch-icon.png',
  './favicon.png',
  './assets/aistudio/Gemini_Generated_Image_8g05qu8g05qu8g05_08895fc2.jpg'
];

const PRECACHE_URLS = Array.from(new Set([...CORE_ASSETS, ...INJECTED_ASSETS]));
const SCOPE_PATH = new URL(self.registration.scope).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          try {
            const response = await fetch(url, { cache: 'reload' });
            if (response && response.ok) {
              await cache.put(url, response);
            }
          } catch {
            // Ignore missing dev-only URLs during install
          }
        })
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith('xiviot-juegos-') &&
              key !== CACHE_VERSION &&
              key !== FONT_CACHE
          )
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Cache Google Fonts for offline typography
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const networkResponse = await fetch(request);
          if (networkResponse && (networkResponse.ok || networkResponse.type === 'opaque')) {
            cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          return new Response('', { status: 504, statusText: 'Offline' });
        }
      })
    );
    return;
  }

  // Only handle same-origin requests within this sub-app scope
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(SCOPE_PATH)) return;

  // Never cache Vite dev modules, API endpoints, or WebSocket upgrades
  if (
    url.pathname.includes('/api/') ||
    url.pathname.includes('/ws') ||
    url.pathname.includes('/src/') ||
    url.pathname.includes('/@vite') ||
    url.pathname.includes('/@react-refresh') ||
    url.pathname.includes('/node_modules/')
  ) {
    return;
  }

  // Navigation requests scoped strictly to this sub-app
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResp) => {
          if (networkResp && networkResp.ok) {
            const copy = networkResp.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(request, copy));
          }
          return networkResp;
        })
        .catch(async () => {
          const cached =
            (await caches.match(request)) ||
            (await caches.match('./index.html')) ||
            (await caches.match('./'));
          return cached || new Response('Sin conexión', { status: 503 });
        })
    );
    return;
  }

  // Static assets & dictionary: cache-first, then network & store
  event.respondWith(
    caches.match(request).then(async (cached) => {
      if (cached) return cached;
      try {
        const networkResp = await fetch(request);
        if (networkResp && networkResp.ok) {
          const cache = await caches.open(CACHE_VERSION);
          cache.put(request, networkResp.clone());
        }
        return networkResp;
      } catch {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })
  );
});
