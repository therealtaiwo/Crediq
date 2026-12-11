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
    title: "Class has started.",
    body: "I'm already on the board with your next lesson. Grab your seat.",
    url: "/?tab=study",
  },
  {
    title: "Your seat is waiting.",
    body: "15 focused minutes with me beats 3 hours of passive reading. Your next topic is ready.",
    url: "/?tab=study",
  },
  {
    title: "Your rivals are revising tonight.",
    body: "Most candidates wait for exam week to panic. Clear one topic with me right now and stay ahead.",
    url: "/?tab=study",
  },
  {
    title: "Fix one weak topic tonight.",
    body: "Closing one weak spot now is worth 8 to 12 marks on exam day. Ready?",
    url: "/?tab=study",
  },
  {
    title: "Lock in what you studied.",
    body: "Give me 5 sharp questions tonight so yesterday's reading sticks for exam day.",
    url: "/?tab=tests",
  },
  {
    title: "10 minutes now = real exam marks.",
    body: "Exam day rewards who showed up. Pick up right where we paused.",
    url: "/?tab=study",
  },
];

const STREAK_SAVER_MESSAGES = [
  {
    title: "Your streak is on the line.",
    body: "3 hours left before midnight. Give me one 5-question drill to keep your streak alive.",
    url: "/?tab=tests",
  },
  {
    title: "Don't reset to Day 0 tonight.",
    body: "You worked for this momentum. Lock in today's session with me in under 4 minutes.",
    url: "/?tab=tests",
  },
  {
    title: "Quick check-in before bed.",
    body: "One short drill protects your streak and keeps your exam readiness climbing.",
    url: "/?tab=tests",
  },
];

function getExamDaysLeft(exam) {
  const code = String(exam || "JAMB").toUpperCase();
  const targetIso =
    code === "JUPEB"
      ? process.env.VITE_JUPEB_EXAM_START_DATE || "2027-08-02T08:00:00.000Z"
      : process.env.VITE_JAMB_EXAM_START_DATE || "2027-04-17T08:00:00.000Z";
  const diffMs = new Date(targetIso).getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / 86400000));
}

function isFormulaSubject(subject) {
  const s = String(subject || "").toLowerCase();
  return (
    s.includes("physics") ||
    s.includes("chemistry") ||
    s.includes("math")
  );
}

