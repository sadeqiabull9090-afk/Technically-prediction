// App-Dateien offline verfügbar; Netz zuerst, damit Updates sofort ankommen. Spieldaten werden nie gecacht.
const C = 'tor-radar-15', F = ['./', 'index.html', 'engine.js', 'data.js', 'systems.js', 'model.js', 'sim.js', 'world.js', 'app.js', 'icon.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request)));
});
