/* MuseIntelligence ICD203 Service Worker — Cache-first app shell, network-first data, cache-on-open markdowns.
 * No background sync, no push notifications, no background execution.
 */
const SHELL_CACHE = 'museintelligence-shell-96261a4b27';
const DOCS_CACHE = 'museintelligence-docs-v1';
const DATA_CACHE = 'museintelligence-data-v1';
const ACTIVE_CACHES = [SHELL_CACHE, DOCS_CACHE, DATA_CACHE];

const SHELL_ASSETS = [
  '/museintelligence-app/veritas-home-xi.webp',
  '/museintelligence-app/',
  '/museintelligence-app/index.html',
  '/museintelligence-app/manifest.json',
  '/museintelligence-app/offline.html',
  '/museintelligence-app/icon.svg',
  '/museintelligence-app/pwa-192x192.png',
  '/museintelligence-app/pwa-512x512.png',
  '/museintelligence-app/pwa-maskable-192x192.png',
  '/museintelligence-app/pwa-maskable-512x512.png',
  '/museintelligence-app/apple-touch-icon.png',
  '/museintelligence-app/data/library-index.json',
  '/museintelligence-app/assets/veritas-4074001064.css',
  '/museintelligence-app/assets/veritas-2f19282435.js',
  // (FIX 2026-12-06, error #4: replaced at build time by
  // scripts/generate-sw-precache.mjs with the hashed Vite output bundles
  // '/museintelligence-app/assets/index-*.js' and '*.css', so a first-visit
  // offline launch does not go blank. This file is the source template;
  // only dist/sw.js carries the generated list.)
];

self.addEventListener('install', (event) => {
  // FIX 2026-12-06 (error #9): skipWaiting chained inside waitUntil so it
  // cannot race precaching.
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS.map(url=>new Request(url,{cache:'reload'}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  // FIX 2026-12-06 (error #9): clients.claim chained inside waitUntil so it
  // cannot race old-cache cleanup.
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => (key === 'museintelligence-v1' || key.startsWith('museintelligence-shell-')) && !ACTIVE_CACHES.includes(key))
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

function isStaticShellAsset(url) {
  if (url.origin !== self.location.origin) return false;
  return (
    url.pathname.startsWith('/museintelligence-app/assets/') ||
    url.pathname === '/museintelligence-app/manifest.json' ||
    url.pathname === '/museintelligence-app/icon.svg' ||
    url.pathname === '/museintelligence-app/data/library-index.json' ||
    url.pathname.endsWith('.png') || url.pathname.endsWith('.webp') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.woff2')
  );
}

// FIX 2026-12-06 (error #9): app data JSON files (e.g. a future Live Feed
// snapshot at /museintelligence-app/data/live-feed.json) get a network-first
// DATA_CACHE route. library-index.json is excluded — it stays on the
// shell/cache-first path above (branch 3).
function isAppDataJson(url) {
  if (url.origin !== self.location.origin) return false;
  return (
    url.pathname.startsWith('/museintelligence-app/data/') &&
    url.pathname.endsWith('.json') &&
    url.pathname !== '/museintelligence-app/data/library-index.json'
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
  // FIX 2026-12-02: GitHub Pages returns 404 for SPA routes (e.g.
  // /library/doc?id=…) because no such file exists. When the network
  // responds 404 for a same-origin navigation under /museintelligence-app/,
  // serve the cached app shell (index.html) instead so the SPA router can
  // render the route — do NOT return GitHub's 404 page to the user.
  if (request.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        try {
          const networkResp = await fetch(request);
          if (networkResp.ok && networkResp.headers.get("content-type")?.includes("text/html") && !url.pathname.includes("/prompt-window/")) {
            const cache = await caches.open(SHELL_CACHE);
            // FIX 2026-12-06 (error #9): await the write so a failed put
            // surfaces instead of racing the response.
            await cache.put('/museintelligence-app/', networkResp.clone());
            return networkResp;
          }
          // 404 (or other non-OK) on an in-app route: fall through to the
          // cached shell below instead of showing GitHub's 404 page.
          if (
            networkResp.status === 404 &&
            url.pathname.startsWith('/museintelligence-app/')
          ) {
            const shell =
              (await caches.match('/museintelligence-app/index.html')) ||
              (await caches.match('/museintelligence-app/'));
            if (shell) return shell;
          }
          return networkResp;
        } catch (_err) {
          const shell =
            (await caches.match('/museintelligence-app/')) ||
            (await caches.match('/museintelligence-app/index.html')) ||
            (await caches.match('/museintelligence-app/offline.html'));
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

  // 2b. App data JSON (e.g. a future Live Feed snapshot): network-first
  // via DATA_CACHE, falling back to the cached copy, else a 503 JSON.
  // Must sit before the static-asset branch; library-index.json is excluded
  // by isAppDataJson and still matches the shell path in branch 3.
  // PORT 2026-12-07 (from AI Studio branch 2.5): store network responses
  // with X-Muse-Cached-At / X-Muse-From-Cache 'false' headers and return
  // cache fallbacks with X-Muse-From-Cache 'true', so the Live Feed can
  // label a cached feed with its cached timestamp.
  if (isAppDataJson(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(DATA_CACHE);
        try {
          const networkResp = await fetch(request);
          if (networkResp.ok && networkResp.headers.get("content-type")?.includes("text/html") && !url.pathname.includes("/prompt-window/")) {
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
            return networkResp;
          }
          const cached = await cache.match(request);
          if (cached) {
            const cachedBody = await cached.text();
            const cachedHeaders = new Headers(cached.headers);
            cachedHeaders.set('X-Muse-From-Cache', 'true');
            return new Response(cachedBody, {
              status: 200,
              headers: cachedHeaders,
            });
          }
          return networkResp;
        } catch (_err) {
          const cached = await cache.match(request);
          if (cached) {
            const cachedBody = await cached.text();
            const cachedHeaders = new Headers(cached.headers);
            cachedHeaders.set('X-Muse-From-Cache', 'true');
            return new Response(cachedBody, {
              status: 200,
              headers: cachedHeaders,
            });
          }
          return new Response(
            JSON.stringify({ error: 'Offline and no cached copy of this data file yet.' }),
            { status: 503, headers: { 'Content-Type': 'application/json' } }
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
