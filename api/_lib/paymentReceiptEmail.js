// ─── CREDIQ TRANSACTIONAL PAYMENT CONFIRMATION EMAIL (BREVO) ─────────────────
// Sends an instant, clean CrediQ activation receipt to the student's email
// whenever their CrediQ Pass is unlocked (both direct checkout & Parent Support).

import { SUPABASE_URL, getSupabaseServiceRoleKey } from "./supabaseAdmin.js";

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";
const SENDER_EMAIL = process.env.BREVO_SENDER_EMAIL || "hello@crediq.com.ng";
const SENDER_NAME = process.env.BREVO_SENDER_NAME || "CrediQ Nigeria";

const PLAN_LABELS = {
  premium_jamb_season: "CrediQ JAMB 2027 Pass (Till Exam Day)",
  premium_jamb_monthly: "CrediQ JAMB Monthly Pass (30 Days)",
  premium_jupeb_monthly: "CrediQ JUPEB Monthly Pass (30 Days)",
  premium_dual_season: "CrediQ JAMB + JUPEB Pass (Till Exam Day)",
  premium_dual_monthly: "CrediQ JAMB + JUPEB Monthly Pass (30 Days)",
};

// In-memory best-effort guard within a warm serverless instance so verify + webhook don't double-email
const recentSentRefs = new Set();

function formatExpiryDate(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "Active";
    return d.toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return "Active";
  }
}

async function resolveStudentEmailAndName(learnerId, fallbackEmail = "") {
  let email = String(fallbackEmail || "").trim();
  let firstName = "Scholar";
  const serviceKey = getSupabaseServiceRoleKey();
  if (!serviceKey || !learnerId) return { email, firstName };

  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/learner_profiles?select=full_name,email&id=eq.${encodeURIComponent(learnerId)}&limit=1`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      }
    );
    if (res.ok) {
      const rows = await res.json().catch(() => []);
      if (rows[0]) {
        if (rows[0].email) email = String(rows[0].email).trim();
        const raw = String(rows[0].full_name || "").trim();
        if (raw && !raw.includes("@")) {
          firstName = raw.split(/\s+/)[0].slice(0, 32);
        }
      }
    }
  } catch {}
  return { email, firstName };
}

export async function sendPaymentConfirmationEmail({
  learnerId,
  fallbackEmail = "",
  purpose = "",
  planLabel = "",
  examTrack = "JAMB",
  amountNgn = 0,
  reference = "",
  expiresAt = "",
  paidByParent = false,
}) {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) return { sent: false, reason: "missing_brevo_key" };

  const cleanRef = String(reference || "").trim();
  if (cleanRef && recentSentRefs.has(cleanRef)) {
    return { sent: false, reason: "already_sent_in_instance" };
  }

  const { email, firstName } = await resolveStudentEmailAndName(learnerId, fallbackEmail);
  if (!email || !email.includes("@") || email.endsWith("@crediq.com.ng")) {
    return { sent: false, reason: "no_student_email" };
  }

  const resolvedPlan = planLabel || PLAN_LABELS[purpose] || `CrediQ ${examTrack} Pass`;
  const formattedAmt = `₦${Number(amountNgn || 0).toLocaleString()}`;
  const validUntil = formatExpiryDate(expiresAt);

  const subject = paidByParent
    ? `Payment received — Your ${resolvedPlan} is now active`
    : `Payment received — Your CrediQ Pass is active`;

  const introLine = paidByParent
    ? `Great news, ${firstName} — your parent or sponsor's payment of <strong>${formattedAmt}</strong> has been received and your CrediQ Premium access is now active.`
    : `Thank you, ${firstName} — we have received your payment of <strong>${formattedAmt}</strong> and activated your CrediQ Premium access immediately.`;

  const htmlContent = `<!doctype html>
<html>
<body style="margin:0;padding:24px 12px;background:#FFFCF3;font-family:'Onest',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0B4644;">
  <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8E5;border-radius:18px;overflow:hidden;">
    <div style="background:#0B4644;padding:22px 24px;color:#FFFFFF;">
      <div style="font-size:20px;font-weight:900;letter-spacing:-0.02em;margin-bottom:8px;">
        CrediQ<span style="color:#FAB008;">.</span>
      </div>
      <div style="font-size:11px;font-weight:800;letter-spacing:0.08em;color:#FAB008;text-transform:uppercase;margin-bottom:4px;">
        PAYMENT CONFIRMED
      </div>
      <div style="font-size:21px;font-weight:800;line-height:1.25;">
        Your CrediQ Pass is now active.
      </div>
    </div>

    <div style="padding:22px 24px;">
      <p style="margin:0 0 18px;font-size:14.5px;line-height:1.55;color:#2C4341;">
        ${introLine}
      </p>

      <div style="background:#FAFBF9;border:1px solid #E5ECE8;border-radius:12px;padding:14px 16px;margin-bottom:20px;font-size:13.5px;">
        <table style="width:100%;border-collapse:collapse;">
          <tr><td style="padding:5px 0;color:#5A6B68;">Plan</td><td style="padding:5px 0;text-align:right;font-weight:800;color:#0B4644;">${resolvedPlan}</td></tr>
          <tr><td style="padding:5px 0;color:#5A6B68;">Amount paid</td><td style="padding:5px 0;text-align:right;font-weight:800;color:#0B4644;">${formattedAmt} (One-time)</td></tr>
          <tr><td style="padding:5px 0;color:#5A6B68;">Access valid until</td><td style="padding:5px 0;text-align:right;font-weight:700;color:#16684A;">${validUntil}</td></tr>
          ${cleanRef ? `<tr><td style="padding:5px 0;color:#5A6B68;">Reference</td><td style="padding:5px 0;text-align:right;font-family:monospace;font-size:12px;color:#0B4644;">${cleanRef}</td></tr>` : ""}
        </table>
      </div>

      <a href="https://crediq.com.ng/" style="display:block;width:100%;box-sizing:border-box;text-align:center;padding:14px 18px;border-radius:12px;background:#FAB008;color:#0B4644;font-weight:900;font-size:15px;text-decoration:none;">
        Open CrediQ &amp; Start Studying →
      </a>

      <p style="margin:18px 0 0;font-size:12px;color:#64748B;line-height:1.5;">
        No automatic renewal will occur on this payment. If you need any help, reply to this email or message CrediQ Support on WhatsApp (+234 802 827 8538).
      </p>
    </div>
  </div>
</body>
</html>`;

  try {
    const res = await fetch(BREVO_API_URL, {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: SENDER_NAME, email: SENDER_EMAIL },
        to: [{ email, name: firstName }],
        subject,
        htmlContent,
      }),
    });
    if (res.ok && cleanRef) {
      recentSentRefs.add(cleanRef);
      if (recentSentRefs.size > 500) recentSentRefs.clear();
    }
    return { sent: res.ok, status: res.status };
  } catch (err) {
    console.warn("[paymentReceiptEmail] Brevo send deferred:", err?.message || err);
    return { sent: false, reason: "network_error" };
  }
}
