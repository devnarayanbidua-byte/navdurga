// Service Worker for Navratri Website
const CACHE_NAME = 'navratri-v1.0.0';
const STATIC_CACHE = 'navratri-static-v1';
const DYNAMIC_CACHE = 'navratri-dynamic-v1';

// Resources to cache immediately
const STATIC_ASSETS = [
    '/',
    '/index.html',
    '/styles.css',
    '/script.js',
    '/manifest.json',
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css',
    'https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@300;400;500;600;700&family=Inter:wght@300;400;500;600;700&display=swap'
];

// External resources to cache for offline use
const EXTERNAL_RESOURCES = [
    'https://pplx-res.cloudinary.com/image/upload/v1755447790/pplx_project_search_images/20a10d08e3200de44b676a4924c01095785f6d67.png',
    'https://pplx-res.cloudinary.com/image/upload/v1755349682/pplx_project_search_images/c31d16a9b9892224e69282263f422882c38b6f4e.png'
];

// Install event - cache static resources
self.addEventListener('install', function(event) {
    event.waitUntil(
        caches.open(STATIC_CACHE)
            .then(function(cache) {
                console.log('Caching static assets');
                return cache.addAll(STATIC_ASSETS);
            })
            .then(function() {
                // Pre-cache important external resources
                return caches.open(DYNAMIC_CACHE)
                    .then(function(cache) {
                        return cache.addAll(EXTERNAL_RESOURCES);
                    });
            })
            .then(function() {
                // Force the waiting service worker to become the active service worker
                return self.skipWaiting();
            })
            .catch(function(error) {
                console.error('Cache installation failed:', error);
            })
    );
});

// Activate event - clean up old caches
self.addEventListener('activate', function(event) {
    event.waitUntil(
        caches.keys()
            .then(function(cacheNames) {
                return Promise.all(
                    cacheNames.map(function(cacheName) {
                        if (cacheName !== STATIC_CACHE && cacheName !== DYNAMIC_CACHE) {
                            console.log('Deleting old cache:', cacheName);
                            return caches.delete(cacheName);
                        }
                    })
                );
            })
            .then(function() {
                // Take control of all pages immediately
                return self.clients.claim();
            })
    );
});

// Fetch event - serve from cache with network fallback
self.addEventListener('fetch', function(event) {
    // Skip non-GET requests
    if (event.request.method !== 'GET') {
        return;
    }

    // Skip requests to different origins (except our CDN)
    const url = new URL(event.request.url);
    if (url.origin !== location.origin && 
        !url.hostname.includes('cloudinary.com') && 
        !url.hostname.includes('googleapis.com') &&
        !url.hostname.includes('gstatic.com')) {
        return;
    }

    event.respondWith(
        caches.match(event.request)
            .then(function(cachedResponse) {
                // Return cached version if available
                if (cachedResponse) {
                    // Update cache in background
                    fetch(event.request)
                        .then(function(networkResponse) {
                            if (networkResponse.ok) {
                                caches.open(DYNAMIC_CACHE)
                                    .then(function(cache) {
                                        cache.put(event.request, networkResponse);
                                    });
                            }
                        })
                        .catch(function() {
                            // Network error, cached version is still valid
                        });
                    return cachedResponse;
                }

                // No cached version, fetch from network
                return fetch(event.request)
                    .then(function(networkResponse) {
                        // Don't cache if not a valid response
                        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
                            return networkResponse;
                        }

                        // Clone the response
                        const responseToCache = networkResponse.clone();

                        // Cache the response
                        caches.open(DYNAMIC_CACHE)
                            .then(function(cache) {
                                cache.put(event.request, responseToCache);
                            });

                        return networkResponse;
                    })
                    .catch(function(error) {
                        console.error('Fetch failed:', error);
                        
                        // Return offline page for navigation requests
                        if (event.request.destination === 'document') {
                            return caches.match('/index.html');
                        }
                        
                        // For images, return a placeholder or cached fallback
                        if (event.request.destination === 'image') {
                            return new Response(`
                                <svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
                                    <rect width="400" height="300" fill="#f0f0f0"/>
                                    <text x="200" y="150" text-anchor="middle" fill="#666" font-family="Arial" font-size="16">
                                        Image unavailable offline
                                    </text>
                                </svg>
                            `, {
                                headers: {
                                    'Content-Type': 'image/svg+xml'
                                }
                            });
                        }
                    });
            })
    );
});

// Background sync for offline actions
self.addEventListener('sync', function(event) {
    if (event.tag === 'background-sync') {
        event.waitUntil(
            // Handle background sync tasks
            doBackgroundSync()
        );
    }
});

function doBackgroundSync() {
    // Implement background sync logic here
    return Promise.resolve();
}

// Push notification handling
self.addEventListener('push', function(event) {
    if (event.data) {
        const data = event.data.json();
        const options = {
            body: data.body,
            icon: '/icon-192x192.png',
            badge: '/icon-192x192.png',
            tag: data.tag || 'navratri-notification',
            requireInteraction: true,
            actions: [
                {
                    action: 'explore',
                    title: 'जानें और पढ़ें',
                    icon: '/icon-192x192.png'
                },
                {
                    action: 'close',
                    title: 'बंद करें'
                }
            ]
        };

        event.waitUntil(
            self.registration.showNotification(data.title, options)
        );
    }
});

// Notification click handling
self.addEventListener('notificationclick', function(event) {
    event.notification.close();

    if (event.action === 'explore') {
        event.waitUntil(
            clients.openWindow('/')
        );
    }
});

// Message handling from main thread
self.addEventListener('message', function(event) {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

// Error handling
self.addEventListener('error', function(event) {
    console.error('Service Worker error:', event.error);
});

self.addEventListener('unhandledrejection', function(event) {
    console.error('Service Worker unhandled promise rejection:', event.reason);
});