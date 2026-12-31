import crypto from "crypto";
import {
  SUPABASE_URL,
  verifySupabaseBearerToken,
  getSupabaseServiceRoleKey,
  callSupabaseRpc,
  computeServerPremiumExpiryIso,
} from "./_lib/supabaseAdmin.js";
import { getPaystackSecretKey } from "./_lib/paystackConfig.js";
import { checkBurstRateLimit, getClientIp } from "./_lib/securityWatchdog.js";
import { sendPaymentConfirmationEmail } from "./_lib/paymentReceiptEmail.js";

// Canonical 2027 plan catalog (server source of truth — never trust client amounts!)
const PARENT_PLANS = {
  premium_jamb_season: {
    amountKobo: 250000,
    planLabel: "CrediQ JAMB 2027 Pass (Till Exam Day)",
    durationLabel: "One-time access until JAMB 2027 exam day (zero auto-debit)",
    examTrack: "JAMB",
    durationDays: null,
    expiryTrack: "JAMB",
  },
  premium_jamb_monthly: {
    amountKobo: 100000,
    planLabel: "CrediQ JAMB Monthly Pass (30 Days)",
    durationLabel: "30 days full access · one-time payment (zero auto-debit)",
    examTrack: "JAMB",
    durationDays: 31,
  },
  premium_jupeb_monthly: {
    amountKobo: 100000,
    planLabel: "CrediQ JUPEB Monthly Pass (30 Days)",
    durationLabel: "30 days full access · one-time payment (zero auto-debit)",
    examTrack: "JUPEB",
    durationDays: 31,
  },
  premium_dual_season: {
    amountKobo: 350000,
    planLabel: "CrediQ JAMB + JUPEB Pass (Till Exam Day)",
    durationLabel: "One-time access for both JAMB & JUPEB till exam day (zero auto-debit)",
    examTrack: "JUPEB",
    durationDays: null,
    expiryTrack: "JUPEB",
  },
  premium_dual_monthly: {
    amountKobo: 150000,
    planLabel: "CrediQ JAMB + JUPEB Monthly Pass (30 Days)",
    durationLabel: "30 days full access for both exams · one-time payment (zero auto-debit)",
    examTrack: "JUPEB",
    durationDays: 31,
  },
};

const REQUEST_TTL_HOURS = 72;

function adminHeaders(serviceKey) {
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };
}

function safeFirstName(rawName) {
  const cleaned = String(rawName || "").trim();
  if (!cleaned || /^(guest|student|learner|scholar|user)$/i.test(cleaned)) {
    return "Your child";
  }
  return cleaned.split(/\s+/)[0].slice(0, 32);
}

