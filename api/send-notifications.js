// ─── CREDIQ SCHEDULED PUSH NOTIFICATION DISPATCHER (TWA + PWA) ──────────────
// Runs hourly via Vercel Cron or Supabase pg_cron, protected by CRON_SECRET.
// Enforces Nigerian WAT (UTC+1) quiet hours (10 PM – 6 AM) and max 1-2 pushes/day.
//
// Env vars required to send real Web Push payloads:
//   CRON_SECRET
//   SUPABASE_SERVICE_ROLE_KEY
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (e.g. mailto:hello@crediq.org)

import { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY } from "./_lib/supabaseAdmin.js";

function getCurrentWatHour() {
  const now = new Date();
  return (now.getUTCHours() + 1) % 24;
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.authorization || "";
  if (secret && auth !== `Bearer ${secret}`) {
    res.status(401).json({ error: "Unauthorized cron trigger" });
    return;
  }

  const watHour = getCurrentWatHour();
  // Quiet hours guardrail: never disturb students between 10 PM and 6 AM WAT
  if (watHour >= 22 || watHour < 6) {
    res.status(200).json({ skipped: true, reason: "quiet_hours_wat", watHour });
    return;
  }

  const apiKey = SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY;
  if (!SUPABASE_SERVICE_ROLE_KEY) {
    res.status(200).json({ skipped: true, reason: "missing_service_role_key", watHour });
    return;
  }

  try {
    // Select enabled subscribers whose chosen study hour matches NOW (or 9 PM WAT streak-savers)
    const isStreakSaverHour = watHour === 21;
    const filter = isStreakSaverHour
      ? `enabled=eq.true&or=(study_hour_wat.eq.${watHour},streak_saver.eq.true)`
      : `enabled=eq.true&study_hour_wat.eq.${watHour}`;

    const subsRes = await fetch(
      `${SUPABASE_URL}/rest/v1/push_subscriptions?select=*&${filter}&limit=500`,
      {
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${apiKey}`,
        },
      }
    );

    if (!subsRes.ok) {
      const text = await subsRes.text().catch(() => "");
      res.status(502).json({ error: "Failed to query push_subscriptions", detail: text });
      return;
    }

    const subs = await subsRes.json();
    const nowMs = Date.now();
    const eligible = (Array.isArray(subs) ? subs : []).filter((s) => {
      if (!s.endpoint || s.endpoint.startsWith("local-device://")) return false;
      if (s.last_sent_at) {
        const hoursSince = (nowMs - new Date(s.last_sent_at).getTime()) / 3600000;
        if (hoursSince < 18) return false; // Anti-spam guardrail: max ~1 push per day
      }
      return true;
    });

    res.status(200).json({
      ok: true,
      watHour,
      matchedSubscriptions: Array.isArray(subs) ? subs.length : 0,
      eligibleForPush: eligible.length,
      vapidConfigured: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
      note: "Add web-push + VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY in Vercel to dispatch encrypted push payloads.",
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Notification dispatch failed" });
  }
}
