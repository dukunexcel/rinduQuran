const CACHE_NAME = 'fun-tahfidh-v14';
const OFFLINE_CACHE_NAME = 'fun-tahfidh-offline-v1';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './assets/css/theme.css',
  './assets/css/layout.css',
  './assets/css/modes.css',
  './assets/css/ornamental_mosque_frame.svg',
  './assets/img/icon-alfurqon.png',
  './assets/img/icon-dukun-apps.png',
  './js/utils.js',
  './js/storage.js',
  './js/data-loader.js',
  './js/offline-manager.js',
  './js/audio-voice.js',
  './js/mode-baca.js',
  './js/mode-games.js',
  './js/pwa-install.js',
  './js/app.js',
  './data/master-index.json',
  './data/page-labels.json',
  './data/qaris.json',
  './data/bonus-menu.json',
  './data/info-updates.json',
  './data/doa-khotmil-quran.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        CORE_ASSETS.map((asset) => cache.add(asset).catch(() => null))
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== OFFLINE_CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const urlStr = req.url || '';
  if (urlStr.includes('verses.quran.com')) return;

  let parsedUrl;
  try {
    parsedUrl = new URL(urlStr);
  } catch (e) {
    return;
  }
  if (!parsedUrl.protocol.startsWith('http')) return;

  const isSameOrigin = parsedUrl.origin === self.location.origin;

  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (isSameOrigin && networkRes && networkRes.ok) {
          const resClone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
        }
        return networkRes;
      })
      .catch(async () => {
        const exactMatch = await caches.match(req);
        if (exactMatch) return exactMatch;

        const ignoredSearchMatch = await caches.match(req, { ignoreSearch: true });
        if (ignoredSearchMatch) return ignoredSearchMatch;

        if (req.mode === 'navigate') {
          return (
            (await caches.match('./index.html', { ignoreSearch: true })) ||
            Response.error()
          );
        }
        return Response.error();
      })
  );
});
