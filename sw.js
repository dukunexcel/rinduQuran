const CACHE_NAME = 'fun-tahfidh-v11';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/css/theme.css',
  './assets/css/layout.css',
  './assets/css/modes.css',
  './js/utils.js',
  './js/storage.js',
  './js/data-loader.js',
  './js/offline-manager.js',
  './js/audio-voice.js',
  './js/mode-baca.js',
  './js/mode-games.js',
  './js/app.js',
  './data/master-index.json',
  './data/page-labels.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const urlStr = req.url || '';
  if (urlStr.includes('verses.quran.com')) return;

  const parsedUrl = new URL(urlStr);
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
