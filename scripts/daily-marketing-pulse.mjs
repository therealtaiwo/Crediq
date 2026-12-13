/**
 * CrediQ Daily Marketing Pulse & 20,000-Student Goal Tracker
 * Runs every morning at 8:00 AM WAT (7:00 AM UTC) via GitHub Actions.
 *
 * Env vars (GitHub Repository Secrets):
 *   - BREVO_API_KEY              (sends the morning brief to taiwooloyedewrites@gmail.com)
 *   - SUPABASE_SERVICE_ROLE_KEY  (optional: reads live learner_profiles count)
 */

import fs from "node:fs";

const SUPABASE_URL = process.env.SUPABASE_URL || "https://glkzjciuoqdcfkkavioj.supabase.co";
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID || "";
const BREVO_API_KEY = process.env.BREVO_API_KEY || "";
const FOUNDER_EMAIL = process.env.FOUNDER_EMAIL || "taiwooloyedewrites@gmail.com";

const TARGET_STUDENTS = 20000;
const GOAL_DEADLINE = new Date("2026-12-31T23:59:59Z");

const X_POSTS = [
  `today we launched CrediQ — Nigeria's first ever Duolingo-level exam coach for JAMB and JUPEB.\n\nI started building it while preparing for the exam myself. It finds what's costing you marks, teaches it visually with custom diagrams, and projects your real score.\n\ntry it: crediq.com.ng`,
  `Nigerian students deserve better than 2012 past-question PDFs.\n\nBuilt CrediQ while taking the exam myself — an AI study coach that diagnoses your weak topics, redraws 240+ science diagrams cleanly, and maps your exact JAMB /400 or JUPEB score.\n\ncrediq.com.ng`,
  `I built a Duolingo-level study coach while preparing for my own exams.\n\n13,467+ JAMB & JUPEB questions. Custom diagrams. Live score projection. Zero blurry PDFs.\n\ntry CrediQ: crediq.com.ng`,
  `Why do Nigerian Physics apps keep explaining momentum with "an ice skater on a frozen lake"?? Which frozen lake is in Abeokuta? 😭\n\nOn CrediQ, Q explains Physics with danfo buses and footballs.\n\ncrediq.com.ng`,
  `Most JAMB students think they're ready until they see their real projection out of 400.\n\nBuilt an app that finds the exact 2 topics dragging your score down. Go test yours: crediq.com.ng`,
  `JUPEB students in UNILAG, OAU, UI, FUNAAB, LASU — nobody builds tools for your 16-point scale & written theory.\n\nWe built CrediQ specifically for you. Go see: crediq.com.ng/jupeb`,
  `Drop your JAMB subject combo. I'll bet 1 month free CrediQ Pass you can't score 75%+ on our 15-min diagnostic sprint tonight.\n\nScreenshot your Q Report Card below 👇\ncrediq.com.ng`,
];

const LINKEDIN_POSTS = [
  {
    title: "The Comeback: 83 UNILAG Users, 2 AM Exam-Night Crashes & 7-Day Rebuild",
    angle: "Tell the full v1 -> wipeout -> rebuild story. Link crediq.com.ng/founder in the first comment.",
  },
  {
    title: "Why Past-Question Apps Fail Nigerian Students (And How We Built NBS)",
    angle: "Explain Next Best Session: resuming exact slides, fixing <55% weak topics, and anti-cheat filtering.",
  },
  {
    title: "Building Software for Low-RAM Nigerian Android Phones & OPay Transfers",
    angle: "Share how CrediQ auto-recovers Paystack payments when Android kills the browser tab mid-OPay transfer.",
  },
  {
    title: "JUPEB Students Were Forgotten by EdTech — Until Now",
    angle: "Explain how CrediQ handles both JAMB 400-scale and JUPEB 16-point A-Level theory in one clean app.",
  },
];

const FB_HOOKS = [
  `I built an app that calculates your exact JAMB score out of 400 after every practice and shows the exact topic costing you marks — with 240+ clean Physics/Chem/Maths diagrams. Drop "LINK" in the comments if you want to check your score right now 👇`,
  `Stop reading random past questions without knowing your weak topics. We built an interactive JAMB & JUPEB coach that tells you what to study next and shows your projected score. Drop "LINK" below to test yourself free 👇`,
  `JUPEB & JAMB 2026 candidates: comment your subject combination below and drop "LINK" — I'll send you our interactive study coach with 13,467+ past questions and clean diagrams 👇`,
];

const LEAD_QUERIES = [
  "JAMB tutorial centre Lagos Nigeria contact",
  "JUPEB study centre UNILAG OAU UI WhatsApp",
  "JAMB 2026 aspirants Telegram channel Nigeria",
  "Nigerian education blog JAMB past questions",
  "JAMB CBT centre Abeokuta Ibadan contact",
  "JUPEB past questions Nigeria portal",
];

