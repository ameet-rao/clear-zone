// Keeps the whole game available offline. Raise the number when any file changes.
const CACHE = 'clear-zone-1';
const FILES = ['./', 'index.html', 'css/fonts.css', 'css/app.css', 'js/engine.js', 'js/sprites.js', 'js/audio.js', 'js/plate.js', 'js/app.js', 'data/content.json', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('clear-zone-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request))); });
