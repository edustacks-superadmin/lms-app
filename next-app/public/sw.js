// Pass-through Service Worker for Next.js web application
self.addEventListener('install', (event) => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

// Allow all fetch requests to pass through directly to network
self.addEventListener('fetch', (event) => {
    // Pass-through without interception
    return;
});
