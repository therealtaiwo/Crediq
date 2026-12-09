// ─── CREDIQ SCHEDULED PUSH NOTIFICATION DISPATCHER (TWA + PWA) ──────────────
// Sends real encrypted Web Push notifications via `web-push` + VAPID keys.
// Inside an Android TWA APK, Chrome automatically delegates these pushes to
// the native CrediQ Android shell (showing CrediQ's Q icon & app name).
//
// Env vars set in Vercel:
//   CRON_SECRET
//   SUPABASE_SERVICE_ROLE_KEY
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT

import webpush from "web-push";
import { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY } from "./_lib/supabaseAdmin.js";

function getCurrentWatHour() {
  const now = new Date();
  return (now.getUTCHours() + 1) % 24;
}

function buildQNotificationPayload(sub, watHour) {
  const isStreakSaver = watHour === 21 && sub.streak_saver;
  if (isStreakSaver) {
    return {
      title: "Q: Don't break your streak tonight",
      body: "One quick 5-question drill locks in today's study progress.",
      url: "/?tab=tests",
      tag: "crediq-streak-saver",
    };
  }
  return {
    title: "CrediQ — Time to lock in",
    body: "Q has your next study session queued. Ready for 15 focused minutes?",
    url: "/?tab=study",
    tag: "crediq-daily-study",
  };
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.authorization || "";
  const isVercelCron = req.headers["x-vercel-cron"] === "1";
  if (secret && !isVercelCron && auth !== `Bearer ${secret}`) {
    res.status(401).json({ error: "Unauthorized cron trigger" });
    return;
  }

  const watHour = getCurrentWatHour();
  // Quiet hours guardrail: never disturb students between 10 PM and 6 AM WAT
  if (watHour >= 22 || watHour < 6) {
    res.status(200).json({ skipped: true, reason: "quiet_hours_wat", watHour });
    return;
  }

  const vapidPublic = process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || "";
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY || "";
  const vapidSubject = process.env.VAPID_SUBJECT || "mailto:hello@crediq.org";

  if (!vapidPublic || !vapidPrivate) {
    res.status(500).json({ error: "Missing VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY" });
    return;
  }

  const apiKey = SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY;
  if (!SUPABASE_SERVICE_ROLE_KEY) {
    res.status(500).json({ error: "Missing SUPABASE_SERVICE_ROLE_KEY" });
    return;
  }

  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

  try {
    // Support both daily 7 PM WAT Vercel Hobby cron (sends to all enabled subscribers not sent in 18h)
    // and hourly cron mode (?mode=hourly matches exact study_hour_wat + 9 PM streak-savers).
    const isHourlyMode = req.query?.mode === "hourly";
    const isStreakSaverHour = watHour === 21;
    const filter = isHourlyMode
      ? isStreakSaverHour
        ? `enabled=eq.true&or=(study_hour_wat.eq.${watHour},streak_saver.eq.true)`
        : `enabled=eq.true&study_hour_wat.eq.${watHour}`
      : `enabled=eq.true`;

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
      if (!s.endpoint || s.endpoint.startsWith("local-device://") || !s.p256dh || !s.auth) {
        return false;
      }
      if (s.last_sent_at) {
        const hoursSince = (nowMs - new Date(s.last_sent_at).getTime()) / 3600000;
        if (hoursSince < 18) return false; // Anti-spam guardrail: max ~1 push/day
      }
      return true;
    });

    let sent = 0;
    let failed = 0;
    let removedExpired = 0;
    const nowIso = new Date().toISOString();

    await Promise.allSettled(
      eligible.map(async (sub) => {
        const payload = JSON.stringify(buildQNotificationPayload(sub, watHour));
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
            { TTL: 3600 }
          );
          sent += 1;
          await fetch(
            `${SUPABASE_URL}/rest/v1/push_subscriptions?id=eq.${encodeURIComponent(sub.id)}`,
            {
              method: "PATCH",
              headers: {
                "Content-Type": "application/json",
                apikey: apiKey,
                Authorization: `Bearer ${apiKey}`,
              },
              body: JSON.stringify({ last_sent_at: nowIso }),
            }
          ).catch(() => {});
        } catch (err) {
          failed += 1;
          // Auto-clean expired/unsubscribed device tokens (404 / 410 Gone)
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            removedExpired += 1;
            await fetch(
              `${SUPABASE_URL}/rest/v1/push_subscriptions?id=eq.${encodeURIComponent(sub.id)}`,
              {
                method: "DELETE",
                headers: {
                  apikey: apiKey,
                  Authorization: `Bearer ${apiKey}`,
                },
              }
            ).catch(() => {});
          }
        }
      })
    );

    res.status(200).json({
      ok: true,
      watHour,
      matchedSubscriptions: Array.isArray(subs) ? subs.length : 0,
      eligibleForPush: eligible.length,
      sent,
      failed,
      removedExpired,
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Notification dispatch failed" });
  }
}
