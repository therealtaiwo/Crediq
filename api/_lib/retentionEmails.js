import crypto from "node:crypto";
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } from "./supabaseAdmin.js";

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";
const SENDER_EMAIL = process.env.BREVO_SENDER_EMAIL || "hello@crediq.com.ng";
const SENDER_NAME = process.env.BREVO_SENDER_NAME || "Taiwo from CrediQ";
const APP_ORIGIN = "https://crediq.com.ng";
const MAX_EMAILS_PER_RUN = 120;

function getHmacSecret() {
  return process.env.CRON_SECRET || SUPABASE_SERVICE_ROLE_KEY || "";
}

export function signUnsubscribeToken(learnerId) {
  const secret = getHmacSecret();
  if (!secret || !learnerId) return "";
  return crypto
    .createHmac("sha256", secret)
    .update(`unsub:${learnerId}`)
    .digest("hex")
    .slice(0, 32);
}

export function verifyUnsubscribeToken(learnerId, sig) {
  const expected = signUnsubscribeToken(learnerId);
  if (!expected || !sig || expected.length !== String(sig).length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(sig)));
  } catch {
    return false;
  }
}

export async function handleRetentionUnsubscribe(req, res) {
  const uid = String(req.query?.uid || "").trim();
  const sig = String(req.query?.sig || "").trim();
  if (!uid || !verifyUnsubscribeToken(uid, sig)) {
    res.status(400).setHeader("Content-Type", "text/html; charset=utf-8").send(
      `<!doctype html><html><body style="font-family:system-ui,sans-serif;max-width:480px;margin:48px auto;padding:24px;color:#0B4644;"><h2>Invalid unsubscribe link</h2><p>This link is invalid or expired. Reply <strong>STOP</strong> to any CrediQ email and we will remove you immediately.</p></body></html>`
    );
    return;
  }

  const apiKey = SUPABASE_SERVICE_ROLE_KEY;
  if (apiKey) {
    await fetch(`${SUPABASE_URL}/rest/v1/learner_profiles?id=eq.${encodeURIComponent(uid)}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ email_unsubscribed: true }),
    }).catch(() => {});
  }

  res.status(200).setHeader("Content-Type", "text/html; charset=utf-8").send(
    `<!doctype html><html><body style="font-family:system-ui,sans-serif;max-width:480px;margin:48px auto;padding:24px;color:#0B4644;background:#FFFCF3;"><h2>You're unsubscribed</h2><p>You won't receive study reminder emails from CrediQ anymore. Your CrediQ account and progress remain completely untouched.</p><p><a href="${APP_ORIGIN}" style="color:#0B4644;font-weight:700;">Return to CrediQ →</a></p></body></html>`
  );
}

function getExamDaysLeft(exam) {
  const code = String(exam || "JAMB").toUpperCase();
  const targetIso =
    code === "JUPEB"
      ? process.env.VITE_JUPEB_EXAM_START_DATE || "2027-08-02T08:00:00.000Z"
      : process.env.VITE_JAMB_EXAM_START_DATE || "2027-04-17T08:00:00.000Z";
  const diffMs = new Date(targetIso).getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / 86400000));
}

function getFirstName(displayName) {
  const raw = String(displayName || "").trim();
  if (!raw || raw.includes("@")) return "Scholar";
  const word = raw.split(/\s+/)[0].replace(/[^A-Za-z'-]/g, "");
  if (!word || word.length < 2) return "Scholar";
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function extractTrackAndSubjects(rawSubjects) {
  if (!rawSubjects) return { exam: "JAMB", subjects: ["Use of English"] };
  if (Array.isArray(rawSubjects)) {
    const clean = rawSubjects.filter(Boolean);
    return { exam: "JAMB", subjects: clean.length ? clean : ["Use of English"] };
  }
  if (typeof rawSubjects === "object") {
    const jamb = Array.isArray(rawSubjects.JAMB) ? rawSubjects.JAMB.filter(Boolean) : [];
    const jupeb = Array.isArray(rawSubjects.JUPEB) ? rawSubjects.JUPEB.filter(Boolean) : [];
    if (jupeb.length > 0 && jamb.length === 0) return { exam: "JUPEB", subjects: jupeb };
    if (jamb.length > 0) return { exam: "JAMB", subjects: jamb };
    if (jupeb.length > 0) return { exam: "JUPEB", subjects: jupeb };
  }
  return { exam: "JAMB", subjects: ["Use of English"] };
}

function getIsoWeekKey(date = new Date()) {
  const wat = new Date(date.getTime() + 3600000);
  const target = new Date(Date.UTC(wat.getUTCFullYear(), wat.getUTCMonth(), wat.getUTCDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((target - yearStart) / 86400000) + 1) / 7);
  return `${target.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildMinimalHtml({ paragraphs, ctaLabel, ctaUrl, psLine, unsubUrl }) {
  const bodyHtml = paragraphs
    .map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1A2E2B;">${p}</p>`)
    .join("");
  const psHtml = psLine
    ? `<p style="margin:18px 0 0;font-size:13.5px;line-height:1.5;color:#56645E;"><em>${psLine}</em></p>`
    : "";
  return `<!doctype html>
<html>
<body style="margin:0;padding:20px 14px;background:#FFFFFF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1A2E2B;">
  <div style="max-width:540px;margin:0 auto;">
    ${bodyHtml}
    <p style="margin:20px 0 6px;">
      <a href="${ctaUrl}" style="display:inline-block;padding:12px 20px;background:#0B4644;color:#FFFFFF;text-decoration:none;border-radius:10px;font-weight:700;font-size:14.5px;">${escapeHtml(ctaLabel)}</a>
    </p>
    ${psHtml}
    <hr style="border:none;border-top:1px solid #EAECE8;margin:28px 0 14px;" />
    <p style="margin:0;font-size:12px;color:#7A8782;">
      Sent by Taiwo at <a href="${APP_ORIGIN}" style="color:#0B4644;text-decoration:none;">CrediQ</a> ·
      <a href="${unsubUrl}" style="color:#7A8782;">Unsubscribe from study reminders</a>
    </p>
  </div>
</body>
</html>`;
}

function buildEmailContent(type, ctx) {
  const { firstName, exam, daysLeft, uni, course, lastSubject, nextSubject, touchedCount, totalSubjects, weekActivities, unsubUrl } = ctx;
  const uniLabel = uni && uni !== "Other" ? uni : "";
  const courseLabel = course && course !== "Other" ? course : "";
  const uniCourse = uniLabel && courseLabel ? `${uniLabel} ${courseLabel}` : (uniLabel || courseLabel);

  if (type === "day2_active") {
    const subject = uniLabel
      ? `${firstName}, ${lastSubject} alone won't get you into ${uniLabel}`
      : `${firstName}, ${lastSubject} alone won't carry your ${exam}`;
    const ctaUrl = `${APP_ORIGIN}/?ref=EMAIL_D2_ACTIVE`;
    const paragraphs = [
      `${escapeHtml(firstName)},`,
      `You started with <strong>${escapeHtml(lastSubject)}</strong> yesterday — nice work.`,
      `Here's the honest problem though: <strong>${escapeHtml(nextSubject)}</strong> is still sitting at 0 on your ${exam} Readiness Score. And you know how it goes — one weak subject is usually what pulls a 290 JAMB candidate down to 215 (or drops a JUPEB candidate from 14 pts to 9).`,
      `You don't need to sit for 3 hours straight. Open Chrome, answer <strong>5 quick ${escapeHtml(nextSubject)} questions</strong> (free — no ₦1 needed), and if you miss any one, Q explains why right there instead of just flashing "Wrong — Answer B."`,
    ];
    return {
      subject,
      ctaLabel: `Do 5 ${nextSubject} Questions (2 Mins)`,
      ctaUrl,
      html: buildMinimalHtml({ paragraphs, ctaLabel: `Do 5 ${nextSubject} Questions (2 Mins)`, ctaUrl, unsubUrl }),
      text: `${firstName},\n\nYou started with ${lastSubject} yesterday — nice work.\n\nHere's the honest problem though: ${nextSubject} is still sitting at 0 on your ${exam} Readiness Score. One weak subject is usually what pulls a 290 JAMB candidate down to 215 (or drops a JUPEB candidate from 14 pts to 9).\n\nYou don't need to sit for 3 hours straight. Open Chrome, answer 5 quick ${nextSubject} questions (free), and Q will explain any one you miss:\n${ctaUrl}\n\nUnsubscribe: ${unsubUrl}`,
    };
  }

  if (type === "day2_idle") {
    const subject = `${firstName}, honest question about your ${exam}`;
    const ctaUrl = `${APP_ORIGIN}/?ref=EMAIL_D2_IDLE`;
    const paragraphs = [
      `${escapeHtml(firstName)},`,
      `Ever opened your textbook to read, and 10 minutes later you're tired, confused, or already back on your phone?`,
      `You're not dull. Most past-question apps just show "Wrong — Answer B" and move on, so reading feels frustrating. We built CrediQ for students who want short visual lessons and <strong>5 quick questions at a time</strong> where Q actually explains why you missed a question.`,
      `Your <strong>${escapeHtml(nextSubject)}</strong> questions are already waiting for you (free — don't pay ₦1 until you see it click for your own brain).`,
    ];
    return {
      subject,
      ctaLabel: `Try 5 ${nextSubject} Questions Free`,
      ctaUrl,
      html: buildMinimalHtml({ paragraphs, ctaLabel: `Try 5 ${nextSubject} Questions Free`, ctaUrl, unsubUrl }),
      text: `${firstName},\n\nEver opened your textbook to read, and 10 minutes later you're tired, confused, or already back on your phone?\n\nYou're not dull. Most past-question apps just show "Wrong — Answer B" and move on. We built CrediQ for short visual lessons and 5 quick questions at a time where Q explains why.\n\nYour ${nextSubject} questions are waiting free:\n${ctaUrl}\n\nUnsubscribe: ${unsubUrl}`,
    };
  }

  if (type === "day4_reality") {
    const subject = uniCourse
      ? `${daysLeft} days to ${exam} — ${uniCourse} won't wait, ${firstName}`
      : `${daysLeft} days to ${exam} — don't find out your weak topic on result day`;
    const ctaUrl = `${APP_ORIGIN}/?ref=EMAIL_D4_REALITY`;
    const paragraphs = [
      `${escapeHtml(firstName)},`,
      `<strong>${daysLeft} days left to ${exam}.</strong>`,
      `Most people who score 195 in JAMB or 9 points in JUPEB aren't dull — they just didn't know which exact topic was dragging their grade down until the result came out.`,
      `You haven't touched <strong>${escapeHtml(nextSubject)}</strong> in 4 days. Give it just <strong>5 quick questions tonight</strong> (takes 2 minutes in Chrome, free), see your real level, and fix what's weak before it's too late.`,
    ];
    const psLine = "P.S. Honest note: CrediQ needs small data because Q explains every mistake live. If anything gave you trouble, reply here — Taiwo reads every reply.";
    return {
      subject,
      ctaLabel: `Check My ${nextSubject} Level Tonight`,
      ctaUrl,
      html: buildMinimalHtml({ paragraphs, ctaLabel: `Check My ${nextSubject} Level Tonight`, ctaUrl, psLine, unsubUrl }),
      text: `${firstName},\n\n${daysLeft} days left to ${exam}.\n\nMost people who score 195 in JAMB or 9 points in JUPEB aren't dull — they just didn't know which exact topic was dragging their grade down until the result came out.\n\nGive ${nextSubject} just 5 quick questions tonight (2 mins, free):\n${ctaUrl}\n\n${psLine}\n\nUnsubscribe: ${unsubUrl}`,
    };
  }

  if (type === "weekly_digest") {
    const subject = `${firstName}, your ${exam} week: ${touchedCount}/${totalSubjects} subjects tested (${daysLeft}d left)`;
    const ctaUrl = `${APP_ORIGIN}/?ref=EMAIL_WEEKLY`;
    const paragraphs = [
      `${escapeHtml(firstName)},`,
      `Here's your real CrediQ check-in with <strong>${daysLeft} days left to ${exam}</strong>:`,
      `• Completed this week: <strong>${weekActivities} study/practice session${weekActivities === 1 ? "" : "s"}</strong><br/>• Subjects tested so far: <strong>${touchedCount} of ${totalSubjects}</strong><br/>• Next subject to push: <strong>${escapeHtml(nextSubject)}</strong>`,
      `Keep the momentum going this week — 10 focused minutes a day beats panic revision every time.`,
    ];
    return {
      subject,
      ctaLabel: `Start This Week With ${nextSubject} →`,
      ctaUrl,
      html: buildMinimalHtml({ paragraphs, ctaLabel: `Start This Week With ${nextSubject} →`, ctaUrl, unsubUrl }),
      text: `${firstName},\n\nYour CrediQ weekly check-in (${daysLeft} days left to ${exam}):\n- Completed this week: ${weekActivities} session(s)\n- Subjects tested: ${touchedCount} of ${totalSubjects}\n- Next subject to push: ${nextSubject}\n\nStart this week with ${nextSubject}: ${ctaUrl}\n\nUnsubscribe: ${unsubUrl}`,
    };
  }

  // day14_winback
  const subject = uniLabel
    ? `${daysLeft} days to ${exam}, ${firstName} — still aiming for ${uniLabel}?`
    : `${daysLeft} days left to ${exam}, ${firstName} — quick reset?`;
  const ctaUrl = `${APP_ORIGIN}/?ref=EMAIL_D14_WINBACK`;
  const paragraphs = [
    `${escapeHtml(firstName)},`,
    `It's been 2 weeks since your last session on CrediQ — and there are now <strong>${daysLeft} days left to ${exam}</strong>.`,
    `No guilt, no long restart needed. Open Chrome, knock out <strong>5 real ${escapeHtml(nextSubject)} questions</strong> with Q explaining every step, and get your rhythm back tonight.`,
  ];
  const psLine = "P.S. Reply if you ran into any issue on CrediQ — Taiwo reads every message.";
  return {
    subject,
    ctaLabel: `Restart With 5 ${nextSubject} Questions →`,
    ctaUrl,
    html: buildMinimalHtml({ paragraphs, ctaLabel: `Restart With 5 ${nextSubject} Questions →`, ctaUrl, psLine, unsubUrl }),
    text: `${firstName},\n\nIt's been 2 weeks since your last session on CrediQ — and there are now ${daysLeft} days left to ${exam}.\n\nOpen Chrome, knock out 5 real ${nextSubject} questions with Q explaining every step:\n${ctaUrl}\n\n${psLine}\n\nUnsubscribe: ${unsubUrl}`,
  };
}

async function sendViaBrevo({ brevoKey, toEmail, toName, subject, html, text, unsubUrl, senderName = SENDER_NAME, tags = [] }) {
  const res = await fetch(BREVO_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": brevoKey,
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: senderName, email: SENDER_EMAIL },
      replyTo: { name: SENDER_NAME, email: SENDER_EMAIL },
      to: [{ email: toEmail, name: toName }],
      subject,
      htmlContent: html,
      textContent: text,
      ...(Array.isArray(tags) && tags.length > 0 ? { tags } : {}),
      headers: {
        "List-Unsubscribe": `<${unsubUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.message || `Brevo HTTP ${res.status}`);
  }
  return body?.messageId || null;
}

export async function runRetentionEmailSweep({ apiKey = SUPABASE_SERVICE_ROLE_KEY, dryRun = false } = {}) {
  const brevoKey = process.env.BREVO_API_KEY;
  if (!brevoKey && !dryRun) {
    return { skipped: true, reason: "BREVO_API_KEY not configured" };
  }
  if (!apiKey) {
    return { skipped: true, reason: "SUPABASE_SERVICE_ROLE_KEY missing" };
  }

  const headers = { apikey: apiKey, Authorization: `Bearer ${apiKey}` };
  const nowMs = Date.now();
  const watNow = new Date(nowMs + 3600000);
  const isSundayWat = watNow.getUTCDay() === 0;
  const weekKey = getIsoWeekKey(new Date(nowMs));
  const since30dIso = new Date(nowMs - 30 * 86400000).toISOString();

  const [profilesRes, sessionsRes, activityRes, logsRes] = await Promise.all([
    fetch(
      `${SUPABASE_URL}/rest/v1/learner_profiles?select=id,email,display_name,course,target_university,subjects,created_at,is_test_account,email_unsubscribed&email=not.is.null&is_test_account=is.false&email_unsubscribed=is.false&order=created_at.desc&limit=500`,
      { headers }
    ),
    fetch(
      `${SUPABASE_URL}/rest/v1/learning_sessions?select=learner_id,created_at,provenance&created_at=gte.${encodeURIComponent(since30dIso)}&limit=2000`,
      { headers }
    ),
    fetch(
      `${SUPABASE_URL}/rest/v1/learner_activity_events?select=learner_id,subject,created_at&created_at=gte.${encodeURIComponent(since30dIso)}&limit=2000`,
      { headers }
    ),
    fetch(
      `${SUPABASE_URL}/rest/v1/retention_email_logs?select=learner_id,dedupe_key&limit=3000`,
      { headers }
    ),
  ]);

  const profiles = profilesRes.ok ? await profilesRes.json() : [];
  const sessions = sessionsRes.ok ? await sessionsRes.json() : [];
  const activities = activityRes.ok ? await activityRes.json() : [];
  const logs = logsRes.ok ? await logsRes.json() : [];

  const sentSet = new Set(logs.map((l) => `${l.learner_id}:${l.dedupe_key}`));
  const activityByLearner = new Map();

  function addEvent(learnerId, ts, subject) {
    if (!learnerId || !ts) return;
    const ms = new Date(ts).getTime();
    if (Number.isNaN(ms)) return;
    let rec = activityByLearner.get(learnerId);
    if (!rec) {
      rec = { lastMs: 0, lastSubject: "", subjects: new Set(), count7d: 0, count14d: 0, total: 0 };
      activityByLearner.set(learnerId, rec);
    }
    rec.total += 1;
    if (ms >= nowMs - 7 * 86400000) rec.count7d += 1;
    if (ms >= nowMs - 14 * 86400000) rec.count14d += 1;
    if (subject) rec.subjects.add(String(subject));
    if (ms >= rec.lastMs) {
      rec.lastMs = ms;
      if (subject) rec.lastSubject = String(subject);
    }
  }

  for (const s of sessions) {
    addEvent(s.learner_id, s.created_at, s.provenance?.subject || "");
  }
  for (const a of activities) {
    addEvent(a.learner_id, a.created_at, a.subject || "");
  }

  const counts = { day2_active: 0, day2_idle: 0, day4_reality: 0, weekly_digest: 0, day14_winback: 0 };
  let sent = 0;
  let failed = 0;
  const errors = [];

  for (const p of profiles) {
    if (sent >= MAX_EMAILS_PER_RUN) break;
    const email = String(p.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) continue;

    const createdMs = new Date(p.created_at).getTime();
    if (Number.isNaN(createdMs)) continue;
    const hoursSinceSignup = (nowMs - createdMs) / 3600000;

    const act = activityByLearner.get(p.id) || { lastMs: 0, lastSubject: "", subjects: new Set(), count7d: 0, count14d: 0, total: 0 };
    const hoursSinceActive = act.lastMs > 0 ? (nowMs - act.lastMs) / 3600000 : Infinity;
    const hoursSinceTouch = Math.min(hoursSinceSignup, hoursSinceActive);

    let chosenType = null;
    let dedupeKey = null;

    if (hoursSinceSignup >= 24 && hoursSinceSignup <= 54 && hoursSinceActive >= 16 && !sentSet.has(`${p.id}:day2`)) {
      chosenType = act.total > 0 ? "day2_active" : "day2_idle";
      dedupeKey = "day2";
    } else if (hoursSinceSignup >= 72 && hoursSinceSignup <= 108 && hoursSinceActive >= 48 && !sentSet.has(`${p.id}:day4`)) {
      chosenType = "day4_reality";
      dedupeKey = "day4";
    } else if (isSundayWat && act.count14d > 0 && !sentSet.has(`${p.id}:weekly:${weekKey}`)) {
      chosenType = "weekly_digest";
      dedupeKey = `weekly:${weekKey}`;
    } else if (hoursSinceSignup >= 14 * 24 && hoursSinceTouch >= 14 * 24 && hoursSinceTouch <= 24 * 24 && !sentSet.has(`${p.id}:day14`)) {
      chosenType = "day14_winback";
      dedupeKey = "day14";
    }

    if (!chosenType || !dedupeKey) continue;

    const { exam, subjects } = extractTrackAndSubjects(p.subjects);
    const untested = subjects.find((s) => !act.subjects.has(s)) || subjects[0] || "Use of English";
    const lastSubject = act.lastSubject || subjects[0] || "Use of English";
    const unsubSig = signUnsubscribeToken(p.id);
    const unsubUrl = `${APP_ORIGIN}/api/send-notifications?action=unsubscribe&uid=${encodeURIComponent(p.id)}&sig=${encodeURIComponent(unsubSig)}`;

    const built = buildEmailContent(chosenType, {
      firstName: getFirstName(p.display_name),
      exam,
      daysLeft: getExamDaysLeft(exam),
      uni: p.target_university || "",
      course: p.course || "",
      lastSubject,
      nextSubject: untested,
      touchedCount: Math.min(act.subjects.size, subjects.length),
      totalSubjects: subjects.length || (exam === "JUPEB" ? 3 : 4),
      weekActivities: act.count7d,
      unsubUrl,
    });

    if (dryRun) {
      counts[chosenType] += 1;
      sent += 1;
      continue;
    }

    try {
      const msgId = await sendViaBrevo({
        brevoKey,
        toEmail: email,
        toName: getFirstName(p.display_name),
        subject: built.subject,
        html: built.html,
        text: built.text,
        unsubUrl,
      });

      await fetch(`${SUPABASE_URL}/rest/v1/retention_email_logs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: apiKey,
          Authorization: `Bearer ${apiKey}`,
          Prefer: "resolution=ignore-duplicates",
        },
        body: JSON.stringify({
          learner_id: p.id,
          email_type: chosenType,
          dedupe_key: dedupeKey,
          recipient_email: email,
          subject: built.subject,
          provider_message_id: msgId,
          status: "sent",
        }),
      }).catch(() => {});

      sentSet.add(`${p.id}:${dedupeKey}`);
      counts[chosenType] += 1;
      sent += 1;
    } catch (err) {
      failed += 1;
      if (errors.length < 5) {
        errors.push({ type: chosenType, message: String(err?.message || "Brevo error").slice(0, 140) });
      }
    }
  }

  // One-time New Year 2027 Q Blast for this-session students (Jan 1 – Jan 3, 2027, idempotent via ny_2027_q_v1)
  let newYear2027 = null;
  if (nowMs >= Date.parse("2027-01-01T00:00:00Z") && nowMs <= Date.parse("2027-01-04T00:00:00Z")) {
    newYear2027 = await runNewYear2027QBlast({ apiKey, dryRun }).catch((e) => ({
      ok: false,
      error: String(e?.message || "NY2027 blast error").slice(0, 160),
    }));
  }

  return { ok: true, dryRun, isSundayWat, sent, failed, counts, newYear2027, errors };
}

