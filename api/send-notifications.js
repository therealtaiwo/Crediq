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
import { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, verifySupabaseBearerToken } from "./_lib/supabaseAdmin.js";
import { reportSecurityEvent, runSilentAbuseAudit } from "./_lib/securityWatchdog.js";
import { handleRetentionUnsubscribe, runRetentionEmailSweep, runNewYear2027QBlast, getNewYear2027QStats } from "./_lib/retentionEmails.js";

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

function getWatDateKey(dateInput = Date.now()) {
  const ms = typeof dateInput === "number" ? dateInput : new Date(dateInput).getTime();
  if (Number.isNaN(ms)) return "";
  return new Date(ms + 3600000).toISOString().slice(0, 10);
}

function buildQNotificationPayload(sub, watHour, insight = null) {
  const seed = sub.id || sub.learner_id;
  const dayOfYear = Math.floor(Date.now() / 86400000);
  const examLabel = insight?.exam || "study";
  const focusSubject = insight?.weakSubject || insight?.untouchedSubject || (insight?.enrolledSubjects?.[0] || "");
  const hourLabel = watHour === 0 ? "12 AM" : watHour === 12 ? "12 PM" : watHour > 12 ? `${watHour - 12} PM` : `${watHour} AM`;

  // 0. HIGHEST PRIORITY: Paused / unfinished Study or Practice session in the last 48h
  if (insight?.pausedSubject) {
    const label = insight.pausedTopic || insight.pausedSubject;
    const modeWord = insight.pausedMode === "practice" ? "practice" : "study session";
    const destTab = insight.pausedMode === "practice" ? "tests" : "study";
    return {
      title: `Pick up ${insight.pausedSubject} where you paused.`,
      body: `You left your ${label} ${modeWord} halfway through. Jump right back in — your progress is saved.`,
      url: `/?tab=${destTab}&from_notif=crediq-paused-session`,
      tag: "crediq-paused-session",
    };
  }

  // Build prioritized Learning Habit System candidates (respectful, contextual, truthful, zero guilt/shame)
  const candidates = [];

  // 1. Difficult topic support (only when verified performance gap exists AND user enabled weak_topic_rematch)
  if (
    sub.weak_topic_rematch !== false &&
    insight?.weakSubject &&
    typeof insight.weakAccuracy === "number" &&
    insight.weakAccuracy < 72
  ) {
    const targetName = insight.weakTopic || insight.weakSubject;
    candidates.push({
      title: `Review ${targetName}?`,
      body: `Some questions on ${targetName} were tricky. Want to look through the concept again with Q?`,
      url: "/?tab=study",
      tag: "crediq-difficult-topic",
    });
  }

  // 2. Small learning opportunity (5-minute quick action — only name a subject if we genuinely know one)
  candidates.push({
    title: "Got five minutes?",
    body: focusSubject
      ? `Try five quick questions on ${focusSubject} whenever you have a spare moment.`
      : "Try five quick practice questions whenever you have a spare moment.",
    url: "/?tab=tests",
    tag: "crediq-quick-action",
  });

  // 3. Revision / memory opportunity (only when grounded in a real studied or enrolled subject)
  if (insight?.weakSubject || (insight?.enrolledSubjects && insight.enrolledSubjects.length > 0)) {
    const revSubj = insight.weakSubject || insight.enrolledSubjects[0];
    candidates.push({
      title: `Remember ${revSubj}?`,
      body: `Let's see what you still remember in ${revSubj} with a short recall check.`,
      url: "/?tab=study",
      tag: "crediq-revision-due",
    });
  }

  // 4. Gentle return (verified inactive 3+ days, no guilt/shame)
  if (insight?.daysInactive >= 3) {
    candidates.push({
      title: "Ready to continue learning?",
      body: "Your previous topics are still here whenever you need them.",
      url: "/?tab=study",
      tag: "crediq-gentle-return",
    });
  }

  // 5. Genuine progress recognition (only when verified >= 2 distinct study days in past 7 days & milestones enabled)
  if (sub.exam_milestones !== false && insight?.recentStudyDays >= 2) {
    candidates.push({
      title: "Real progress this week.",
      body: `You've studied on ${insight.recentStudyDays} days this week for ${examLabel}. Keep going at your own pace.`,
      url: "/?tab=progress",
      tag: "crediq-progress",
    });
  }

  // 6. Student-selected study session
  candidates.push({
    title: insight?.exam ? `Your ${insight.exam} session is ready.` : "Ready when you are.",
    body: `Scheduled for ${hourLabel}. Pick up a topic or try a quick practice set.`,
    url: "/?tab=study",
    tag: "crediq-scheduled-session",
  });

  // Rotate cleanly across eligible candidates by day + hour so morning/afternoon/evening/night never repeat
  const chosen =
    candidates.length > 0
      ? candidates[(dayOfYear + watHour) % candidates.length]
      : { ...pickDeterministic(DAILY_COACH_MESSAGES, seed), tag: "crediq-daily-study" };
  const sep = chosen.url.includes("?") ? "&" : "?";
  return { ...chosen, url: `${chosen.url}${sep}from_notif=${encodeURIComponent(chosen.tag)}` };
}

