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
    title: "Pick up where you paused.",
    body: "Your next topic is ready whenever you have 10 minutes to study.",
    url: "/?tab=study",
  },
  {
    title: "Short study session ready.",
    body: "Even 10 focused minutes with Q helps keep your subjects fresh.",
    url: "/?tab=study",
  },
  {
    title: "Ready for a quick revision?",
    body: "Revisit one topic today so the concepts stay clear when you need them.",
    url: "/?tab=study",
  },
  {
    title: "One topic at a time.",
    body: "Work through a short explanation and a few practice questions at your own pace.",
    url: "/?tab=study",
  },
  {
    title: "Check your understanding.",
    body: "Try 5 quick questions today to reinforce what you studied recently.",
    url: "/?tab=tests",
  },
  {
    title: "Your study plan is ready.",
    body: "Continue your last topic or choose any subject you want to focus on today.",
    url: "/?tab=study",
  },
];

const STREAK_SAVER_MESSAGES = [
  {
    title: "Quick 5-minute check-in.",
    body: "If you have a spare moment today, try a short 5-question practice set.",
    url: "/?tab=tests",
  },
  {
    title: "Continue at your own pace.",
    body: "Your recent topics are saved and ready whenever you want to practise.",
    url: "/?tab=tests",
  },
  {
    title: "Evening study reminder.",
    body: "A short practice session today helps reinforce what you've already covered.",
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
  const focusSubject = insight?.weakSubject || insight?.untouchedSubject || examLabel;
  const hourLabel = watHour === 0 ? "12 AM" : watHour === 12 ? "12 PM" : watHour > 12 ? `${watHour - 12} PM` : `${watHour} AM`;

  // Build prioritized Learning Habit System candidates (respectful, contextual, zero guilt/shame)
  const candidates = [];

  // 1. Difficult topic support (verified performance gap)
  if (insight?.weakSubject && typeof insight.weakAccuracy === "number" && insight.weakAccuracy < 72) {
    candidates.push({
      title: `Review ${insight.weakSubject}?`,
      body: `Some questions on ${insight.weakSubject} were challenging. Want to go through the concept again?`,
      url: "/?tab=study",
      tag: "crediq-difficult-topic",
    });
  }

  // 2. Small learning opportunity (5-minute quick action)
  candidates.push({
    title: "Got five minutes?",
    body: `Try five quick questions on ${focusSubject} whenever you have a spare moment.`,
    url: "/?tab=tests",
    tag: "crediq-quick-action",
  });

  // 3. Revision / memory opportunity
  if (insight?.weakSubject || (insight?.enrolledSubjects && insight.enrolledSubjects.length > 0)) {
    const revSubj = insight.weakSubject || insight.enrolledSubjects[0];
    candidates.push({
      title: `Remember ${revSubj}?`,
      body: `Let's see what you still remember in ${revSubj} with a short recall check.`,
      url: "/?tab=study",
      tag: "crediq-revision-due",
    });
  }

  // 4. Gentle return (inactive 3+ days, no guilt/shame)
  if (insight?.daysInactive >= 3) {
    candidates.push({
      title: "Ready to continue learning?",
      body: "Your previous topics are still here whenever you need them.",
      url: "/?tab=study",
      tag: "crediq-gentle-return",
    });
  }

  // 5. Progress recognition (verified recent consistency)
  if (insight?.streak >= 2) {
    candidates.push({
      title: "Real progress this week.",
      body: `You've been putting in steady work on ${examLabel}. Continue at your own pace.`,
      url: "/?tab=progress",
      tag: "crediq-progress",
    });
  }

  // 6. Student-selected study session
  candidates.push({
    title: `Your ${examLabel} session is ready.`,
    body: `Scheduled for ${hourLabel}. Ready when you are?`,
    url: "/?tab=study",
    tag: "crediq-scheduled-session",
  });

  // Rotate cleanly across eligible candidates by day to avoid repeating the same message
  const chosen =
    candidates.length > 0
      ? candidates[dayOfYear % candidates.length]
      : { ...pickDeterministic(DAILY_COACH_MESSAGES, seed), tag: "crediq-daily-study" };
  const sep = chosen.url.includes("?") ? "&" : "?";
  return { ...chosen, url: `${chosen.url}${sep}from_notif=${encodeURIComponent(chosen.tag)}` };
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
