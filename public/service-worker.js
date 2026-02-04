// Bump cache name to force clients to pick up latest UI changes
const CACHE_NAME = 'brain-v4';
const urlsToCache = [
  '/favicon.png',
  '/social-banner.png'
];

self.addEventListener('install', (event) => {
  // Force the waiting service worker to become the active service worker
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(urlsToCache))
  );
});

self.addEventListener('fetch', (event) => {
  // Never cache or transform API / Edge Function traffic
  // (avoid issues with streamed request bodies and CORS in some browsers)
  if (event.request.url.includes('supabase.co/')) {
    // For non-GET requests, always clone to avoid "body stream already used" edge cases
    const req = event.request.method === 'GET' ? event.request : event.request.clone();
    event.respondWith(fetch(req));
    return;
  }

  // Network-first strategy for HTML, JS, JSON, and CSS to avoid stale content
  if (
    event.request.url.includes('.html') ||
    event.request.url.includes('.js') || 
    event.request.url.includes('.json') ||
    event.request.url.includes('.css') ||
    event.request.method !== 'GET'
  ) {
    const req = event.request.method === 'GET' ? event.request : event.request.clone();
    event.respondWith(fetch(req));
    return;
  }
  
  // Cache-first strategy only for static assets
  event.respondWith(
    caches.match(event.request)
      .then((response) => response || fetch(event.request))
  );
});

self.addEventListener('activate', (event) => {
  // Take control of all clients immediately
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== CACHE_NAME) {
              return caches.delete(cacheName);
            }
          })
        );
      })
    ])
  );
});