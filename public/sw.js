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
          "/q-notification.png",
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

  // Only apply cached SPA shell "/" to the root app route — NEVER hijack /about, /founder, /founder-hq, etc.!
  const cleanPath = url.pathname.replace(/\/+$/, "");
  const isRootAppRoute = cleanPath === "" || cleanPath === "/index.html";

  if (request.mode === "navigate") {
    if (!isRootAppRoute) return;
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
    title: "Your seat is waiting.",
    body: "15 focused minutes with Q beats 3 hours of passive reading. Your next move is ready.",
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
      badge: "/q-notification.png",
      tag: payload.tag || "crediq-reminder",
      renotify: false,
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