function detectStudentExamLabel(rawSubjects) {
  if (!rawSubjects || typeof rawSubjects !== "object" || Array.isArray(rawSubjects)) {
    return "JAMB";
  }
  const jamb = Array.isArray(rawSubjects.JAMB) ? rawSubjects.JAMB.filter(Boolean) : [];
  const jupeb = Array.isArray(rawSubjects.JUPEB) ? rawSubjects.JUPEB.filter(Boolean) : [];
  if (jamb.length > 0 && jupeb.length > 0) return "JAMB & JUPEB";
  if (jupeb.length > 0) return "JUPEB";
  return "JAMB";
}

function buildNewYear2027QEmail({ firstName, examLabel, unsubUrl }) {
  const safeName = escapeHtml(firstName || "Scholar");
  const safeExam = escapeHtml(examLabel || "JAMB");
  const subject = `Happy New Year, ${firstName || "Scholar"} — Q brought 2 big upgrades for 2027`;
  const ctaUrl = `${APP_ORIGIN}/?ref=EMAIL_NY2027_Q`;

  const html = `<!doctype html>
<html>
<body style="margin:0;padding:24px 12px;background:#FFFCF3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0B4644;">
  <div style="max-width:560px;margin:0 auto;">
    <div style="background:#0B4644;border-radius:24px;padding:26px 24px 24px;color:#FFFCF3;margin-bottom:18px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td style="vertical-align:middle;">
            <div style="font-size:11px;font-weight:800;letter-spacing:0.10em;text-transform:uppercase;color:#FAB008;margin-bottom:6px;">HAPPY NEW YEAR · 2027</div>
            <div style="font-size:24px;font-weight:900;line-height:1.18;color:#FFFFFF;">Hey ${safeName}! Q here.</div>
          </td>
          <td style="width:76px;text-align:right;vertical-align:middle;">
            <img src="${APP_ORIGIN}/images/q/256/q-celebration.webp" alt="Q from CrediQ" width="70" height="70" style="display:inline-block;border-radius:16px;" />
          </td>
        </tr>
      </table>
    </div>

    <div style="background:#FFFFFF;border:1px solid #E1E8E4;border-radius:22px;padding:24px 22px;margin-bottom:16px;">
      <p style="margin:0 0 14px;font-size:15.5px;line-height:1.6;color:#1A2E2B;">
        Happy New Year! Hope you're having a really good start to 2027.
      </p>
      <p style="margin:0 0 14px;font-size:15.5px;line-height:1.6;color:#1A2E2B;">
        No long talk today — I just wanted to wish you a strong year ahead and make sure you don't walk into <strong>${safeExam}</strong> this year guessing where you stand.
      </p>
      <p style="margin:0 0 18px;font-size:15.5px;line-height:1.6;color:#1A2E2B;">
        Whenever you're ready to ease back in (even just 3 minutes today or tomorrow), Taiwo and I just dropped <strong>two huge upgrades</strong> on CrediQ for 2027:
      </p>

      <div style="background:#F4FAF6;border:1.5px solid #C6E6D3;border-radius:16px;padding:16px 18px;margin-bottom:12px;">
        <div style="font-size:12px;font-weight:900;letter-spacing:0.06em;text-transform:uppercase;color:#16684A;margin-bottom:5px;">NEW · LIVE TODAY</div>
        <div style="font-size:16.5px;font-weight:900;color:#0B4644;margin-bottom:6px;">Group Challenges — Dare Your Study Group</div>
        <p style="margin:0;font-size:14px;line-height:1.55;color:#27423E;">
          Pick any subject you offer, get a room link in 2 taps, and test yourself head-to-head with friends on the <strong>exact same questions</strong> — zero signup needed for them, plus a live leaderboard and CrediQ Score Card!
        </p>
      </div>

      <div style="background:#FFFBF0;border:1.5px solid #F3D98B;border-radius:16px;padding:16px 18px;margin-bottom:20px;">
        <div style="font-size:12px;font-weight:900;letter-spacing:0.06em;text-transform:uppercase;color:#B45309;margin-bottom:5px;">NEW · NO CARD NEEDED</div>
        <div style="font-size:16.5px;font-weight:900;color:#0B4644;margin-bottom:6px;">Ask a Parent or Sponsor to Pay</div>
        <p style="margin:0;font-size:14px;line-height:1.55;color:#27423E;">
          Want full CrediQ Pass without using your own card? Tap <strong>"Ask a Parent or Sponsor to Pay"</strong> inside CrediQ to send Mum, Dad, or a sponsor an official payment link on WhatsApp — the moment they pay, your account unlocks automatically!
        </p>
      </div>

      <div style="text-align:center;margin:22px 0 8px;">
        <a href="${ctaUrl}" style="display:inline-block;padding:15px 30px;background:#FAB008;color:#0B4644;text-decoration:none;border-radius:14px;font-weight:900;font-size:15.5px;">Open CrediQ &amp; Try Them Now →</a>
      </div>

      <p style="margin:20px 0 0;font-size:14.5px;line-height:1.55;color:#3F5754;">
        Wishing you a winning 2027 — let's make it count!<br/>
        <strong style="color:#0B4644;">— Q (and Taiwo) · CrediQ</strong>
      </p>
    </div>

    <p style="margin:0;text-align:center;font-size:12px;color:#7A8782;">
      Sent by Q &amp; Taiwo at <a href="${APP_ORIGIN}" style="color:#0B4644;text-decoration:none;font-weight:700;">CrediQ</a> ·
      <a href="${unsubUrl}" style="color:#7A8782;">Unsubscribe</a>
    </p>
  </div>
</body>
</html>`;

  const text = `Hi ${firstName || "Scholar"},

Happy New Year! Q here — hope you're having a really good start to 2027.

No long talk today — I just wanted to wish you a strong year ahead and make sure you don't walk into ${examLabel} this year guessing where you stand.

Whenever you're ready to ease back in (even just 3 minutes today or tomorrow), Taiwo and I just dropped two huge upgrades on CrediQ for 2027:

1. GROUP CHALLENGES (LIVE TODAY):
Pick any subject you offer, get a room link in 2 taps, and test yourself head-to-head with friends on the exact same questions — zero signup needed for them, plus a live leaderboard and CrediQ Score Card!

2. ASK A PARENT OR SPONSOR TO PAY (NEW):
Want full CrediQ Pass without using your own card? Tap "Ask a Parent or Sponsor to Pay" inside CrediQ to send Mum, Dad, or a sponsor an official payment link on WhatsApp — the moment they pay, your account unlocks automatically!

Open CrediQ & Try Them Now:
${ctaUrl}

Wishing you a winning 2027 — let's make it count!
— Q (and Taiwo) · CrediQ

Unsubscribe: ${unsubUrl}`;

  return { subject, html, text };
}

