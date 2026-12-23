const V = 'omda-v8';
const FILES = ['./', 's0.css?v=8', 's1.css?v=8', 's2.css?v=8', 's3.css?v=8', 's4.css?v=8', 's5.css?v=8', 's6.css?v=8', 's7.css?v=8', 's8.css?v=8',
  'a1.js?v=8', 'a2.js?v=8', 'a3.js?v=8', 'a4.js?v=8', 'a5.js?v=8', 'a5b.js?v=8', 'a6.js?v=8', 'a7.js?v=8', 'a8.js?v=8', 'a9.js?v=8', 'a10.js?v=8', 'a11.js?v=8',
  'manifest.webmanifest', 'icon.svg', 'fonts/cairo-arabic.woff2', 'fonts/cairo-latin.woff2'];
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(V).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => {})))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // catalog + page: always try the network first, fall back to the last good copy
  e.respondWith(
    fetch(req, req.mode === 'navigate' ? { cache: 'reload' } : undefined)
      .then((r) => {
        if (r && r.ok) { const c = r.clone(); caches.open(V).then((x) => x.put(req, c)).catch(() => {}); }
        return r;
      })
      .catch(() => caches.match(req).then((m) => m || caches.match('./')))
  );
});
