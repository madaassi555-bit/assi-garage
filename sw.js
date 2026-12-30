// Lets the website open without internet after the first visit. Not used inside the Android app.
// Everything is saved on the first visit. Afterwards: newest file from the network, saved copy when offline.
// Every new website file must be added to FILES.
const CACHE = 'app';
const FILES = ['./', 'style.css', 'manifest.json', 'icons/icon-180.png', 'icons/icon-192.png',
  ...['app', 'bulbs', 'car', 'check', 'clips', 'code', 'codes', 'connect', 'en', 'find', 'gemini', 'home', 'lang', 'live', 'native', 'obd', 'parts', 'serial', 'shop', 'sim', 'ui', 'voice'].map((n) => `js/${n}.js`),
  ...['tree', 'tree2', 'rivet', 'push', 'door', 'twohead', 'mushroom', 'arrow', 'quarter', 'molding', 'grommet', 'metal', 'unut', 'starnut', 'pipe', 'wire', 'rod'].map((n) => `img/clips/${n}.webp`),
  ...['name', 'car', 'batteries', 'belts', 'clips', 'compressor', 'cooling', 'filter', 'gas', 'lamps', 'led', 'oil', 'radiator', 'scanner', 'wiper'].map((n) => `img/${n}.svg`)];
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(request);
      if (res.ok) e.waitUntil(cache.put(request, res.clone()));
      return res;
    } catch (err) {
      const saved = await cache.match(request, { ignoreSearch: true });
      if (saved) return saved;
      throw err;
    }
  })());
});
