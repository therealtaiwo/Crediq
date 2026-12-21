/**
 * Server-Side Supabase Admin Helper (`api/_lib/supabaseAdmin.js`)
 * Provides zero-dependency REST/RPC helpers for Vercel serverless endpoints
 * (`/api/verify-payment`, `/api/webhook`, `/api/ai-tutor`, `/api/grade-theory`).
 */

export const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  "https://glkzjciuoqdcfkkavioj.supabase.co"
).replace(/\/$/, "");

export const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdsa3pqY2l1b3FkY2Zra2F2aW9qIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc2NjU3MDUsImV4cCI6MjEwMzI0MTcwNX0.eWPsiQNbjOtU7Q7C0PXDyLYRqqrNdv-YRza1B3m3FQ4";

// Resolve server credentials at request time. This keeps every server-side
// payment path on the same source of truth and avoids stale module snapshots.
export function getSupabaseServiceRoleKey() {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ""
  );
}

// Backwards-compatible snapshot for existing handlers. New critical paths should
// call getSupabaseServiceRoleKey() at request time.
export const SUPABASE_SERVICE_ROLE_KEY = getSupabaseServiceRoleKey();

export const FOUNDER_EMAILS = ["taiwooloyedewrites@gmail.com", "favourwrites@gmail.com"];

// 1-Switch Free Launch Mode: OFF by default so CrediQ Pass & Paystack checkout are LIVE.
// Set FREE_LAUNCH_MODE=true in Vercel env vars anytime you want to run a free promo weekend.
export const FREE_LAUNCH_MODE = process.env.FREE_LAUNCH_MODE === "true";

/**
 * Verifies a Bearer token from `req.headers.authorization` against Supabase Auth.
 */
export async function verifySupabaseBearerToken(req) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return { user: null, token: null, error: "Missing Bearer token" };
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return { user: null, token: null, error: "Empty Bearer token" };
  }

  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      return { user: null, token, error: `Auth verification failed (${res.status})` };
    }
    const user = await res.json();
    return { user, token, error: null };
  } catch (err) {
    return { user: null, token, error: err?.message || "Auth verification error" };
  }
}

/**
 * Calls a Supabase Postgres RPC using the service_role key (if configured) or user JWT.
 */
export async function callSupabaseRpc(fnName, args = {}, userJwt = null) {
  const serviceRoleKey = getSupabaseServiceRoleKey();
  const bearer = serviceRoleKey || userJwt || SUPABASE_ANON_KEY;
  const apiKey = serviceRoleKey || SUPABASE_ANON_KEY;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: apiKey,
      Authorization: `Bearer ${bearer}`,
    },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    return {
      data: null,
      error: {
        message: data?.message || data?.error || `RPC ${fnName} failed (${res.status})`,
        status: res.status,
        details: data,
      },
    };
  }
  return { data, error: null };
}

/**
 * Checks whether a learner currently holds an active, non-expired `premium` entitlement
 * in `public.entitlements` (or is a founder account).
 */
export async function checkLearnerPremiumStatus(learnerId, email = "", userJwt = null) {
  if (email && FOUNDER_EMAILS.includes(String(email).trim().toLowerCase())) {
    return { isPremium: true, entitlement: { source: "founder", expires_at: null } };
  }
  if (FREE_LAUNCH_MODE && learnerId) {
    return { isPremium: true, entitlement: { source: "launch_free", expires_at: null } };
  }
  if (!learnerId) return { isPremium: false, entitlement: null };

  const serviceRoleKey = getSupabaseServiceRoleKey();
  const bearer = serviceRoleKey || userJwt || SUPABASE_ANON_KEY;
  const apiKey = serviceRoleKey || SUPABASE_ANON_KEY;
  try {
    const url = `${SUPABASE_URL}/rest/v1/entitlements?select=*&learner_id=eq.${encodeURIComponent(
      learnerId
    )}&entitlement_type=eq.premium&status=eq.active&order=created_at.desc`;
    const res = await fetch(url, {
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${bearer}`,
      },
    });
    if (!res.ok) return { isPremium: false, entitlement: null };
    const rows = await res.json();
    if (!Array.isArray(rows)) return { isPremium: false, entitlement: null };

    const nowMs = Date.now();
    const active = rows.find((e) => {
      if (!e.expires_at) return true;
      const expMs = new Date(e.expires_at).getTime();
      return !Number.isNaN(expMs) && expMs > nowMs;
    });
    return { isPremium: Boolean(active), entitlement: active || null };
  } catch {
    return { isPremium: false, entitlement: null };
  }
}

/**
 * Computes the canonical premium expiry timestamp for a verified cycle pass purchase.
 */
export function computeServerPremiumExpiryIso(examTrack = "JUPEB") {
  const track = String(examTrack || "JUPEB").toUpperCase();
  const envDate =
    track === "JAMB"
      ? process.env.VITE_JAMB_EXAM_END_DATE || "2027-04-26T17:00:00.000Z"
      : process.env.VITE_JUPEB_EXAM_END_DATE || "2027-08-13T17:00:00.000Z";
  const parsed = new Date(envDate);
  const minExpiry = new Date(Date.now() + 90 * 86400000);
  if (Number.isNaN(parsed.getTime()) || parsed < minExpiry) {
    return new Date(Date.now() + 180 * 86400000).toISOString();
  }
  return parsed.toISOString();
}
