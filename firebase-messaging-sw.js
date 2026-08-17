/**
 * Firebase Cloud Messaging & PWA Service Worker
 * Handles background push notifications, notification clicks, and PWA caching.
 */

// Import Firebase scripts (Compat version is recommended and most reliable for Service Workers)
importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging-compat.js');

// Service Worker Cache Name
const CACHE_NAME = 'meta-pwa-fcm-v1';
const ASSETS_TO_CACHE = [
  './',
  './index.php',
  './style.css',
  './app.js',
  './firebase-config.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// Initialize Firebase in Service Worker
// If firebase-config.js variables are needed, default values are provided or initialized on first message
self.addEventListener('install', (event) => {
  console.log('[Service Worker] Installed');
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[Service Worker] Caching app shell');
      return cache.addAll(ASSETS_TO_CACHE).catch((err) => {
        console.warn('[Service Worker] Cache pre-fetch failed (safe to ignore in dev):', err);
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  console.log('[Service Worker] Activated');
  event.waitUntil(
    caches.keys().then((keyList) => {
      return Promise.all(
        keyList.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('[Service Worker] Removing old cache', key);
            return caches.delete(key);
          }
        })
      );
    })
  );
  return self.clients.claim();
});

// Cache-falling-back-to-network strategy
self.addEventListener('fetch', (event) => {
  // Only cache GET requests and non-PHP/non-API requests to avoid stale dynamic responses
  if (event.request.method !== 'GET' || event.request.url.includes('send-notification.php')) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        // Update cache
        if (networkResponse && networkResponse.status === 200) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(event.request);
      })
  );
});

// Initialize Firebase Messaging if configured
let messaging = null;

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'INITIALIZE_FIREBASE') {
    const config = event.data.config;
    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(config);
      }
      if (!messaging) {
        messaging = firebase.messaging();
        setupBackgroundMessageHandler();
      }
      console.log('[Service Worker] Firebase initialized via client message');
    } catch (err) {
      console.error('[Service Worker] Firebase initialization error:', err);
    }
  }
});

function setupBackgroundMessageHandler() {
  if (!messaging) return;

  messaging.onBackgroundMessage((payload) => {
    console.log('[Service Worker] Received background message:', payload);

    const notificationTitle = payload.notification?.title || payload.data?.title || 'New Notification';
    const notificationOptions = {
      body: payload.notification?.body || payload.data?.body || 'You have received a push message.',
      icon: payload.notification?.icon || payload.data?.icon || './icons/icon-192.png',
      badge: './icons/icon-192.png',
      image: payload.notification?.image || payload.data?.image || undefined,
      tag: payload.data?.tag || 'fcm-notification-meta',
      renotify: true,
      requireInteraction: true,
      vibrate: [200, 100, 200],
      data: {
        click_action: payload.data?.click_action || payload.notification?.click_action || self.location.origin,
        custom_data: payload.data || {}
      }
    };

    return self.registration.showNotification(notificationTitle, notificationOptions);
  });
}

// Handle notification click event (focus existing tab or open new window)
self.addEventListener('notificationclick', (event) => {
  console.log('[Service Worker] Notification click received:', event.notification);
  event.notification.close();

  const urlToOpen = event.notification.data?.click_action || '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      // Check if there is already a window open for this app
      for (let i = 0; i < windowClients.length; i++) {
        const client = windowClients[i];
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.postMessage({
            type: 'NOTIFICATION_CLICKED',
            title: event.notification.title,
            data: event.notification.data
          });
          return client.focus();
        }
      }
      // Otherwise open a new window
      if (clients.openWindow) {
        return clients.openWindow(urlToOpen);
      }
    })
  );
});