async function getLiveStudentCount() {
  if (!SUPABASE_KEY) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/learner_profiles?select=id&is_test_account=not.is.true`, {
      method: "HEAD",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        Prefer: "count=exact",
      },
    });
    const range = res.headers.get("content-range") || "";
    const total = Number(range.split("/")[1]);
    return Number.isFinite(total) ? total : null;
  } catch {
    return null;
  }
}

async function discoverFreshLeads(query) {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CrediQGrowthBot/1.0)" },
    });
    if (!res.ok) return [];
    const html = await res.text();
    const matches = [...html.matchAll(/<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
    return matches.slice(0, 6).map((m) => ({
      url: m[1].replace(/&amp;/g, "&"),
      title: m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(),
    }));
  } catch {
    return [];
  }
}

async function sendTelegramMessage(text) {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
    console.log("TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not set — skipping Telegram delivery.");
    return false;
  }
  const chunks = [];
  for (let i = 0; i < text.length; i += 3900) {
    chunks.push(text.slice(i, i + 3900));
  }
  let allOk = true;
  for (const chunk of chunks) {
    const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text: chunk,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    });
    if (!res.ok) allOk = false;
  }
  return allOk;
}

async function sendEmailViaBrevo({ subject, htmlContent, textContent }) {
  if (!BREVO_API_KEY) {
    console.log("BREVO_API_KEY not set — skipping email delivery (printed to stdout/summary).");
    return false;
  }
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": BREVO_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      sender: { name: "CrediQ Growth", email: "hello@crediq.com.ng" },
      to: [{ email: FOUNDER_EMAIL, name: "Taiwan" }],
      subject,
      htmlContent,
      textContent,
    }),
  });
  return res.ok;
}

async function main() {
  const now = new Date();
  const dayOfYear = Math.floor(now.getTime() / 86400000);
  const weekday = now.getUTCDay(); // 0=Sun, 1=Mon, 3=Wed, 5=Fri
  const daysLeft = Math.max(1, Math.ceil((GOAL_DEADLINE.getTime() - now.getTime()) / 86400000));

  const studentCount = await getLiveStudentCount();
  const remaining = studentCount !== null ? Math.max(0, TARGET_STUDENTS - studentCount) : null;
  const dailyNeeded = remaining !== null ? Math.ceil(remaining / daysLeft) : 1050;

  const todaysX = X_POSTS[dayOfYear % X_POSTS.length];
  const isLinkedInDay = [0, 1, 3, 5].includes(weekday);
  const todaysLinkedIn = isLinkedInDay ? LINKEDIN_POSTS[dayOfYear % LINKEDIN_POSTS.length] : null;
  const todaysFb = FB_HOOKS[dayOfYear % FB_HOOKS.length];
  const leadQuery = LEAD_QUERIES[dayOfYear % LEAD_QUERIES.length];
  const leads = await discoverFreshLeads(leadQuery);

  const dateLabel = now.toISOString().slice(0, 10);
  const goalLine =
    studentCount !== null
      ? `Current Students: ${studentCount.toLocaleString()} / 20,000 | Remaining: ${remaining.toLocaleString()} | Days Left: ${daysLeft} | Today's Target: +${dailyNeeded.toLocaleString()} signups`
      : `Days Left to Dec 31: ${daysLeft} | Daily Target: ~${dailyNeeded.toLocaleString()} signups/day (Add SUPABASE_SERVICE_ROLE_KEY to GitHub Secrets for live count)`;

  const leadsMd =
    leads.length > 0
      ? leads.map((l, i) => `${i + 1}. ${l.title} — ${l.url}`).join("\n")
      : `Search "${leadQuery}" on Google/Facebook/Telegram to pull today's 65 contacts.`;

  const textReport = `CREDIQ DAILY MARKETING PULSE (${dateLabel})
==================================================
${goalLine}

TODAY'S OUTREACH QUOTA:
- [ ] 30 Facebook Group Admin DMs (10 Free Passes + 25% rev-share)
- [ ] 20 Telegram Channel / WhatsApp TV DMs (7 PM Mock Takeover)
- [ ] 10 Campus Class Reps / JUPEB Governors (3 Free Passes + 20% ref)
- [ ] 5-8 Tutorial / CBT Centres (N200/paid student)
- [ ] 5 "Drop LINK" Facebook Group Posts

TODAY'S X POST (Copy & Paste with 15s Demo):
${todaysX}

${todaysLinkedIn ? `TODAY'S LINKEDIN TOPIC:\n${todaysLinkedIn.title}\nAngle: ${todaysLinkedIn.angle}\n` : "LINKEDIN: Rest day (reply to comments & DM leads).\n"}
TODAY'S FACEBOOK "DROP LINK" HOOK:
${todaysFb}

FRESH PUBLIC LEADS (Query: "${leadQuery}"):
${leadsMd}
`;

  console.log(textReport);

  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n\`\`\`\n${textReport}\n\`\`\`\n`);
  }

  const htmlContent = `<div style="font-family:system-ui,sans-serif;max-width:640px;margin:0 auto;color:#0B4644;line-height:1.55;">
    <h2 style="margin-bottom:4px;">CrediQ Daily Marketing Pulse (${dateLabel})</h2>
    <p style="background:#FFFDF6;border:1.5px solid #FAB008;padding:12px 14px;border-radius:12px;font-weight:700;">${goalLine}</p>
    <h3>Today's Outreach Quota</h3>
    <ul>
      <li><strong>30</strong> Facebook Group Admin DMs (10 Free Passes + 25% rev-share)</li>
      <li><strong>20</strong> Telegram Channel / WhatsApp TV DMs (7 PM Mock Takeover)</li>
      <li><strong>10</strong> Campus Class Reps / JUPEB Governors</li>
      <li><strong>5–8</strong> Tutorial / CBT Centres (₦200/paid student)</li>
      <li><strong>5</strong> "Drop LINK" Facebook Group Posts</li>
    </ul>
    <h3>Today's X Post</h3>
    <pre style="background:#F4F6F3;padding:12px;border-radius:10px;white-space:pre-wrap;font-family:inherit;">${todaysX}</pre>
    ${todaysLinkedIn ? `<h3>Today's LinkedIn Topic</h3><p><strong>${todaysLinkedIn.title}</strong><br/>${todaysLinkedIn.angle}</p>` : ""}
    <h3>Today's Facebook "Drop LINK" Hook</h3>
    <pre style="background:#F4F6F3;padding:12px;border-radius:10px;white-space:pre-wrap;font-family:inherit;">${todaysFb}</pre>
    <h3>Fresh Public Leads (${leadQuery})</h3>
    <ol>${leads.map((l) => `<li><a href="${l.url}">${l.title}</a></li>`).join("") || `<li>Search "${leadQuery}"</li>`}</ol>
  </div>`;

  const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(leadQuery)}`;
  const telegramLeads =
    leads.length > 0
      ? leads.map((l, i) => `${i + 1}. <a href="${esc(l.url)}">${esc(l.title)}</a>`).join("\n")
      : `🔎 <a href="${esc(searchUrl)}">Tap here to search "${esc(leadQuery)}" on Google</a>`;

  const telegramReport = [
    `🚀 <b>CREDIQ DAILY PULSE — ${esc(dateLabel)}</b>`,
    ``,
    `📊 <b>Scoreboard</b>`,
    `• Students: <b>${studentCount.toLocaleString()} / 20,000</b>`,
    `• Remaining: <b>${remaining.toLocaleString()}</b> (${daysLeft} days left)`,
    `• Today's Target: <b>+${dailyNeeded.toLocaleString()} signups</b>`,
    ``,
    `🎯 <b>Today's Outreach Quota</b>`,
    `☐ <b>30</b> Facebook Group Admin DMs <i>(10 Free Passes + 25% rev-share)</i>`,
    `☐ <b>20</b> Telegram / WhatsApp TV DMs <i>(7 PM Mock Takeover)</i>`,
    `☐ <b>10</b> Campus Class Reps / JUPEB Govs <i>(3 Free Passes + 20% ref)</i>`,
    `☐ <b>5–8</b> Tutorial / CBT Centres <i>(₦200/paid student)</i>`,
    `☐ <b>5</b> "Drop LINK" Facebook Group Posts`,
    ``,
    `🐦 <b>Today's X Post</b> <i>(tap to copy + 15s demo)</i>`,
    `<pre>${esc(todaysX)}</pre>`,
    ``,
    todaysLinkedIn
      ? `💼 <b>Today's LinkedIn Topic</b>\n<b>${esc(todaysLinkedIn.title)}</b>\n<i>${esc(todaysLinkedIn.angle)}</i>`
      : `💼 <b>LinkedIn:</b> Rest day (reply to comments & DM leads).`,
    ``,
    `📘 <b>Facebook "Drop LINK" Hook</b> <i>(tap to copy)</i>`,
    `<pre>${esc(todaysFb)}</pre>`,
    ``,
    `📍 <b>Fresh Public Leads</b>`,
    telegramLeads,
  ].join("\n");

  await sendTelegramMessage(telegramReport);

  await sendEmailViaBrevo({
    subject: `CrediQ Pulse (${dateLabel}): +${dailyNeeded.toLocaleString()} target today`,
    htmlContent,
    textContent: textReport,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
