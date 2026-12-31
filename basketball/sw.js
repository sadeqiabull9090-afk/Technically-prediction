// App-Dateien offline verfügbar; Netz zuerst. Eigener Bereich und eigener Cache, getrennt von der Fußball-App im Hauptordner.
const C = 'korb-radar-app-27', F = ['./', 'index.html', 'weights.js', 'engine.js', 'scan.js', 'hydra.js', 'hydra-worker.js', 'systeme.js', 'lern.json', 'world.js', 'data.js', 'app.js', 'icon.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('korb-radar-app-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  // Texterkennung ändert sich nie: aus dem Cache, sonst einmal laden
  if (e.request.url.includes('/ocr/')) { e.respondWith(caches.open('korb-radar-ocr-1').then(async c => await c.match(e.request) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))); return; }
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.open(C).then(c => c.match(e.request)).then(r => r || Response.error())));
});