function extractEnrolledSubjects(rawSubjects, activeExam) {
  if (!rawSubjects) return [];
  if (Array.isArray(rawSubjects)) return rawSubjects.filter(Boolean);
  if (typeof rawSubjects === "object") {
    const track = String(activeExam || "JAMB").toUpperCase();
    const list = rawSubjects[track] || rawSubjects.JAMB || rawSubjects.JUPEB || [];
    return Array.isArray(list) ? list.filter(Boolean) : [];
  }
  return [];
}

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
  const seed = sub.id || sub.learner_id;
  const dayOfYear = Math.floor(Date.now() / 86400000);
  const examLabel = insight?.exam || "exam";
  const namePrefix = insight?.firstName ? `${insight.firstName}, ` : "";

  // 1. 9 PM WAT Streak Saver
  const isStreakSaver = watHour === 21 && sub.streak_saver;
  if (isStreakSaver) {
    if (insight?.streak >= 2) {
      return {
        title: `Protect your ${insight.streak}-day streak tonight.`,
        body: `Under 3 hours left before midnight. One 4-minute ${insight.weakSubject || examLabel} drill keeps it alive.`,
        url: "/?tab=tests",
        tag: "crediq-streak-saver",
      };
    }
    const msg = pickDeterministic(STREAK_SAVER_MESSAGES, seed);
    return { ...msg, tag: "crediq-streak-saver" };
  }

  // 2. Build a prioritized pool of live NBS triggers for this student
  const candidates = [];

  // (a) Inactivity / Ghosting alert: "You haven't studied in X days"
  if (insight?.daysInactive >= 2) {
    const d = insight.daysInactive;
    const focusSubject = insight.weakSubject || insight.untouchedSubject || "";
    const hasScience =
      isFormulaSubject(focusSubject) ||
      (insight.enrolledSubjects || []).some((subj) => isFormulaSubject(subj));
    const memoryHook = hasScience
      ? "formulas fade fast when you pause"
      : "key concepts fade fast when you pause";
    candidates.push({
      title: `You haven't studied in ${d} days.`,
      body: `${namePrefix}${memoryHook}. Come back for a 5-minute ${focusSubject || examLabel} warm-up with me.`,
      url: "/?tab=study",
      tag: "crediq-inactivity",
    });
  }

  // (b) Exam Countdown urgency: "JAMB in X days. No time."
  if (insight?.daysToExam > 0 && insight.daysToExam <= 120) {
    candidates.push({
      title: `${examLabel} in ${insight.daysToExam} days. No time.`,
      body: `Give me 15 focused minutes on ${insight.weakSubject || insight.untouchedSubject || "your next topic"} tonight — it beats panicking in the exam hall.`,
      url: "/?tab=study",
      tag: "crediq-countdown",
    });
  }

  // (c) Untouched subject alert: "You haven't touched Chemistry."
  if (insight?.untouchedSubject) {
    candidates.push({
      title: `You haven't touched ${insight.untouchedSubject}.`,
      body: `Don't let one neglected subject drag your ${examLabel} score down. Come do an 8-minute lesson with me.`,
      url: "/?tab=study",
      tag: "crediq-untouched",
    });
  }

  // (d) Weak subject alert: "You're weak in Physics (46%)."
  if (insight?.weakSubject && typeof insight.weakAccuracy === "number" && insight.weakAccuracy < 72) {
    const acc = Math.round(insight.weakAccuracy);
    candidates.push({
      title: `You're weak in ${insight.weakSubject} (${acc}%).`,
      body: `I queued a 10-minute ${examLabel} fix that lifts your score fastest. Tap to start with me.`,
      url: "/?tab=study",
      tag: "crediq-weak-topic",
    });
  }

  // (e) Class has started! (Live study-hour nudge)
  candidates.push({
    title: "Class has started.",
    body: `I'm on the board with your next ${insight?.weakSubject || insight?.untouchedSubject || examLabel} lesson. Grab your seat.`,
    url: "/?tab=study",
    tag: "crediq-class-live",
  });

  // Rotate cleanly across the student's live NBS triggers by day so they never get the same text twice in a row
  if (candidates.length > 0) {
    const picked = candidates[dayOfYear % candidates.length];
    return picked;
  }

  const msg = pickDeterministic(DAILY_COACH_MESSAGES, seed);
  return { ...msg, tag: "crediq-daily-study" };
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

    // Batch-fetch live learner NBS signals (enrolled subjects, weakest/untouched subject, inactivity days, exam countdown, streak)
    const insightsByLearner = {};
    const learnerIds = [...new Set(eligible.map((s) => s.learner_id).filter(Boolean))];
    if (learnerIds.length > 0) {
      const idFilter = `in.(${learnerIds.map((id) => encodeURIComponent(id)).join(",")})`;
      const [profilesRes, masteryRes] = await Promise.all([
        fetch(
          `${SUPABASE_URL}/rest/v1/learner_profiles?select=id,display_name,subjects,streak_days,updated_at,last_active_at,active_exam&id=${idFilter}&limit=500`,
          { headers: { apikey: apiKey, Authorization: `Bearer ${apiKey}` } }
        ).catch(() => null),
        fetch(
          `${SUPABASE_URL}/rest/v1/subject_mastery?select=learner_id,subject,accuracy,questions_attempted&learner_id=${idFilter}&limit=1000`,
          { headers: { apikey: apiKey, Authorization: `Bearer ${apiKey}` } }
        ).catch(() => null),
      ]);

      const profiles = profilesRes?.ok ? await profilesRes.json().catch(() => []) : [];
      const mastery = masteryRes?.ok ? await masteryRes.json().catch(() => []) : [];
      const touchedByLearner = {};

      for (const p of Array.isArray(profiles) ? profiles : []) {
        const rawName = String(p.display_name || "").trim();
        const first = rawName && !/^(learner|student|guest)$/i.test(rawName) ? rawName.split(" ")[0] : "";
        const exam = String(p.active_exam || "JAMB").toUpperCase();
        const lastActiveRaw = p.last_active_at || p.updated_at;
        const daysInactive = lastActiveRaw
          ? Math.max(0, Math.floor((nowMs - new Date(lastActiveRaw).getTime()) / 86400000))
          : 0;
        insightsByLearner[p.id] = {
          firstName: first,
          exam,
          daysToExam: getExamDaysLeft(exam),
          daysInactive,
          streak: Number(p.streak_days || 0),
          enrolledSubjects: extractEnrolledSubjects(p.subjects, exam),
          weakSubject: null,
          weakAccuracy: null,
          untouchedSubject: null,
        };
      }

      for (const m of Array.isArray(mastery) ? mastery : []) {
        if (!m.learner_id || !m.subject) continue;
        if (!touchedByLearner[m.learner_id]) touchedByLearner[m.learner_id] = new Set();
        touchedByLearner[m.learner_id].add(String(m.subject).toLowerCase());

        const acc = Number(m.accuracy);
        if (Number.isNaN(acc)) continue;
        const entry = insightsByLearner[m.learner_id] || {
          firstName: "",
          exam: "JAMB",
          daysToExam: getExamDaysLeft("JAMB"),
          daysInactive: 0,
          streak: 0,
          enrolledSubjects: [],
          weakSubject: null,
          weakAccuracy: null,
          untouchedSubject: null,
        };
        if (entry.weakAccuracy === null || acc < entry.weakAccuracy) {
          entry.weakSubject = m.subject;
          entry.weakAccuracy = acc;
        }
        insightsByLearner[m.learner_id] = entry;
      }

      // Compute first untouched enrolled subject (e.g., "You haven't touched Chemistry.")
      for (const id of Object.keys(insightsByLearner)) {
        const entry = insightsByLearner[id];
        const touched = touchedByLearner[id] || new Set();
        const untouched = (entry.enrolledSubjects || []).find(
          (subj) => !touched.has(String(subj).toLowerCase())
        );
        if (untouched) entry.untouchedSubject = untouched;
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
