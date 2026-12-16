/**
 * AcadVault — service worker: makes the app open offline.
 * Bump VERSION whenever you change any app file so phones get the update.
 */
const VERSION = 'acadvault-v1';
const SHELL = [
    './', 'index.html', 'manifest.webmanifest', 'css/app.css',
    'js/app.js', 'js/config.js', 'js/db.js', 'js/drive.js', 'js/forms.js', 'js/model.js', 'js/seed.js', 'js/ui.js', 'js/views.js', 'js/course.js',
    'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
    const url = new URL(e.request.url);
    if (e.request.method !== 'GET') return;
    // Google sign-in / Drive calls always go to the network
    if (/googleapis\.com|accounts\.google\.com|gstatic\.com\/_/.test(url.host)) return;
    if (url.origin === location.origin) {
        // App files: answer from cache instantly, refresh in the background
        e.respondWith(caches.open(VERSION).then(async (cache) => {
            const cached = await cache.match(e.request, { ignoreSearch: true });
            const network = fetch(e.request).then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => cached);
            return cached || network;
        }));
    } else if (/fonts\.(googleapis|gstatic)\.com/.test(url.host)) {
        e.respondWith(caches.open(VERSION + '-fonts').then(async (cache) => {
            const cached = await cache.match(e.request);
            if (cached) return cached;
            const res = await fetch(e.request);
            if (res.ok) cache.put(e.request, res.clone());
            return res;
        }).catch(() => fetch(e.request)));
    }
});