async function fetchRequestByToken(token, serviceKey) {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/parent_payment_requests?token=eq.${encodeURIComponent(token)}&limit=1`,
    { headers: adminHeaders(serviceKey) }
  );
  if (!res.ok) return null;
  const rows = await res.json().catch(() => []);
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

async function fetchLearnerContext(userId, serviceKey) {
  const headers = adminHeaders(serviceKey);
  let displayName = "";
  let email = "";
  let sessionsCompleted = 0;

  try {
    const profRes = await fetch(
      `${SUPABASE_URL}/rest/v1/learner_profiles?select=full_name,email&id=eq.${encodeURIComponent(userId)}&limit=1`,
      { headers }
    );
    if (profRes.ok) {
      const rows = await profRes.json().catch(() => []);
      if (rows[0]) {
        displayName = rows[0].full_name || "";
        email = rows[0].email || "";
      }
    }
  } catch {}

  try {
    const sessRes = await fetch(
      `${SUPABASE_URL}/rest/v1/practice_sessions?select=id&learner_id=eq.${encodeURIComponent(userId)}&limit=50`,
      { headers }
    );
    if (sessRes.ok) {
      const rows = await sessRes.json().catch(() => []);
      if (Array.isArray(rows)) sessionsCompleted = rows.length;
    }
  } catch {}

  return { displayName, email, sessionsCompleted };
}

function toPublicSummary(row) {
  const expired =
    row.status === "pending" && new Date(row.expires_at).getTime() <= Date.now();
  return {
    token: row.token,
    status: expired ? "expired" : row.status,
    studentName: row.student_display_name,
    examTrack: row.exam_track,
    planLabel: row.plan_label,
    durationLabel: row.duration_label,
    amountKobo: row.amount_kobo,
    amountNgn: Math.round(row.amount_kobo / 100),
    currency: row.currency || "NGN",
    sessionsCompleted: Number(row.sessions_completed || 0),
    expiresAt: row.expires_at,
    paidAt: row.paid_at || null,
    reference: row.status === "paid" ? row.paystack_reference || null : null,
  };
}

export default async function handler(req, res) {
  const serviceKey = getSupabaseServiceRoleKey();
  if (!serviceKey) {
    return res.status(500).json({ error: "Server configuration missing" });
  }

  // ── GET /api/parent-pay?token=... (Public read-only parent summary) ─────────
  if (req.method === "GET") {
    const token = String(req.query?.token || "").trim();
    if (!token || !/^[A-Za-z0-9_-]{10,40}$/.test(token)) {
      return res.status(400).json({ error: "Invalid payment request link." });
    }
    const row = await fetchRequestByToken(token, serviceKey);
    if (!row) {
      return res.status(404).json({ error: "This payment request link was not found." });
    }
    return res.status(200).json({ ok: true, request: toPublicSummary(row) });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = req.body || {};
  const action = String(body.action || "").trim().toLowerCase();

  // ── POST action="create" (Authenticated student creates secure link) ────────
  if (action === "create") {
    const { user, error: authErr } = await verifySupabaseBearerToken(req);
    if (authErr || !user?.id) {
      return res.status(401).json({
        error: "Please sign in first so CrediQ knows which account to unlock when your parent pays.",
        code: "AUTH_REQUIRED",
      });
    }

    const burst = checkBurstRateLimit(`parent_create:${user.id}`, 12, 10 * 60 * 1000);
    if (burst.limited) {
      return res.status(429).json({ error: "Too many payment links created. Please reuse your recent link." });
    }

    const purpose = String(body.purpose || "").trim();
    const spec = PARENT_PLANS[purpose];
    if (!spec) {
      return res.status(400).json({ error: "Unsupported plan selected." });
    }

    const normalizedTrack = ["JAMB", "JUPEB"].includes(String(body.examTrack || "").toUpperCase())
      ? String(body.examTrack).toUpperCase()
      : spec.examTrack;

    const ctx = await fetchLearnerContext(user.id, serviceKey);
    const studentDisplayName = safeFirstName(
      body.studentName || ctx.displayName || user.user_metadata?.full_name || user.user_metadata?.name
    );

    const token = crypto.randomBytes(12).toString("base64url");
    const expiresAt = new Date(Date.now() + REQUEST_TTL_HOURS * 3600 * 1000).toISOString();

    const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/parent_payment_requests`, {
      method: "POST",
      headers: {
        ...adminHeaders(serviceKey),
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        token,
        learner_id: user.id,
        student_display_name: studentDisplayName,
        exam_track: normalizedTrack,
        purpose,
        plan_label: spec.planLabel,
        duration_label: spec.durationLabel,
        amount_kobo: spec.amountKobo,
        currency: "NGN",
        sessions_completed: ctx.sessionsCompleted,
        status: "pending",
        expires_at: expiresAt,
      }),
    });

    if (!insertRes.ok) {
      const errTxt = await insertRes.text().catch(() => "");
      console.error("[parent-pay] create failed:", insertRes.status, errTxt);
      return res.status(500).json({ error: "Could not create parent payment link right now." });
    }

    const inserted = await insertRes.json().catch(() => []);
    const row = Array.isArray(inserted) ? inserted[0] : inserted;
    const shareUrl = `https://crediq.com.ng/parent-pay/${token}`;

    return res.status(200).json({
      ok: true,
      url: shareUrl,
      request: toPublicSummary(row),
    });
  }

  // ── POST action="checkout" (Parent initiates server-verified Paystack) ──────
  if (action === "checkout") {
    const token = String(body.token || "").trim();
    if (!token || !/^[A-Za-z0-9_-]{10,40}$/.test(token)) {
      return res.status(400).json({ error: "Invalid payment request link." });
    }

    const burst = checkBurstRateLimit(`parent_checkout:${getClientIp(req)}`, 15, 10 * 60 * 1000);
    if (burst.limited) {
      return res.status(429).json({ error: "Too many checkout attempts. Please wait a few minutes." });
    }

    const secret = getPaystackSecretKey();
    if (!secret) {
      return res.status(500).json({ error: "Payment gateway is temporarily unavailable." });
    }

    const row = await fetchRequestByToken(token, serviceKey);
    if (!row) {
      return res.status(404).json({ error: "Payment request not found." });
    }
    if (row.status === "paid") {
      return res.status(409).json({
        error: "This request has already been paid. No further payment is needed.",
        code: "ALREADY_PAID",
        request: toPublicSummary(row),
      });
    }
    if (row.status !== "pending" || new Date(row.expires_at).getTime() <= Date.now()) {
      return res.status(410).json({
        error: "This payment link has expired. Please ask your child to share a fresh link.",
        code: "EXPIRED",
      });
    }

    const spec = PARENT_PLANS[row.purpose];
    if (!spec || row.amount_kobo !== spec.amountKobo) {
      return res.status(400).json({ error: "Plan pricing could not be verified." });
    }

    // Always use the student's own email for Paystack checkout so parents never have to type an email
    const ctx = await fetchLearnerContext(row.learner_id, serviceKey);
    const paystackEmail = ctx.email || `student-${token.slice(0, 8)}@crediq.com.ng`;

    const reference = `crediq_parent_${token.slice(0, 8)}_${Date.now()}`;
    const callbackUrl = `https://crediq.com.ng/parent-pay/${encodeURIComponent(token)}?reference=${encodeURIComponent(reference)}`;

    const psRes = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: paystackEmail,
        amount: spec.amountKobo,
        currency: "NGN",
        reference,
        channels: ["bank_transfer", "card", "ussd", "bank"],
        callback_url: callbackUrl,
        metadata: {
          uid: row.learner_id,
          purpose: row.purpose,
          examTrack: row.exam_track,
          parentRequestToken: token,
          paidByParent: true,
        },
      }),
    });

    const data = await psRes.json().catch(() => ({}));
    if (!psRes.ok || !data?.status || !data?.data?.authorization_url) {
      return res.status(502).json({ error: data?.message || "Could not open Paystack checkout." });
    }

    // Record latest attempted reference on the pending request (non-blocking)
    await fetch(
      `${SUPABASE_URL}/rest/v1/parent_payment_requests?token=eq.${encodeURIComponent(token)}&status=eq.pending`,
      {
        method: "PATCH",
        headers: adminHeaders(serviceKey),
        body: JSON.stringify({ paystack_reference: data.data.reference || reference }),
      }
    ).catch(() => {});

    return res.status(200).json({
      ok: true,
      authorizationUrl: data.data.authorization_url,
      reference: data.data.reference || reference,
    });
  }

  // ── POST action="verify" (Verify Paystack & unlock student Premium) ─────────
  if (action === "verify") {
    const token = String(body.token || "").trim();
    const reference = String(body.reference || "").trim();
    if (!token || !/^[A-Za-z0-9_-]{10,40}$/.test(token)) {
      return res.status(400).json({ error: "Invalid payment request link." });
    }

    const row = await fetchRequestByToken(token, serviceKey);
    if (!row) {
      return res.status(404).json({ error: "Payment request not found." });
    }

    // Idempotent shortcut if webhook already marked it paid
    if (row.status === "paid") {
      return res.status(200).json({ ok: true, verified: true, request: toPublicSummary(row) });
    }

    const refToCheck = reference || row.paystack_reference;
    if (!refToCheck) {
      return res.status(400).json({ verified: false, error: "No payment reference found yet." });
    }

    const secret = getPaystackSecretKey();
    if (!secret) {
      return res.status(500).json({ verified: false, error: "Payment configuration error." });
    }

    const psRes = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(refToCheck)}`,
      { headers: { Authorization: `Bearer ${secret}` } }
    );
    const data = await psRes.json().catch(() => ({}));
    const tx = data?.data;

    if (!psRes.ok) {
      return res.status(502).json({ verified: false, error: "Paystack is temporarily unavailable. Please retry in a moment." });
    }
    if (tx?.status === "pending" || tx?.status === "ongoing" || tx?.status === "processing") {
      return res.status(202).json({ verified: false, pending: true, error: "Payment is still processing on Paystack." });
    }
    if (!data?.status || !tx || tx.status !== "success") {
      return res.status(400).json({
        verified: false,
        error: tx?.gateway_response || "Payment was not completed.",
      });
    }

    // Strict attribution checks — never let a random reference unlock a different request
    const metaToken = tx.metadata?.parentRequestToken;
    const metaUid = tx.metadata?.uid;
    const paidKobo = Number(tx.amount) || 0;
    const currency = String(tx.currency || "NGN").toUpperCase();
    if (
      metaToken !== token ||
      metaUid !== row.learner_id ||
      currency !== "NGN" ||
      paidKobo < row.amount_kobo
    ) {
      return res.status(403).json({
        verified: false,
        error: "Payment details did not match this request.",
      });
    }

    const spec = PARENT_PLANS[row.purpose];
    const startsAt = new Date().toISOString();
    const expiresAt = spec?.durationDays
      ? new Date(Date.now() + spec.durationDays * 86400000).toISOString()
      : computeServerPremiumExpiryIso(spec?.expiryTrack || row.exam_track);

    const { error: rpcError } = await callSupabaseRpc(
      "record_verified_payment_and_grant_entitlement",
      {
        p_learner_id: row.learner_id,
        p_provider: "paystack",
        p_provider_transaction_id: refToCheck,
        p_amount: paidKobo / 100,
        p_currency: currency,
        p_provider_payload: {
          source: "parent_support_verify",
          purpose: row.purpose,
          examTrack: row.exam_track,
          parentRequestToken: token,
          paidByParent: true,
          paystack_id: tx.id,
          channel: tx.channel,
          paid_at: tx.paid_at,
        },
        p_verified_at: startsAt,
        p_entitlement_type: "premium",
        p_starts_at: startsAt,
        p_expires_at: expiresAt,
        p_source_reference: `paystack_parent:${refToCheck}`,
      }
    );

    if (rpcError) {
      console.error("[parent-pay] Entitlement RPC error:", rpcError);
      return res.status(503).json({
        verified: false,
        error: "Payment confirmed, activating Premium shortly. Please tap Retry in a few seconds.",
      });
    }

    // Credit ambassador referral conversion (non-blocking)
    try {
      await callSupabaseRpc("credit_referral_conversion_for_payment_v2", {
        p_provider_transaction_id: refToCheck,
      });
    } catch {}

    // Lock the parent request as paid so no second parent can double-pay
    await fetch(
      `${SUPABASE_URL}/rest/v1/parent_payment_requests?token=eq.${encodeURIComponent(token)}`,
      {
        method: "PATCH",
        headers: adminHeaders(serviceKey),
        body: JSON.stringify({
          status: "paid",
          paid_at: startsAt,
          paystack_reference: refToCheck,
        }),
      }
    ).catch(() => {});

    // Send instant activation confirmation email to the student (non-blocking)
    await sendPaymentConfirmationEmail({
      learnerId: row.learner_id,
      purpose: row.purpose,
      planLabel: row.plan_label,
      examTrack: row.exam_track,
      amountNgn: Math.round(paidKobo / 100),
      reference: refToCheck,
      expiresAt,
      paidByParent: true,
    }).catch(() => {});

    const updated = await fetchRequestByToken(token, serviceKey);
    return res.status(200).json({
      ok: true,
      verified: true,
      request: toPublicSummary(updated || { ...row, status: "paid", paid_at: startsAt, paystack_reference: refToCheck }),
    });
  }

  return res.status(400).json({ error: "Unsupported action." });
}
