const V = 'omda-v11';
const SHELL = './';
const FILES = ['./', 'index.html', 'manifest.webmanifest',
  's0.css?v=10', 's1.css?v=10', 's2.css?v=10', 's3.css?v=10',
  'a1.js?v=10', 'a2.js?v=10', 'a3.js?v=10', 'a4.js?v=10', 'a5.js?v=10',
  'a6.js?v=10', 'a7.js?v=10', 'a8.js?v=10', 'a9.js?v=10',
  'icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png',
  'apple-touch-icon.png', 'icon.svg',
  'fonts/cairo-arabic.woff2', 'fonts/cairo-latin.woff2'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(V).then((c) =>
    Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => {})))
  ));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((k) => Promise.all(k.filter((x) => x !== V).map((x) => caches.delete(x))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // pages: network first, then the last good copy of the app shell
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'reload' })
        .then((r) => {
          if (r && r.ok) { const c = r.clone(); caches.open(V).then((x) => x.put(req, c)).catch(() => {}); }
          return r;
        })
        .catch(() =>
          caches.match(req)
            .then((m) => m || caches.match('index.html') || caches.match(SHELL))
            .then((m) => m || new Response('<h1>مفيش نت</h1>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
        )
    );
    return;
  }

  // everything else (css, js, images, catalog api): network first, cache as backup
  e.respondWith(
    fetch(req)
      .then((r) => {
        if (r && r.ok) { const c = r.clone(); caches.open(V).then((x) => x.put(req, c)).catch(() => {}); }
        return r;
      })
      .catch(() => caches.match(req))
  );
});