function buildUnsubscribeUrl(learnerId) {
  const unsubSig = signUnsubscribeToken(learnerId);
  return `${APP_ORIGIN}/api/send-notifications?action=unsubscribe&uid=${encodeURIComponent(learnerId)}&sig=${encodeURIComponent(unsubSig)}`;
}

export async function runNewYear2027QBlast({ apiKey = SUPABASE_SERVICE_ROLE_KEY, dryRun = false } = {}) {
  const brevoKey = process.env.BREVO_API_KEY;
  if (!brevoKey && !dryRun) {
    return { skipped: true, reason: "BREVO_API_KEY not configured" };
  }
  if (!apiKey) {
    return { skipped: true, reason: "SUPABASE_SERVICE_ROLE_KEY missing" };
  }

  const headers = { apikey: apiKey, Authorization: `Bearer ${apiKey}` };
  const dedupeKey = "ny_2027_q_v1";

  const [profilesRes, logsRes] = await Promise.all([
    fetch(
      `${SUPABASE_URL}/rest/v1/learner_profiles?select=id,email,display_name,subjects,created_at,is_test_account,email_unsubscribed&created_at=gte.2026-11-01T00:00:00Z&email=not.is.null&is_test_account=is.false&email_unsubscribed=is.false&order=created_at.desc&limit=250`,
      { headers }
    ),
    fetch(
      `${SUPABASE_URL}/rest/v1/retention_email_logs?select=learner_id&dedupe_key=eq.${encodeURIComponent(dedupeKey)}&limit=500`,
      { headers }
    ),
  ]);

  const profiles = profilesRes.ok ? await profilesRes.json() : [];
  const logs = logsRes.ok ? await logsRes.json() : [];
  const sentIds = new Set(logs.map((l) => String(l.learner_id || "")));

  // Cross-check Brevo's own event log for tag `ny_2027_q_v1` so any emails already
  // accepted by Brevo (even if a prior DB log insert failed) are NEVER duplicated.
  const brevoSentEmails = new Set();
  if (brevoKey) {
    try {
      const evRes = await fetch(
        `https://api.brevo.com/v3/smtp/statistics/events?tags=${encodeURIComponent(dedupeKey)}&days=3&limit=500`,
        { headers: { "api-key": brevoKey, Accept: "application/json" } }
      );
      if (evRes.ok) {
        const evData = await evRes.json().catch(() => ({}));
        for (const ev of evData.events || []) {
          const em = String(ev.email || "").trim().toLowerCase();
          if (em) brevoSentEmails.add(em);
        }
      }
    } catch {}
  }

  let sent = 0;
  let skippedAlreadySent = 0;
  let failed = 0;
  const errors = [];

  const queue = [];
  const backfillRows = [];
  for (const p of profiles) {
    const email = String(p.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) continue;
    if (sentIds.has(String(p.id))) {
      skippedAlreadySent += 1;
      continue;
    }
    if (brevoSentEmails.has(email)) {
      skippedAlreadySent += 1;
      sentIds.add(String(p.id));
      backfillRows.push({
        learner_id: p.id,
        email_type: "new_year_2027",
        dedupe_key: dedupeKey,
        recipient_email: email,
        subject: `Happy New Year, ${getFirstName(p.display_name)} — Q brought 2 big upgrades for 2027`,
        status: "sent",
      });
      continue;
    }
    sentIds.add(String(p.id));
    queue.push({ p, email });
  }

  if (backfillRows.length > 0 && !dryRun) {
    await fetch(`${SUPABASE_URL}/rest/v1/retention_email_logs?on_conflict=learner_id,dedupe_key`, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": "application/json",
        Prefer: "resolution=ignore-duplicates,return=minimal",
      },
      body: JSON.stringify(backfillRows),
    }).catch(() => {});
  }

  if (dryRun) {
    return { ok: true, dryRun, eligible: profiles.length, sent: queue.length, skippedAlreadySent, failed: 0, errors: [] };
  }

  // Send in gentle batches of 5 with a short pause to respect Brevo burst rate limits
  const BATCH_SIZE = 5;
  for (let i = 0; i < queue.length; i += BATCH_SIZE) {
    const chunk = queue.slice(i, i + BATCH_SIZE);
    await Promise.all(
      chunk.map(async ({ p, email }) => {
        const firstName = getFirstName(p.display_name);
        const examLabel = detectStudentExamLabel(p.subjects);
        const unsubUrl = buildUnsubscribeUrl(p.id);
        const content = buildNewYear2027QEmail({ firstName, examLabel, unsubUrl });

        try {
          const msgId = await sendViaBrevo({
            brevoKey,
            toEmail: email,
            toName: firstName,
            senderName: "Q from CrediQ",
            tags: [dedupeKey],
            subject: content.subject,
            html: content.html,
            text: content.text,
            unsubUrl,
          });

          await fetch(`${SUPABASE_URL}/rest/v1/retention_email_logs?on_conflict=learner_id,dedupe_key`, {
            method: "POST",
            headers: {
              ...headers,
              "Content-Type": "application/json",
              Prefer: "resolution=ignore-duplicates,return=minimal",
            },
            body: JSON.stringify({
              learner_id: p.id,
              email_type: "new_year_2027",
              dedupe_key: dedupeKey,
              recipient_email: email,
              subject: content.subject,
              provider_message_id: msgId,
              status: "sent",
            }),
          }).catch(() => {});

          sent += 1;
        } catch (err) {
          failed += 1;
          errors.push({ email, message: String(err?.message || "Brevo error").slice(0, 120) });
        }
      })
    );
    if (i + BATCH_SIZE < queue.length) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  return { ok: true, dryRun, eligible: profiles.length, sent, skippedAlreadySent, failed, errors: errors.slice(0, 5) };
}

