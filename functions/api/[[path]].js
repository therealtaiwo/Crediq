// Cloudflare Pages Function: transparently proxies /api/* from Cloudflare's
// Lagos edge (*.pages.dev) to CrediQ's Vercel serverless API backend.
// This eliminates Nigerian ISP throttling on *.vercel.app while keeping all
// Vercel env vars (GROQ, GEMINI, PAYSTACK, VAPID, SUPABASE) untouched.

const UPSTREAM_ORIGIN = "https://credi-q.vercel.app";

export async function onRequest(context) {
  const { request } = context;
  const incomingUrl = new URL(request.url);
  const targetUrl = `${UPSTREAM_ORIGIN}${incomingUrl.pathname}${incomingUrl.search}`;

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
  resHeaders.set("x-crediq-edge", "cloudflare-pages");

  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    statusText: upstreamRes.statusText,
    headers: resHeaders,
  });
}
