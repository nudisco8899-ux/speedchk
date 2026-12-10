const CACHE_NAME = 'speedchk-v2';
const NETWORK_TIMEOUT_MS = 3000;

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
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
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function matchCachedResponse(request) {
  return caches.match(request).then((cached) => {
    if (cached) {
      return cached;
    }
    if (request.mode === 'navigate') {
      return caches.match('./index.html');
    }
    return null;
  });
}

function networkFirstWithTimeout(request) {
  return new Promise((resolve) => {
    let settled = false;
    let timerId = null;

    const clearTimer = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    };

    const finish = (response) => {
      if (settled) return;
      settled = true;
      clearTimer();
      resolve(response);
    };

    const offlineResponse = () =>
      new Response('', { status: 503, statusText: 'Offline' });

    timerId = setTimeout(() => {
      timerId = null;
      matchCachedResponse(request)
        .then((cached) => {
          if (cached) {
            finish(cached);
          }
        })
        .catch(() => {});
    }, NETWORK_TIMEOUT_MS);

    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = settled ? response : response.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, copy))
            .catch(() => {});
        }
        finish(response);
      })
      .catch(() => {
        if (settled) return;
        clearTimer();
        matchCachedResponse(request)
          .then((cached) => {
            finish(cached || offlineResponse());
          })
          .catch(() => {
            finish(offlineResponse());
          });
      });
  });
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(networkFirstWithTimeout(event.request));
});