export async function getNewYear2027QStats({ apiKey = SUPABASE_SERVICE_ROLE_KEY } = {}) {
  const headers = { apikey: apiKey, Authorization: `Bearer ${apiKey}` };
  const dedupeKey = "ny_2027_q_v1";
  const brevoKey = process.env.BREVO_API_KEY || "";

  // 1. Fetch sent logs from Supabase
  const logsRes = await fetch(
    `${SUPABASE_URL}/rest/v1/retention_email_logs?select=learner_id,created_at&dedupe_key=eq.${encodeURIComponent(dedupeKey)}&limit=500`,
    { headers }
  );
  const logs = logsRes.ok ? await logsRes.json() : [];
  const recipientIds = [...new Set(logs.map((l) => String(l.learner_id || "")).filter(Boolean))];
  const earliestIso = logs.length > 0
    ? logs.reduce((min, l) => (l.created_at && l.created_at < min ? l.created_at : min), logs[0].created_at || new Date().toISOString())
    : "2027-01-01T00:00:00Z";

  // 2. Fetch real Brevo open/click/delivery stats by tag
  let brevo = { delivered: 0, uniqueOpens: 0, opens: 0, uniqueClicks: 0, clicks: 0, unsubscribed: 0 };
  if (brevoKey) {
    try {
      const bRes = await fetch(
        `https://api.brevo.com/v3/smtp/statistics/aggregatedReport?tag=${encodeURIComponent(dedupeKey)}&days=7`,
        { headers: { "api-key": brevoKey, Accept: "application/json" } }
      );
      if (bRes.ok) {
        const bData = await bRes.json().catch(() => ({}));
        brevo = {
          delivered: Number(bData.delivered || 0),
          uniqueOpens: Number(bData.uniqueOpens || 0),
          opens: Number(bData.opens || 0),
          uniqueClicks: Number(bData.uniqueClicks || 0),
          clicks: Number(bData.clicks || 0),
          unsubscribed: Number(bData.unsubscribed || 0),
        };
      }
    } catch {}
  }

  // 3. Real Supabase in-app return stats after email send
  let openedCrediq = 0;
  let startedSession = 0;
  let hostedChallenge = 0;
  let createdParentPay = 0;

  if (recipientIds.length > 0) {
    const idSet = new Set(recipientIds);
    const [actRes, sessRes, chRes, ppRes] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/learner_activity_events?select=learner_id&created_at=gte.${encodeURIComponent(earliestIso)}&limit=1000`, { headers }).catch(() => null),
      fetch(`${SUPABASE_URL}/rest/v1/learning_sessions?select=learner_id&created_at=gte.${encodeURIComponent(earliestIso)}&limit=1000`, { headers }).catch(() => null),
      fetch(`${SUPABASE_URL}/rest/v1/student_challenges?select=host_learner_id&created_at=gte.${encodeURIComponent(earliestIso)}&limit=500`, { headers }).catch(() => null),
      fetch(`${SUPABASE_URL}/rest/v1/parent_payment_requests?select=learner_id&created_at=gte.${encodeURIComponent(earliestIso)}&limit=500`, { headers }).catch(() => null),
    ]);
    const actRows = actRes && actRes.ok ? await actRes.json().catch(() => []) : [];
    const sessRows = sessRes && sessRes.ok ? await sessRes.json().catch(() => []) : [];
    const chRows = chRes && chRes.ok ? await chRes.json().catch(() => []) : [];
    const ppRows = ppRes && ppRes.ok ? await ppRes.json().catch(() => []) : [];

    const activeSet = new Set();
    const sessSet = new Set();
    const chSet = new Set();
    const ppSet = new Set();

    for (const r of actRows) if (idSet.has(String(r.learner_id))) activeSet.add(String(r.learner_id));
    for (const r of sessRows) if (idSet.has(String(r.learner_id))) { activeSet.add(String(r.learner_id)); sessSet.add(String(r.learner_id)); }
    for (const r of chRows) if (idSet.has(String(r.host_learner_id))) { activeSet.add(String(r.host_learner_id)); chSet.add(String(r.host_learner_id)); }
    for (const r of ppRows) if (idSet.has(String(r.learner_id))) { activeSet.add(String(r.learner_id)); ppSet.add(String(r.learner_id)); }

    openedCrediq = activeSet.size;
    startedSession = sessSet.size;
    hostedChallenge = chSet.size;
    createdParentPay = ppSet.size;
  }

  return {
    ok: true,
    sentCount: recipientIds.length,
    brevo,
    app: { openedCrediq, startedSession, hostedChallenge, createdParentPay },
  };
}
