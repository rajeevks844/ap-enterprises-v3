const CACHE_NAME = 'ap-enterprises-v37';
const API_CACHE_NAME = 'ap-enterprises-api-v36';
const OFFLINE_URL = '/offline.html';

const APP_SHELL = [
  '/',
  '/index.html',
  '/rma.html',
  '/app.html',
  '/ip-tool-mobile.html',
  '/offline.html',
  '/clients-details.html',
  '/clients-group.html',
  '/live-dashboard.html',
  '/employees.html',
  '/accounts.html',
  '/ip-scanner.html',
  '/setup.html',
  '/features-guide.html',
  '/glass-ui.css?v=20261231v36',
  '/arc-theme.css?v=20261231v36',
  '/admin-pages.css?v=20261231v36',
  '/auth.js?v=20261231v36',
  '/site-data.js?v=20261231v36',
  '/tech-fx.js?v=20261231v36',
  '/scroll-fx.js?v=20261231v36',
  '/page-common.js?v=20261231v36',
  '/quick-nav.js?v=20261231v36',
  '/festive-fx.js?v=20261231v36',
  '/pwa-install.js?v=20261231v36',
  '/transitions.css?v=20270101t1',
  '/transitions.js?v=20270101t1',
  '/scanner.js',
  '/manifest.webmanifest',
  '/assets/ap-logo.png',
  '/assets/lan-tool-logo.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png'
];

// Only safe, read-only public API endpoints may be cached for offline viewing
const SAFE_PUBLIC_APIS = new Set([
  '/api/site',
  '/api/ui-prefs',
  '/api/public/rma-pulse'
]);

async function precacheBestEffort(cache, urls) {
  let okCount = 0;
  await Promise.all(
    urls.map(async (u) => {
      try {
        const res = await fetch(u, { cache: 'reload' });
        if (res && res.ok) {
          await cache.put(u, res);
          okCount++;
        }
      } catch {}
    })
  );
  return okCount;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => precacheBestEffort(cache, APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== API_CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  const replyPort = event.ports && event.ports[0];

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'PRECACHE_ALL') {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const count = await precacheBestEffort(cache, APP_SHELL);
        const apiCache = await caches.open(API_CACHE_NAME);
        await precacheBestEffort(apiCache, Array.from(SAFE_PUBLIC_APIS));
        if (replyPort) replyPort.postMessage({ ok: true, count, total: APP_SHELL.length, cacheName: CACHE_NAME });
      })()
    );
    return;
  }

  if (data.type === 'GET_CACHE_STATS') {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const apiCache = await caches.open(API_CACHE_NAME);
        const appKeys = await cache.keys();
        const apiKeys = await apiCache.keys();
        if (replyPort) replyPort.postMessage({ ok: true, count: appKeys.length, apiCount: apiKeys.length, total: APP_SHELL.length, cacheName: CACHE_NAME });
      })()
    );
    return;
  }

  if (data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      (async () => {
        await caches.delete(CACHE_NAME);
        await caches.delete(API_CACHE_NAME);
        const cache = await caches.open(CACHE_NAME);
        const count = await precacheBestEffort(cache, APP_SHELL);
        if (replyPort) replyPort.postMessage({ ok: true, count, total: APP_SHELL.length, cacheName: CACHE_NAME });
      })()
    );
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache private/auth/admin/mutation APIs or metrics
  if (url.pathname.startsWith('/api/') || url.pathname === '/metrics') {
    if (SAFE_PUBLIC_APIS.has(url.pathname)) {
      event.respondWith(
        fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(API_CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => caches.match(req))
      );
    }
    return;
  }

  // Network-first for HTML pages so online updates show immediately; falls back to cached page -> /offline.html
  if (req.mode === 'navigate' || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true })
            .then((m) => m || caches.match(OFFLINE_URL) || caches.match('/index.html'))
        )
    );
    return;
  }

  // Stale-while-revalidate for JS, CSS, icons, images, and manifest (instant offline + fresh online!)
  event.respondWith(
    caches.match(req).then((cached) => {
      const netFetch = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached || undefined);
      return cached || netFetch;
    })
  );
});
