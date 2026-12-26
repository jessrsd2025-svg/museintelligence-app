/* MuseIntelligence ICD203 Service Worker — Cache-first app shell, network-first data, cache-on-open markdowns.
 * No background sync, no push notifications, no background execution.
 */
const SHELL_CACHE = 'museintelligence-v1';
const DOCS_CACHE = 'museintelligence-docs-v1';
const DATA_CACHE = 'museintelligence-data-v1';
const ACTIVE_CACHES = [SHELL_CACHE, DOCS_CACHE, DATA_CACHE];

const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/offline.html',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-192x192.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/data/library-index.json',
  // __MUSE_PRECACHED_BUNDLES__
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !ACTIVE_CACHES.includes(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isRawGitHubMarkdown(url) {
  return (
    url.hostname === 'raw.githubusercontent.com' &&
    url.pathname.startsWith('/jessrsd2025-svg/') &&
    url.pathname.endsWith('.md')
  );
}

function isDynamicDataJson(url) {
  if (url.origin !== self.location.origin) return false;
  const isDataPath =
    (url.pathname.startsWith('/data/') || url.pathname.startsWith('/museintelligence-app/data/')) &&
    url.pathname.endsWith('.json');
  const isLibraryIndex =
    url.pathname === '/data/library-index.json' ||
    url.pathname === '/museintelligence-app/data/library-index.json';
  return isDataPath && !isLibraryIndex;
}

function isStaticShellAsset(url) {
  if (url.origin !== self.location.origin) return false;
  return (
    url.pathname.startsWith('/assets/') ||
    url.pathname === '/manifest.json' ||
    url.pathname === '/icon.svg' ||
    url.pathname === '/data/library-index.json' ||
    url.pathname === '/museintelligence-app/data/library-index.json' ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.woff2')
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // 1. On-demand markdown documents from pinned GitHub commits: network-first, cache-on-open with timestamp
  if (isRawGitHubMarkdown(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(DOCS_CACHE);
        try {
          const networkResponse = await fetch(request);
          if (networkResponse.ok) {
            const bodyText = await networkResponse.clone().text();
            const cachedAt = new Date().toISOString();
            const headers = new Headers(networkResponse.headers);
            headers.set('X-Muse-Cached-At', cachedAt);
            headers.set('X-Muse-From-Cache', 'false');
            const toStore = new Response(bodyText, {
              status: networkResponse.status,
              statusText: networkResponse.statusText,
              headers,
            });
            await cache.put(request, toStore);
            return networkResponse;
          }
          return networkResponse;
        } catch (_err) {
          const cached = await cache.match(request);
          if (cached) {
            const cachedBody = await cached.text();
            const headers = new Headers(cached.headers);
            headers.set('X-Muse-From-Cache', 'true');
            return new Response(cachedBody, {
              status: 200,
              headers,
            });
          }
          return new Response(
            JSON.stringify({
              error: 'Offline and this document has not been opened yet.',
            }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json' },
            }
          );
        }
      })()
    );
    return;
  }

  // 2. Navigation requests for all 8 pages + Library: network-first, fall back to cached app shell, then /offline.html
  if (request.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        try {
          const networkResp = await fetch(request);
          if (networkResp.ok) {
            const cache = await caches.open(SHELL_CACHE);
            await cache.put('/', networkResp.clone());
          }
          return networkResp;
        } catch (_err) {
          const shell =
            (await caches.match('/')) ||
            (await caches.match('/index.html')) ||
            (await caches.match('/offline.html'));
          if (shell) return shell;
          return new Response('Offline — MuseIntelligence ICD203', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
      })()
    );
    return;
  }

  // 2.5. Dynamic same-origin JSON data (except library-index.json): network-first in DATA_CACHE
  if (isDynamicDataJson(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(DATA_CACHE);
        try {
          const networkResp = await fetch(request);
          if (networkResp.ok) {
            const bodyText = await networkResp.clone().text();
            const cachedAt = new Date().toISOString();
            const headers = new Headers(networkResp.headers);
            headers.set('X-Muse-Cached-At', cachedAt);
            headers.set('X-Muse-From-Cache', 'false');
            await cache.put(
              request,
              new Response(bodyText, {
                status: networkResp.status,
                statusText: networkResp.statusText,
                headers,
              })
            );
          }
          return networkResp;
        } catch (_err) {
          const cached = await cache.match(request);
          if (cached) {
            const cachedBody = await cached.text();
            const headers = new Headers(cached.headers);
            headers.set('X-Muse-From-Cache', 'true');
            return new Response(cachedBody, {
              status: 200,
              headers,
            });
          }
          return new Response(
            JSON.stringify({
              error: 'Offline and this data feed is not cached yet.',
            }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json' },
            }
          );
        }
      })()
    );
    return;
  }

  // 3. Static app shell assets & library index: cache-first with background refresh
  if (isStaticShellAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        const cached = await cache.match(request);
        const fetchPromise = fetch(request)
          .then((resp) => {
            if (resp && resp.ok) {
              cache.put(request, resp.clone());
            }
            return resp;
          })
          .catch(() => undefined);

        if (cached) {
          event.waitUntil(fetchPromise);
          return cached;
        }
        const net = await fetchPromise;
        if (net) return net;
        return new Response('Offline asset unavailable', { status: 503 });
      })()
    );
    return;
  }
});
