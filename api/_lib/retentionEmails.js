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
      `You started with <strong>${escapeHtml(lastSubject)}</strong> yesterday — good.`,
      `Here's the honest problem though: <strong>${escapeHtml(nextSubject)}</strong> is still sitting at 0 on your ${exam} Readiness Score, and one weak subject is usually what drags a 290 JAMB candidate down to 220 (or drops a JUPEB candidate from 13 pts to 9).`,
      `Take 5 real ${escapeHtml(nextSubject)} past questions right now — Q will explain any one you miss step by step so you see where you actually stand.`,
    ];
    return {
      subject,
      ctaLabel: `Test My ${nextSubject} Now →`,
      ctaUrl,
      html: buildMinimalHtml({ paragraphs, ctaLabel: `Test My ${nextSubject} Now →`, ctaUrl, unsubUrl }),
      text: `${firstName},\n\nYou started with ${lastSubject} yesterday — good.\n\nHere's the honest problem though: ${nextSubject} is still sitting at 0 on your ${exam} Readiness Score, and one weak subject is usually what drags a 290 JAMB candidate down to 220 (or drops a JUPEB candidate from 13 pts to 9).\n\nTake 5 real ${nextSubject} past questions right now — Q will explain any one you miss step by step:\n${ctaUrl}\n\nUnsubscribe: ${unsubUrl}`,
    };
  }

  if (type === "day2_idle") {
    const subject = `${firstName}, do you know what you'd score in ${exam} today?`;
    const ctaUrl = `${APP_ORIGIN}/?ref=EMAIL_D2_IDLE`;
    const paragraphs = [
      `${escapeHtml(firstName)},`,
      `Most ${exam} candidates read for months without ever finding out which topics are quietly costing them marks — until the result comes out.`,
      `Your <strong>${escapeHtml(nextSubject)}</strong> past questions are already set up on CrediQ. You don't need to sit a long exam: answer <strong>5 real past questions</strong> in 2 minutes, see what you'd actually score right now, and let Q explain any one you miss.`,
    ];
    return {
      subject,
      ctaLabel: `Check My Real ${exam} Level (2 Mins) →`,
      ctaUrl,
      html: buildMinimalHtml({ paragraphs, ctaLabel: `Check My Real ${exam} Level (2 Mins) →`, ctaUrl, unsubUrl }),
      text: `${firstName},\n\nMost ${exam} candidates read for months without ever finding out which topics are quietly costing them marks — until the result comes out.\n\nYour ${nextSubject} past questions are already set up on CrediQ. Answer 5 real past questions in 2 minutes, see what you'd actually score right now, and let Q explain any one you miss:\n${ctaUrl}\n\nUnsubscribe: ${unsubUrl}`,
    };
  }

  if (type === "day4_reality") {
    const subject = uniCourse
      ? `${daysLeft} days to ${exam} — ${uniCourse} won't wait, ${firstName}`
      : `${daysLeft} days to ${exam} — don't leave ${nextSubject} till last minute`;
    const ctaUrl = `${APP_ORIGIN}/?ref=EMAIL_D4_REALITY`;
    const paragraphs = [
      `${escapeHtml(firstName)},`,
      `<strong>${daysLeft} days left to ${exam}.</strong>`,
      `The difference between 215 and 290 in JAMB (or 9 pts and 14 pts in JUPEB) is rarely intelligence — it's who actually caught their weak topics early instead of cramming two weeks before the exam hall.`,
      `You haven't touched <strong>${escapeHtml(nextSubject)}</strong> on CrediQ in 4 days. Give it <strong>5 real past questions tonight</strong> (2 minutes), let Q break down any one you miss, and watch your Readiness Score move.`,
    ];
    const psLine = "P.S. If anything on CrediQ gave you trouble, just reply to this email — Taiwo reads every reply.";
    return {
      subject,
      ctaLabel: `Do 5 ${nextSubject} Questions Tonight →`,
      ctaUrl,
      html: buildMinimalHtml({ paragraphs, ctaLabel: `Do 5 ${nextSubject} Questions Tonight →`, ctaUrl, psLine, unsubUrl }),
      text: `${firstName},\n\n${daysLeft} days left to ${exam}.\n\nThe difference between 215 and 290 in JAMB (or 9 pts and 14 pts in JUPEB) is rarely intelligence — it's who actually caught their weak topics early instead of cramming two weeks before the exam hall.\n\nYou haven't touched ${nextSubject} on CrediQ in 4 days. Give it 5 real past questions tonight (2 minutes), let Q break down any one you miss:\n${ctaUrl}\n\n${psLine}\n\nUnsubscribe: ${unsubUrl}`,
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

async function sendViaBrevo({ brevoKey, toEmail, toName, subject, html, text, unsubUrl }) {
  const res = await fetch(BREVO_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": brevoKey,
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: SENDER_NAME, email: SENDER_EMAIL },
      replyTo: { name: SENDER_NAME, email: SENDER_EMAIL },
      to: [{ email: toEmail, name: toName }],
      subject,
      htmlContent: html,
      textContent: text,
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

  return { ok: true, dryRun, isSundayWat, sent, failed, counts, errors };
}
