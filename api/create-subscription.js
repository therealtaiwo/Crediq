// ─── CREDIQ PAYSTACK CHECKOUT & MONTHLY SUBSCRIPTION INITIALIZER ─────────────
// Works seamlessly from BOTH Cloudflare Worker & Vercel (zero frontend key needed!).
// Supports Card, Bank Transfer (OPay / PalmPay / GTB / Zenith), and USSD,
// plus optional auto-recurring Paystack Plans when PAYSTACK_PLAN_* env vars are set.

import { verifySupabaseBearerToken } from "./_lib/supabaseAdmin.js";
import { getPaystackSecretKey } from "./_lib/paystackConfig.js";

const VALID_PLANS = {
  // Current 2027 pricing (Exam-day passes + monthly options — zero auto-debit)
  premium_jamb_season: { amountKobo: 250000, isCombo: false, oneTime: true, defaultTrack: "JAMB" },
  premium_jamb_monthly: { amountKobo: 100000, isCombo: false, oneTime: true, defaultTrack: "JAMB" },
  premium_jupeb_monthly: { amountKobo: 100000, isCombo: false, oneTime: true, defaultTrack: "JUPEB" },
  premium_dual_season: { amountKobo: 350000, isCombo: true, oneTime: true, defaultTrack: "JUPEB" },
  premium_dual_monthly: { amountKobo: 150000, isCombo: true, oneTime: true, defaultTrack: "JUPEB" },
  // Legacy plans kept for backward compatibility
  premium_standard_single: { amountKobo: 70100, isCombo: false, oneTime: false },
  premium_standard_combo: { amountKobo: 90400, isCombo: true, oneTime: false },
  premium_pro_single: { amountKobo: 100600, isCombo: false, oneTime: false },
  premium_pro_combo: { amountKobo: 120900, isCombo: true, oneTime: false },
  premium_single_monthly: { amountKobo: 79000, isCombo: false, oneTime: false },
  premium_combo_monthly: { amountKobo: 89000, isCombo: true, oneTime: false },
  premium_upgrade: { amountKobo: 70100, isCombo: false, oneTime: false },
  subject_change: { amountKobo: 45000, isCombo: false, oneTime: true },
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const secret = getPaystackSecretKey();
  if (!secret) {
    return res.status(500).json({ error: "Missing Paystack secret key for this deployment environment" });
  }

  const { user, error: authErr } = await verifySupabaseBearerToken(req);
  if (authErr || !user?.id || !user?.email) {
    return res.status(401).json({ error: "Please sign in to subscribe." });
  }

  const { purpose: requestedPurpose, planType, examTrack = "JUPEB", callbackUrl } = req.body || {};
  let resolvedPurpose;

  if (requestedPurpose == null || requestedPurpose === "") {
    // Preserve the legacy planType-only request contract.
    resolvedPurpose = planType
      ? String(planType).toLowerCase() === "combo" ? "premium_pro_combo" : "premium_pro_single"
      : "premium_standard_single";
  } else if (Object.prototype.hasOwnProperty.call(VALID_PLANS, requestedPurpose)) {
    resolvedPurpose = requestedPurpose;
  } else {
    return res.status(400).json({ error: "Unsupported payment purpose", code: "UNSUPPORTED_PAYMENT_PURPOSE" });
  }

  const spec = VALID_PLANS[resolvedPurpose];
  const normalizedTrack = String(examTrack || "").toUpperCase();
  if (!["JAMB", "JUPEB"].includes(normalizedTrack)) {
    return res.status(400).json({ error: "Unsupported exam track", code: "UNSUPPORTED_EXAM_TRACK" });
  }

  const planCode = spec.oneTime
    ? ""
    : spec.isCombo
    ? process.env.PAYSTACK_PLAN_COMBO || ""
    : process.env.PAYSTACK_PLAN_SINGLE || "";

  const reference = `crediq_${user.id}_${Date.now()}`;
  const safeCallback =
    typeof callbackUrl === "string" && /^https:\/\/[a-z0-9.-]+/i.test(callbackUrl)
      ? callbackUrl
      : "https://crediq.com.ng/";

  const payload = {
    email: user.email,
    amount: spec.amountKobo,
    currency: "NGN",
    reference,
    channels: ["bank_transfer", "card", "ussd", "bank"],
    callback_url: safeCallback,
    metadata: {
      uid: user.id,
      purpose: resolvedPurpose,
      planType: spec.isCombo ? "combo" : "single",
      examTrack: normalizedTrack,
    },
  };

  if (planCode) payload.plan = planCode;

  try {
    const psRes = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    const data = await psRes.json();
    if (!psRes.ok || !data?.status) {
      return res.status(502).json({ error: data?.message || "Paystack initialization failed" });
    }
    return res.status(200).json({
      authorizationUrl: data.data.authorization_url,
      reference: data.data.reference || reference,
      purpose: resolvedPurpose,
      amountKobo: spec.amountKobo,
      recurring: Boolean(planCode),
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Payment initialization error" });
  }
}
