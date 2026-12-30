const CACHE_NAME = 'peta-ayat-mirip-v19';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './data/index.json'
];
const JUZ_FILES = [
  "./data/juz_01.json",
  "./data/juz_02.json",
  "./data/juz_03.json",
  "./data/juz_04.json",
  "./data/juz_05.json",
  "./data/juz_06.json",
  "./data/juz_07.json",
  "./data/juz_08.json",
  "./data/juz_09.json",
  "./data/juz_10.json",
  "./data/juz_11.json",
  "./data/juz_12.json",
  "./data/juz_13.json",
  "./data/juz_14.json",
  "./data/juz_15.json",
  "./data/juz_16.json",
  "./data/juz_17.json",
  "./data/juz_18.json",
  "./data/juz_19.json",
  "./data/juz_20.json",
  "./data/juz_21.json",
  "./data/juz_22.json",
  "./data/juz_23.json",
  "./data/juz_24.json",
  "./data/juz_25.json",
  "./data/juz_26.json",
  "./data/juz_27.json",
  "./data/juz_28.json",
  "./data/juz_29.json",
  "./data/juz_30.json"
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_ASSETS);
    // Cache all 30 juz JSON files in the background without blocking install if one fails
    await Promise.allSettled(JUZ_FILES.map((url) => cache.add(url)));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // Cache-first for same-origin app shell, icons, and data/*.json
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const networkFetch = fetch(event.request).then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
          }
          return res;
        }).catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  // Cache-first for api.alquran.cloud responses so loaded surahs stay available offline
  if ((url.hostname === 'api.alquran.cloud' || url.hostname === 'api.quran.com')) {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request).then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return res;
      }))
    );
  }
});
