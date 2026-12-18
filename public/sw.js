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
          "/q-notification.png?v=5",
          "/transparent-48.png",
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
    // Network-first for HTML shell so a new deploy NEVER serves stale index.html
    // pointing to deleted JS chunk hashes (which caused the dark-green splash hang).
    // Falls back to cache if offline or if network takes > 4s.
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match("/");
        const networkPromise = fetch(new Request(request, { cache: "no-store" }))
          .then((response) => {
            if (response && response.status === 200) {
              cache.put("/", response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => null);

        if (!cached) {
          const net = await networkPromise;
          return net || Response.error();
        }

        const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve(null), 4000));
        const fastNet = await Promise.race([networkPromise, timeoutPromise]);
        return fastNet || cached;
      })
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

  // Cache-first for Vite content-hashed /assets/*.js|css (filenames change on every build,
  // so a cache hit is guaranteed immutable and eliminates multi-second green splash waits).
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const isBuildScript = url.pathname.startsWith("/assets/") && /\.(?:m?js|css)$/i.test(url.pathname);
      const cached = await cache.match(request);
      if (isBuildScript) {
        if (cached) return cached;
        const response = await fetch(request);
        const contentType = response?.headers?.get("content-type") || "";
        // Never cache an HTML SPA fallback response under a .js/.css URL
        if (response && response.status === 200 && !contentType.includes("text/html")) {
          await cache.put(request, response.clone());
        }
        return response;
      }
      if (cached) return cached;
      const response = await fetch(request);
      if (response && response.status === 200) await cache.put(request, response.clone());
      return response;
    })
  );
});

// ─── WEB PUSH & ANDROID TWA NOTIFICATION DELEGATION ──────────────────────────
// Inside an Android TWA APK, Chrome automatically delegates these notifications
// to the native CrediQ Android shell (CrediQ's Q icon & name, zero browser bar).
self.addEventListener("push", (event) => {
  let payload = {
    title: "Ready when you are.",
    body: "Pick up your next topic or try a few practice questions whenever you have a spare moment.",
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

  // Use a 48x48 invisible PNG (1 corner pixel at alpha=1/255) as `icon` (Android LargeIcon)
  // so Chromium accepts it as a valid non-empty bitmap and skips its grey "C" fallback circle,
  // leaving ONLY the crisp Q app icon on the left.
  // Use a unique tag per delivery so Android OEM skins (HiOS/XOS/MIUI/OneUI) treat every
  // push as a brand-new high-priority notification instead of silently updating an existing one.
  const uniqueTag = `${payload.tag || "crediq-reminder"}-${Date.now()}`;
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/transparent-48.png",
      badge: "/q-notification.png?v=5",
      tag: uniqueTag,
      renotify: true,
      silent: false,
      vibrate: [180, 80, 180],
      timestamp: Date.now(),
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