export default async function handler(req, res) {
  // Public HMAC-signed 1-click email unsubscribe link
  if (req.query?.action === "unsubscribe") {
    await handleRetentionUnsubscribe(req, res);
    return;
  }

  // Founder-authenticated 1-tap New Year 2027 Q Email Blast & Live Stats
  if (req.query?.action === "ny2027_blast" || req.query?.action === "ny2027_stats") {
    const verified = await verifySupabaseBearerToken(req);
    const verifiedEmail = String(verified?.user?.email || "").trim().toLowerCase();
    const founderEmails = new Set(["taiwooloyedewrites@gmail.com", "favourwrites@gmail.com"]);
    if (!verifiedEmail || !founderEmails.has(verifiedEmail)) {
      res.status(401).json({ error: "Founder authentication required." });
      return;
    }
    try {
      if (req.query?.action === "ny2027_stats") {
        const stats = await getNewYear2027QStats({ apiKey: SUPABASE_SERVICE_ROLE_KEY });
        res.status(200).json(stats);
        return;
      }
      const result = await runNewYear2027QBlast({ apiKey: SUPABASE_SERVICE_ROLE_KEY, dryRun: req.query?.dry === "1" });
      res.status(200).json(result);
    } catch (err) {
      res.status(500).json({ error: String(err?.message || "New Year blast failed") });
    }
    return;
  }

  const secret = process.env.CRON_SECRET;
  const auth = req.headers.authorization || "";
  const isVercelCron = req.headers["x-vercel-cron"] === "1";
  if (secret && !isVercelCron && auth !== `Bearer ${secret}`) {
    await reportSecurityEvent({
      req,
      eventType: "unauthorized_cron_probe",
      severity: "high",
      endpoint: "/api/send-notifications",
      summary: "Unauthorized attempt to trigger scheduled push notifications with invalid CRON_SECRET.",
    });
    res.status(401).json({ error: "Unauthorized cron trigger" });
    return;
  }

  // Allow direct manual/scheduled silent-abuse audit via ?mode=security_audit
  if (req.query?.mode === "security_audit") {
    const audit = await runSilentAbuseAudit(req);
    res.status(200).json(audit);
    return;
  }

  // Allow direct manual trigger or dry-run of retention emails via ?mode=retention_emails(&dryRun=1)
  if (req.query?.mode === "retention_emails") {
    const emailSummary = await runRetentionEmailSweep({ dryRun: req.query?.dryRun === "1" });
    res.status(200).json(emailSummary);
    return;
  }

  const watHour = getCurrentWatHour();
  const watMinute = new Date().getUTCMinutes();

  // Piggyback automatic daily silent-abuse sweep at 7:00 AM WAT inside the existing hourly cron (zero extra setup)
  if (req.query?.mode === "hourly" && watHour === 7) {
    await runSilentAbuseAudit(req).catch(() => {});
  }
  // Quiet hours guardrail: never disturb students between 10:00 PM and 5:25 AM WAT
  // (Morning warmup opens at 5:30 AM – 6:30 AM WAT when Nigerian students wake up!)
  if (watHour >= 22 || watHour < 5 || (watHour === 5 && watMinute < 25)) {
    res.status(200).json({ skipped: true, reason: "quiet_hours_wat", watHour, watMinute });
    return;
  }

  const vapidPublic = process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || "";
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY || "";
  const vapidSubject = process.env.VAPID_SUBJECT || "mailto:hello@crediq.com.ng";

  if (!vapidPublic || !vapidPrivate) {
    console.error("[push-dispatch] Missing VAPID configuration.");
    await reportSecurityEvent({
      req,
      eventType: "push_dispatch_missing_vapid_config",
      severity: "critical",
      endpoint: "/api/send-notifications",
      summary: "Push notifications cannot be sent because VAPID configuration is missing.",
      metadata: { hasPublicKey: Boolean(vapidPublic), hasPrivateKey: Boolean(vapidPrivate) },
      notifyTelegram: true,
    });
    res.status(500).json({ error: "Missing VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY" });
    return;
  }

  const apiKey = SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY;
  if (!SUPABASE_SERVICE_ROLE_KEY) {
    console.error("[push-dispatch] Missing Supabase service-role configuration.");
    await reportSecurityEvent({
      req,
      eventType: "push_dispatch_missing_service_role",
      severity: "critical",
      endpoint: "/api/send-notifications",
      summary: "Push notifications cannot query subscriptions because the Supabase service-role key is missing.",
      notifyTelegram: true,
    });
    res.status(500).json({ error: "Missing SUPABASE_SERVICE_ROLE_KEY" });
    return;
  }

  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

  try {
    // In hourly mode, fetch all enabled subscribers and match per-student personalized slots:
    //   1. Morning Warmup: 5:30 – 6:30 AM WAT (staggered between hour 5 and hour 6)
    //   2. Afternoon Check-in: staggered across 2 PM – 4 PM WAT (hours 14, 15, 16)
    //   3. Student's Personal Peak Hour (learned from real learning_sessions, fallback study_hour_wat / 7 PM)
    //   4. Night Streak-Saver: 9 PM WAT (hour 21)
    const isHourlyMode = req.query?.mode === "hourly";
    const filter = `enabled=eq.true`;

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
      const detail = await subsRes.text().catch(() => "");
      console.error("[push-dispatch] Subscription query failed:", subsRes.status, detail.slice(0, 240));
      await reportSecurityEvent({
        req,
        eventType: "push_dispatch_subscription_query_failed",
        severity: "high",
        endpoint: "/api/send-notifications",
        summary: `Push dispatcher could not load subscriptions (HTTP ${subsRes.status}).`,
        metadata: { statusCode: subsRes.status, detail: detail.slice(0, 240) },
        notifyTelegram: true,
      });
      res.status(502).json({ error: "Failed to query push_subscriptions", detail });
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
        // 3.5-hour spacing allows up to 4 smart nudges/day (8 AM, 2 PM, 7 PM, 9 PM) without spamming
        if (hoursSince < 3.5) return false;
      }
      return true;
    });

    // Batch-fetch live learner context from verified Supabase tables:
    //   - learner_profiles (id, display_name, subjects, updated_at)
    //   - learning_paths (learner_id, exam_id, status)
    //   - learning_sessions (learner_id, started_at, ended_at, status, provenance — last 14 days)
    const insightsByLearner = {};
    const todayWat = getWatDateKey(nowMs);
    const fourteenDaysAgoIso = new Date(nowMs - 14 * 86400000).toISOString();
    const sevenDaysAgoMs = nowMs - 7 * 86400000;
    const learnerIds = [...new Set(eligible.map((s) => s.learner_id).filter(Boolean))];
    if (learnerIds.length > 0) {
      const idFilter = `in.(${learnerIds.map((id) => encodeURIComponent(id)).join(",")})`;
      const [profilesRes, pathsRes, sessionsRes] = await Promise.all([
        fetch(
          `${SUPABASE_URL}/rest/v1/learner_profiles?select=id,display_name,subjects,updated_at&id=${idFilter}&limit=500`,
          { headers: { apikey: apiKey, Authorization: `Bearer ${apiKey}` } }
        ).catch(() => null),
        fetch(
          `${SUPABASE_URL}/rest/v1/learning_paths?select=learner_id,exam_id,status,updated_at&learner_id=${idFilter}&status=eq.ACTIVE&limit=500`,
          { headers: { apikey: apiKey, Authorization: `Bearer ${apiKey}` } }
        ).catch(() => null),
        fetch(
          `${SUPABASE_URL}/rest/v1/learning_sessions?select=learner_id,started_at,ended_at,status,provenance&learner_id=${idFilter}&started_at=gte.${encodeURIComponent(fourteenDaysAgoIso)}&order=started_at.desc&limit=1000`,
          { headers: { apikey: apiKey, Authorization: `Bearer ${apiKey}` } }
        ).catch(() => null),
      ]);

      const profiles = profilesRes?.ok ? await profilesRes.json().catch(() => []) : [];
      const paths = pathsRes?.ok ? await pathsRes.json().catch(() => []) : [];
      const sessions = sessionsRes?.ok ? await sessionsRes.json().catch(() => []) : [];

      const activeExamByLearner = {};
      for (const lp of Array.isArray(paths) ? paths : []) {
        if (!lp?.learner_id || activeExamByLearner[lp.learner_id]) continue;
        const rawExam = String(lp.exam_id || "").toUpperCase();
        activeExamByLearner[lp.learner_id] = rawExam.includes("JAMB") ? "JAMB" : rawExam.includes("JUPEB") ? "JUPEB" : "JAMB";
      }

      for (const p of Array.isArray(profiles) ? profiles : []) {
        const rawName = String(p.display_name || "").trim();
        const first = rawName && !/^(learner|student|guest)$/i.test(rawName) ? rawName.split(" ")[0] : "";
        const exam = activeExamByLearner[p.id] || (p.subjects?.JAMB?.length ? "JAMB" : p.subjects?.JUPEB?.length ? "JUPEB" : "");
        const fallbackDaysInactive = p.updated_at
          ? Math.max(0, Math.floor((nowMs - new Date(p.updated_at).getTime()) / 86400000))
          : 0;
        insightsByLearner[p.id] = {
          firstName: first,
          exam,
          daysToExam: exam ? getExamDaysLeft(exam) : null,
          daysInactive: fallbackDaysInactive,
          studiedToday: false,
          recentStudyDays: 0,
          enrolledSubjects: extractEnrolledSubjects(p.subjects, exam || "JAMB"),
          weakSubject: null,
          weakTopic: null,
          weakAccuracy: null,
          untouchedSubject: null,
          pausedSubject: null,
          pausedTopic: null,
          pausedMode: null,
        };
      }

      const touchedByLearner = {};
      const studyDaysByLearner = {};
      const latestSessionMsByLearner = {};
      const hourCountsByLearner = {};
      const fortyEightHoursAgoMs = nowMs - 48 * 3600000;

      for (const sess of Array.isArray(sessions) ? sessions : []) {
        const lid = sess?.learner_id;
        if (!lid) continue;
        const prov = sess.provenance && typeof sess.provenance === "object" ? sess.provenance : {};
        const startMs = sess.started_at ? new Date(sess.started_at).getTime() : 0;

        if (!insightsByLearner[lid]) {
          insightsByLearner[lid] = {
            firstName: "",
            exam: activeExamByLearner[lid] || String(prov.examCode || "").toUpperCase() || "",
            daysToExam: null,
            daysInactive: 0,
            studiedToday: false,
            recentStudyDays: 0,
            enrolledSubjects: [],
            weakSubject: null,
            weakTopic: null,
            weakAccuracy: null,
            untouchedSubject: null,
            pausedSubject: null,
            pausedTopic: null,
            pausedMode: null,
          };
        }

        // Detect unfinished/paused Study or Practice session started within the last 48h
        const sessStatus = String(sess.status || "").toLowerCase();
        const isPaused =
          (!sess.ended_at || ["in_progress", "paused", "started", "active", "abandoned"].includes(sessStatus)) &&
          sessStatus !== "completed" &&
          startMs >= fortyEightHoursAgoMs;
        if (isPaused && !insightsByLearner[lid].pausedSubject) {
          const pSub = String(prov.subject || prov.subjectName || "").trim();
          const pTopic = String(prov.topic || prov.topicName || "").trim();
          const pMode = String(prov.mode || "").toLowerCase().includes("study") || String(prov.mode || "").toLowerCase().includes("note")
            ? "study"
            : "practice";
          if (pSub) {
            insightsByLearner[lid].pausedSubject = pSub;
            insightsByLearner[lid].pausedTopic = pTopic || null;
            insightsByLearner[lid].pausedMode = pMode;
          }
        }
        const entry = insightsByLearner[lid];

        if (startMs > 0) {
          if (!latestSessionMsByLearner[lid] || startMs > latestSessionMsByLearner[lid]) {
            latestSessionMsByLearner[lid] = startMs;
          }
          const sessWatHour = (new Date(startMs).getUTCHours() + 1) % 24;
          if (sessWatHour >= 5 && sessWatHour <= 21) {
            if (!hourCountsByLearner[lid]) hourCountsByLearner[lid] = {};
            hourCountsByLearner[lid][sessWatHour] = (hourCountsByLearner[lid][sessWatHour] || 0) + 1;
          }
          const sessWatDay = getWatDateKey(startMs);
          if (sessWatDay === todayWat) {
            entry.studiedToday = true;
          }
          if (startMs >= sevenDaysAgoMs) {
            if (!studyDaysByLearner[lid]) studyDaysByLearner[lid] = new Set();
            studyDaysByLearner[lid].add(sessWatDay);
          }
        }

        const subj = String(prov.subject || prov.subjectName || "").trim();
        if (subj) {
          if (!touchedByLearner[lid]) touchedByLearner[lid] = new Set();
          touchedByLearner[lid].add(subj.toLowerCase());
        }

        const acc =
          typeof prov.pct === "number"
            ? prov.pct
            : typeof prov.accuracy === "number"
            ? prov.accuracy
            : typeof prov.score === "number" && typeof prov.total === "number" && prov.total > 0
            ? Math.round((prov.score / prov.total) * 100)
            : null;
        if (subj && acc !== null && !Number.isNaN(acc)) {
          if (entry.weakAccuracy === null || acc < entry.weakAccuracy) {
            entry.weakSubject = subj;
            entry.weakTopic = String(prov.topic || prov.topicTitle || "").trim() || null;
            entry.weakAccuracy = acc;
          }
        }
      }

      for (const id of Object.keys(insightsByLearner)) {
        const entry = insightsByLearner[id];
        if (latestSessionMsByLearner[id]) {
          entry.daysInactive = Math.max(0, Math.floor((nowMs - latestSessionMsByLearner[id]) / 86400000));
        }
        entry.recentStudyDays = studyDaysByLearner[id] ? studyDaysByLearner[id].size : 0;
        const touched = touchedByLearner[id] || new Set();
        const untouched = (entry.enrolledSubjects || []).find(
          (subj) => !touched.has(String(subj).toLowerCase())
        );
        if (untouched) entry.untouchedSubject = untouched;

        // Learn personal peak study hour from real session history
        const hCounts = hourCountsByLearner[id];
        if (hCounts) {
          let bestH = null;
          let bestC = 0;
          for (const [hStr, cnt] of Object.entries(hCounts)) {
            if (cnt > bestC) {
              bestC = cnt;
              bestH = Number(hStr);
            }
          }
          entry.peakStudyHourWat = bestH;
        }
      }
    }

    // Per-student personalized slot + 4-day fatigue dial-back.
    // Studying today is NOT a reason to suppress useful reminders; use the learning
    // context to personalize the message instead of making the student ineligible.
    const dayOfYear = Math.floor(nowMs / 86400000);
    const studiedTodayStillEligible = eligible.filter((sub) => {
      const insight = sub.learner_id ? insightsByLearner[sub.learner_id] : null;
      return insight?.studiedToday === true;
    }).length;
    const toDispatch = eligible.filter((sub) => {
      const insight = sub.learner_id ? insightsByLearner[sub.learner_id] : null;

      // Fatigue dial-back: if inactive 4+ days, dial back to max 1 gentle nudge per 22h
      if (insight?.daysInactive >= 4 && sub.last_sent_at) {
        const hoursSince = (nowMs - new Date(sub.last_sent_at).getTime()) / 3600000;
        if (hoursSince < 22) return false;
      }

      if (!isHourlyMode) return true;

      // Deterministic daily human jitter per subscriber (unpredictable, never same minute/hour every day)
      let h = dayOfYear;
      const seedStr = String(sub.id || sub.learner_id || "");
      for (let i = 0; i < seedStr.length; i += 1) {
        h = (h * 31 + seedStr.charCodeAt(i)) >>> 0;
      }
      const morningHour = h % 2 === 0 ? 5 : 6; // 5:30 – 6:30 AM WAT
      const afternoonHour = 14 + (h % 3);      // 2 PM, 3 PM, or 4 PM WAT
      const peakHour =
        typeof insight?.peakStudyHourWat === "number"
          ? insight.peakStudyHourWat
          : Number(sub.study_hour_wat ?? 19);
      const nightHour = 21;                    // 9 PM WAT

      // Catch-up safety net: if the morning 5–6 AM slot was missed (e.g. cron jitter) and nothing was sent today yet,
      // allow 7 AM WAT to deliver the morning warmup cleanly.
      const sentToday = sub.last_sent_at && getWatDateKey(sub.last_sent_at) === todayWat;
      const morningCatchup = watHour === 7 && !sentToday;

      return (
        watHour === morningHour ||
        morningCatchup ||
        watHour === afternoonHour ||
        watHour === peakHour ||
        watHour === nightHour
      );
    });
    // Retained as a zero-valued compatibility metric; this suppression was removed.
    const suppressedStudiedToday = 0;

    let sent = 0;
    let failed = 0;
    let removedExpired = 0;
    let inboxWriteAccepted = 0;
    let inboxWriteFailed = 0;
    const failureStatusCounts = {};
    const failureSamples = [];
    const nowIso = new Date().toISOString();

    await Promise.allSettled(
      toDispatch.map(async (sub) => {
        const insight = sub.learner_id ? insightsByLearner[sub.learner_id] || null : null;
        const payloadData = buildQNotificationPayload(sub, watHour, insight);
        const payload = JSON.stringify(payloadData);
        try {
          // Persist the notification before attempting Web Push. This is the durable
          // catch-up copy shown in the learner's CrediQ inbox after reconnecting.
          // The unique (user_id, dedupe_key) constraint prevents duplicates across
          // multiple devices and retries within the same scheduled slot.
          const dedupeKey = `push:${todayWat}:${watHour}:${payloadData.tag || "crediq-reminder"}`;
          const inboxRes = await fetch(
            `${SUPABASE_URL}/rest/v1/user_notifications?on_conflict=user_id,dedupe_key`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                apikey: apiKey,
                Authorization: `Bearer ${apiKey}`,
                Prefer: "resolution=ignore-duplicates,return=minimal",
              },
              body: JSON.stringify({
                user_id: sub.learner_id,
                title: payloadData.title,
                body: payloadData.body,
                url: payloadData.url || "/",
                tag: payloadData.tag || "crediq-reminder",
                dedupe_key: dedupeKey,
              }),
            }
          );
          if (!inboxRes.ok) {
            const detail = await inboxRes.text().catch(() => "");
            const inboxError = new Error(`Notification inbox write failed (HTTP ${inboxRes.status}): ${detail.slice(0, 160)}`);
            inboxError.inboxWriteFailure = true;
            throw inboxError;
          }
          inboxWriteAccepted += 1;

          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
            { TTL: 2419200, urgency: "high" } // Keep queued pushes available for up to 28 days while a device is offline.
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
          if (err?.inboxWriteFailure) inboxWriteFailed += 1;
          const statusCode = Number(err?.statusCode) || 0;
          const statusLabel = statusCode ? String(statusCode) : err?.inboxWriteFailure ? "inbox_write" : "unknown";
          failureStatusCounts[statusLabel] = (failureStatusCounts[statusLabel] || 0) + 1;
          if (failureSamples.length < 3) {
            failureSamples.push({ statusCode: statusCode || null, message: String(err?.message || "Unknown Web Push error").slice(0, 180) });
          }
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

    const dispatchSummary = {
      watHour,
      matchedSubscriptions: Array.isArray(subs) ? subs.length : 0,
      eligibleForPush: eligible.length,
      scheduledForDispatch: toDispatch.length,
      suppressedStudiedToday,
      inboxWriteAccepted,
      inboxWriteFailed,
      sent,
      failed,
      removedExpired,
      failureStatusCounts,
    };
    console.info("[push-dispatch] run complete", JSON.stringify(dispatchSummary));

    if (failed > 0) {
      const actionableFailures = Math.max(0, failed - removedExpired);
      console.warn("[push-dispatch] Web Push delivery failures:", JSON.stringify({
        ...dispatchSummary,
        actionableFailures,
        failureSamples,
      }));

      // 404/410 responses mean a browser push endpoint has expired or been
      // unsubscribed. Those subscriptions are already removed above, so a
      // single stale endpoint is routine cleanup, not a production incident.
      // Keep it in security_events for audit, but page Telegram only for
      // failures that remain after expired endpoints have been excluded.
      await reportSecurityEvent({
        req,
        eventType: "push_dispatch_delivery_failures",
        severity: actionableFailures >= 3 ? "critical" : actionableFailures > 0 ? "high" : "warning",
        endpoint: "/api/send-notifications",
        summary: `Web Push delivery failed for ${failed} subscription(s); ${sent} succeeded, ${removedExpired} expired subscription(s) were removed, and ${actionableFailures} actionable failure(s) remain.`,
        metadata: { ...dispatchSummary, actionableFailures, failureSamples },
        notifyTelegram: actionableFailures > 0,
      });
    }

    // Piggyback automated Day 2 / Day 4 / Weekly / Day 14 Brevo retention emails on the daily 7 PM WAT run
    let retentionEmails = null;
    if (watHour === 19 || isVercelCron) {
      retentionEmails = await runRetentionEmailSweep({ apiKey }).catch((e) => ({
        ok: false,
        error: String(e?.message || "Retention email sweep failed").slice(0, 180),
      }));
    }

    res.status(200).json({ ok: true, ...dispatchSummary, retentionEmails });
  } catch (err) {
    console.error("[push-dispatch] Fatal dispatcher error:", err?.message || err);
    await reportSecurityEvent({
      req,
      eventType: "push_dispatch_fatal_error",
      severity: "critical",
      endpoint: "/api/send-notifications",
      summary: `Push notification dispatcher crashed: ${String(err?.message || "Unknown error").slice(0, 220)}`,
      notifyTelegram: true,
    });
    res.status(500).json({ error: err?.message || "Notification dispatch failed" });
  }
}
