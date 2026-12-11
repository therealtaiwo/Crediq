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

const DAILY_COACH_MESSAGES = [
  {
    title: "Your seat is waiting.",
    body: "15 focused minutes with Q beats 3 hours of passive reading. Your next topic is ready.",
    url: "/?tab=study",
  },
  {
    title: "One topic closer to your target score.",
    body: "Most candidates wait for exam week to panic. Build real mastery tonight — Q queued your next move.",
    url: "/?tab=study",
  },
  {
    title: "Fix one weak topic tonight.",
    body: "Closing a single weak topic now is worth 8 to 12 marks on exam day. Ready for a quick session?",
    url: "/?tab=study",
  },
  {
    title: "Lock in what you studied.",
    body: "A sharp 5-question drill turns short-term reading into exam-day recall. Let's go.",
    url: "/?tab=tests",
  },
  {
    title: "Exam day rewards who showed up.",
    body: "10 focused minutes tonight keeps your readiness climbing. Pick up right where you paused.",
    url: "/?tab=study",
  },
  {
    title: "Your future self will thank you tonight.",
    body: "One clean session on CrediQ before bed — no distractions, just the highest-impact move next.",
    url: "/?tab=study",
  },
];

const STREAK_SAVER_MESSAGES = [
  {
    title: "Your streak is on the line.",
    body: "3 hours left before midnight. One 5-question drill keeps your study streak alive.",
    url: "/?tab=tests",
  },
  {
    title: "Don't reset to Day 0 tonight.",
    body: "You worked for this momentum. Lock in today's session in under 4 minutes.",
    url: "/?tab=tests",
  },
  {
    title: "Quick check-in before bed.",
    body: "One short drill protects your streak and keeps your exam readiness moving up.",
    url: "/?tab=tests",
  },
];

function pickDeterministic(list, seed) {
  const dayOfYear = Math.floor(Date.now() / 86400000);
  let hash = dayOfYear;
  const s = String(seed || "");
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return list[hash % list.length];
}

function buildQNotificationPayload(sub, watHour, insight = null) {
  const isStreakSaver = watHour === 21 && sub.streak_saver;
  if (isStreakSaver) {
    if (insight?.streak >= 2) {
      return {
        title: `Protect your ${insight.streak}-day streak tonight.`,
        body: `3 hours left before midnight. One 4-minute ${insight.weakSubject || insight.exam || "CrediQ"} drill keeps your streak alive.`,
        url: "/?tab=tests",
        tag: "crediq-streak-saver",
      };
    }
    const msg = pickDeterministic(STREAK_SAVER_MESSAGES, sub.id || sub.learner_id);
    return {
      ...msg,
      tag: "crediq-streak-saver",
    };
  }

  // Live NBS-powered personalized nudge when Q detected a weak subject or active exam track
  if (insight?.weakSubject && typeof insight.weakAccuracy === "number" && insight.weakAccuracy < 72) {
    const firstName = insight.firstName ? `${insight.firstName}, your` : "Your";
    return {
      title: `${firstName} ${insight.weakSubject} is at ${Math.round(insight.weakAccuracy)}%.`,
      body: `Q queued a 10-minute ${insight.exam ? `${insight.exam} ` : ""}fix that can lift your score fastest. Tap to jump straight in.`,
      url: "/?tab=study",
      tag: "crediq-nbs-push",
    };
  }

  if (insight?.weakSubject) {
    return {
      title: `Q spotted your next ${insight.exam || "exam"} win.`,
      body: `Sharpen ${insight.weakSubject} tonight — 10 focused minutes now beats panic in exam week.`,
      url: "/?tab=study",
      tag: "crediq-nbs-push",
    };
  }

  const msg = pickDeterministic(DAILY_COACH_MESSAGES, sub.id || sub.learner_id);
  return {
    ...msg,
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
  const vapidSubject = process.env.VAPID_SUBJECT || "mailto:hello@crediq.com.ng";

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

    // Batch-fetch live learner NBS signals (weakest subject + streak + exam track)
    const insightsByLearner = {};
    const learnerIds = [...new Set(eligible.map((s) => s.learner_id).filter(Boolean))];
    if (learnerIds.length > 0) {
      const idFilter = `in.(${learnerIds.map((id) => encodeURIComponent(id)).join(",")})`;
      const [profilesRes, masteryRes] = await Promise.all([
        fetch(
          `${SUPABASE_URL}/rest/v1/learner_profiles?select=id,display_name,active_exam,streak_days&id=${idFilter}&limit=500`,
          { headers: { apikey: apiKey, Authorization: `Bearer ${apiKey}` } }
        ).catch(() => null),
        fetch(
          `${SUPABASE_URL}/rest/v1/subject_mastery?select=learner_id,subject,accuracy,questions_attempted&learner_id=${idFilter}&limit=1000`,
          { headers: { apikey: apiKey, Authorization: `Bearer ${apiKey}` } }
        ).catch(() => null),
      ]);

      const profiles = profilesRes?.ok ? await profilesRes.json().catch(() => []) : [];
      const mastery = masteryRes?.ok ? await masteryRes.json().catch(() => []) : [];

      for (const p of Array.isArray(profiles) ? profiles : []) {
        const rawName = String(p.display_name || "").trim();
        const first = rawName && !/^(learner|student|guest)$/i.test(rawName) ? rawName.split(" ")[0] : "";
        insightsByLearner[p.id] = {
          firstName: first,
          exam: p.active_exam || "",
          streak: Number(p.streak_days || 0),
          weakSubject: null,
          weakAccuracy: null,
        };
      }

      for (const m of Array.isArray(mastery) ? mastery : []) {
        if (!m.learner_id || !m.subject) continue;
        const acc = Number(m.accuracy);
        if (Number.isNaN(acc)) continue;
        const entry = insightsByLearner[m.learner_id] || {
          firstName: "",
          exam: "",
          streak: 0,
          weakSubject: null,
          weakAccuracy: null,
        };
        if (entry.weakAccuracy === null || acc < entry.weakAccuracy) {
          entry.weakSubject = m.subject;
          entry.weakAccuracy = acc;
        }
        insightsByLearner[m.learner_id] = entry;
      }
    }

    let sent = 0;
    let failed = 0;
    let removedExpired = 0;
    const nowIso = new Date().toISOString();

    await Promise.allSettled(
      eligible.map(async (sub) => {
        const insight = sub.learner_id ? insightsByLearner[sub.learner_id] || null : null;
        const payload = JSON.stringify(buildQNotificationPayload(sub, watHour, insight));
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
