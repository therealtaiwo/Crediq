// Cloudflare Worker entry for CrediQ:
// 1. Serves static Vite SPA assets from ./dist at Lagos edge (~20ms in Nigeria)
// 2. Proxies /api/* transparently to CrediQ's Vercel serverless API backend

const UPSTREAM_ORIGIN = "https://credi-q.vercel.app";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Proxy all /api/* calls to Vercel (AI Tutor, Theory Grading, Paystack, Push)
    if (url.pathname.startsWith("/api/")) {
      const targetUrl = `${UPSTREAM_ORIGIN}${url.pathname}${url.search}`;
      const headers = new Headers(request.headers);
      headers.set("host", "credi-q.vercel.app");
      headers.delete("cf-connecting-ip");
      headers.delete("cf-ipcountry");
      headers.delete("cf-ray");
      headers.delete("cf-visitor");

      const init = {
        method: request.method,
        headers,
        redirect: "follow",
      };
      if (request.method !== "GET" && request.method !== "HEAD") {
        init.body = await request.arrayBuffer();
      }
      const upstreamRes = await fetch(targetUrl, init);
      const resHeaders = new Headers(upstreamRes.headers);
      resHeaders.set("x-crediq-edge", "cloudflare-worker");
      return new Response(upstreamRes.body, {
        status: upstreamRes.status,
        statusText: upstreamRes.statusText,
        headers: resHeaders,
      });
    }

    // Serve instant standalone pages directly at Lagos edge (zero 1.3MB SPA splash!)
    const instantRoutes = [
      { prefix: "/parent-pay/", asset: "/parent-pay.html" },
      { prefix: "/q/", asset: "/q.html" },
      { prefix: "/challenge/", asset: "/challenge.html" },
    ];
    for (const route of instantRoutes) {
      if (url.pathname.startsWith(route.prefix)) {
        const targetUrl = new URL(route.asset, url.origin);
        const pageRes = await env.ASSETS.fetch(new Request(targetUrl, { method: "GET" }));
        const pHeaders = new Headers(pageRes.headers);
        pHeaders.set("Cache-Control", "no-cache, no-store, must-revalidate");
        pHeaders.set("X-Content-Type-Options", "nosniff");
        pHeaders.set("X-Frame-Options", "DENY");
        pHeaders.set("Referrer-Policy", "strict-origin-when-cross-origin");
        return new Response(pageRes.body, {
          status: pageRes.status,
          statusText: pageRes.statusText,
          headers: pHeaders,
        });
      }
    }

    // Serve static assets & SPA fallback from ./dist
    const assetRes = await env.ASSETS.fetch(request);
    const secHeaders = new Headers(assetRes.headers);
    secHeaders.set("X-Content-Type-Options", "nosniff");
    secHeaders.set("X-Frame-Options", "DENY");
    secHeaders.set("Referrer-Policy", "strict-origin-when-cross-origin");
    secHeaders.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

    if (url.pathname === "/sw.js" || url.pathname === "/manifest.json" || url.pathname === "/index.html") {
      secHeaders.set("Cache-Control", "no-cache, no-store, must-revalidate");
      return new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers: secHeaders,
      });
    }
    if (url.pathname === "/.well-known/assetlinks.json") {
      secHeaders.set("Content-Type", "application/json");
      secHeaders.set("Cache-Control", "no-cache, must-revalidate");
      return new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers: secHeaders,
      });
    }
    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers: secHeaders,
    });
  },
};
