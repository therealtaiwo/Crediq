// CrediQ service worker — automatically versioned per build
// Guarantees instant updates on mobile & TWA APKs without manual cache clearing.
const CACHE_NAME = "__CQ_CACHE_VERSION__";

const NEVER_CACHE_PATHS = new Set([
  "/",
  "/index.html",
  "/sw.js",
  "/manifest.json",
  "/.well-known/assetlinks.json",
]);

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache.addAll([
          "/",
          "/manifest.json",
          "/favicon.svg",
          "/icons/icon-192.png",
          "/images/q/256/q-neutral.webp",
          "/images/q/256/q-helpful.webp",
          "/images/q/256/q-thinking.webp",
          "/images/q/256/q-attentive.webp",
          "/images/q/256/q-proud.webp",
          "/images/q/256/q-supportive.webp",
          "/images/q/256/q-celebration.webp",
          "/images/q/384/q-neutral.webp",
          "/images/q/384/q-helpful.webp",
          "/images/q/384/q-proud.webp",
        ])
      )
      .catch(() => {})
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/.well-known/")) return;

  const isLocalDev =
    url.hostname === "127.0.0.1" ||
    url.hostname === "localhost" ||
    url.pathname.startsWith("/src/") ||
    url.pathname.startsWith("/@") ||
    url.pathname.startsWith("/node_modules/");
  if (isLocalDev) return;

  // Never hijack standalone static pages (/about, /founder, /llms.txt, /sitemap.xml, /founder-hq) with the SPA "/" shell!
  const isStandalonePage =
    url.pathname === "/about" ||
    url.pathname === "/about.html" ||
    url.pathname === "/founder" ||
    url.pathname === "/founder.html" ||
    url.pathname === "/llms.txt" ||
    url.pathname === "/robots.txt" ||
    url.pathname === "/sitemap.xml" ||
    url.pathname === "/founder-hq";
  if (isStandalonePage) return;

  // Instant Stale-While-Revalidate for HTML navigations (0ms cached boot on mobile/3G,
  // while silently refreshing in the background so updates still land automatically!)
  if (request.mode === "navigate") {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match("/").then((cached) => {
          const networkFetch = fetch(new Request(request, { cache: "no-store" }))
            .then((response) => {
              if (response && response.status === 200) {
                cache.put("/", response.clone());
              }
              return response;
            })
            .catch(() => cached);
          // Return cached app shell immediately if available; otherwise wait for network
          return cached || networkFetch;
        })
      )
    );
    return;
  }

  // Always network-first for sw.js, manifest.json
  if (NEVER_CACHE_PATHS.has(url.pathname)) {
    event.respondWith(
      fetch(new Request(request, { cache: "no-store" })).catch(() => caches.match(request))
    );
    return;
  }

  // Immutable Vite hashed assets (/assets/*) and images/icons: cache-first
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
    })
  );
});

// ─── WEB PUSH & ANDROID TWA NOTIFICATION DELEGATION ──────────────────────────
// Inside an Android TWA APK, Chrome automatically delegates these notifications
// to the native CrediQ Android shell (CrediQ's Q icon & name, zero browser bar).
self.addEventListener("push", (event) => {
  let payload = {
    title: "CrediQ — Time to lock in",
    body: "Q has your next study session queued. Ready for 15 minutes?",
    url: "/",
    tag: "crediq-study-reminder",
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    try {
      const text = event.data?.text();
      if (text) payload.body = text;
    } catch {}
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: payload.tag || "crediq-reminder",
      renotify: false,
      vibrate: [120, 60, 120],
      data: { url: payload.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          client.focus();
          if (targetUrl !== "/" && "navigate" in client) {
            client.navigate(targetUrl).catch(() => {});
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
