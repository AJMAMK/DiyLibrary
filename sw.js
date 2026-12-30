/* DiyLibrary service worker: opens fast and still starts without internet.
   It keeps only the program files. Your books are kept by the app itself, on this device and in your account. */
const V = 'diylibrary-v4';
const IMG = 'diylibrary-covers';
const SHELL = ['./index.html', './app.html', './windows.webmanifest', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
// needed to open without internet, fetched once when the app is installed
const LIBS = ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js', 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js'];
const CDN = /(^|\.)(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)$/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.all([
    ...SHELL.map(u => fetch(new Request(u, { cache: 'reload' })).then(res => { if (res.ok) return c.put(u, res); }).catch(() => {})),
    ...LIBS.map(u => fetch(u, { mode: 'no-cors' }).then(res => c.put(u, res)).catch(() => {}))
  ])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== V && k !== IMG).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// a tap on “Your library is backed up” brings the app to the front
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(w => w.length ? w[0].focus() : self.clients.openWindow('./index.html')));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // the app itself: newest version when online, saved copy when offline
    e.respondWith(fetch(req.mode === 'navigate' ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(V).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match(url.pathname.endsWith('/app.html') ? './app.html' : './index.html'))));
    return;
  }
  if (CDN.test(url.hostname)) {
    // libraries and fonts: use the saved copy, refresh it in the background
    e.respondWith(caches.open(V).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    })));
  }
  if (req.destination === 'image') {
    // book covers: keep a copy so they show offline too
    e.respondWith(caches.open(IMG).then(c => c.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit))));
    return;
  }
  // everything else (your account) always goes to the internet
});
