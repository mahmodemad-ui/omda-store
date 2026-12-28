const V = 'omda-v13';
const SHELL = './';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'offline.js',
  's0.css?v=11', 's1.css?v=11', 's2.css?v=11', 's3.css?v=11',
  'a1.js?v=10', 'a2.js?v=10', 'a3.js?v=10', 'a4.js?v=10', 'a5.js?v=10',
  'a6.js?v=10', 'a7.js?v=10', 'a8.js?v=10', 'a9.js?v=10',
  'icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png',
  'apple-touch-icon.png', 'favicon.ico',
  'fonts/cairo-arabic.woff2', 'fonts/cairo-latin.woff2'];

function noNet() {
  return new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<body style="font-family:system-ui,Tahoma,Arial;background:#071129;color:#fff;text-align:center;padding:40px 20px">' +
    '<h1 style="font-size:22px">مفيش نت</h1>' +
    '<p style="opacity:.8">افتح الصفحة تاني لما النت يرجع.</p></body></html>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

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

  // pages: network first, then the last good copy of the same page
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'reload' })
        .then((r) => {
          if (r && r.ok) { const c = r.clone(); caches.open(V).then((x) => x.put(req, c)).catch(() => {}); }
          return r;
        })
        .catch(() => {
          const p = url.pathname;
          const isAdmin = p === '/admin' || p === '/admin/' || p === '/admin.html';
          return caches.match(req).then((m) => {
            if (m) return m;
            if (isAdmin) {
              // لوحة الإدارة بتفتح من الكاش بتاعها هي، مش من صفحة المتجر
              return caches.match('/admin')
                .then((a) => a || caches.match('/admin.html'))
                .then((a) => a || noNet());
            }
            return caches.match('index.html')
              .then((h) => h || caches.match(SHELL))
              .then((h) => h || noNet());
          });
        })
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
