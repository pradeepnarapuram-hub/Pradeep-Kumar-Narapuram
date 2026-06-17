const CACHE_NAME = "mnemocard-cache-v1";
const ASSETS_TO_CACHE = [
  "/",
  "/index.html",
  "/manifest.json",
  "/icon.svg"
];

// Installs SW and caches essential UI bootstrap pages/assets
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log("[MnemoCard SW] Pre-caching Core Shell Assets");
      return cache.addAll(ASSETS_TO_CACHE);
    }).then(() => {
      return self.skipWaiting();
    })
  );
});

// Cleans up static assets from old service worker registers
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            console.log("[MnemoCard SW] Removing legacy cache:", name);
            return caches.delete(name);
          }
        })
      );
    }).then(() => {
      return self.clients.claim();
    })
  );
});

// Stale-while-revalidate fetching mechanism
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // ALWAYS bypass caches for any backend API routes or Firebase Auth/Firestore calls
  if (url.pathname.startsWith("/api") || url.hostname.includes("firestore") || url.hostname.includes("firebase")) {
    return; // Let standard browser fetch requests handle these directly
  }

  // Only handle GET requests
  if (event.request.method !== "GET") {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        // Fetch fresh copy in the background to update cache (Stale-While-Revalidate)
        fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse.status === 200) {
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(event.request, networkResponse);
              });
            }
          })
          .catch((err) => {
            console.log("[MnemoCard SW] Network fetch failed in background SWR:", err);
          });
        return cachedResponse;
      }

      // Fallback on network for non-cached styles, assets, scripts
      return fetch(event.request)
        .then((networkResponse) => {
          // Cache newly loaded assets dynamically if they are from the same origin & ok
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            (url.origin === self.location.origin) &&
            (url.pathname.includes("/assets/") || url.pathname.endsWith(".js") || url.pathname.endsWith(".css"))
          ) {
            const responseCopy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseCopy);
            });
          }
          return networkResponse;
        })
        .catch(() => {
          // If offline and request is document route, return index.html placeholder
          if (event.request.mode === "navigate") {
            return caches.match("/index.html");
          }
        });
    })
  );
});
