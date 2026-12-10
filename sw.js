const V = 'omda-v7';
const FILES = ['./', 's0.css', 's1.css', 's2.css', 's3.css', 's4.css', 's5.css', 's6.css', 's7.css', 's8.css',
  'a1.js', 'a2.js', 'a3.js', 'a4.js', 'a5.js', 'a5b.js', 'a6.js', 'a7.js', 'a8.js', 'a9.js', 'a10.js',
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
