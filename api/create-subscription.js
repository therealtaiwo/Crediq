// ─── CREDIQ PAYSTACK CHECKOUT & MONTHLY SUBSCRIPTION INITIALIZER ─────────────
// Works seamlessly from BOTH Cloudflare Worker & Vercel (zero frontend key needed!).
// Supports Card, Bank Transfer (OPay / PalmPay / GTB / Zenith), and USSD,
// plus optional auto-recurring Paystack Plans when PAYSTACK_PLAN_* env vars are set.

import { verifySupabaseBearerToken } from "./_lib/supabaseAdmin.js";
import { getPaystackSecretKey } from "./_lib/paystackConfig.js";

const VALID_PLANS = {
  premium_standard_single: { amountKobo: 70100, isCombo: false, oneTime: false }, // ₦690 + ₦11 fee
  premium_standard_combo: { amountKobo: 90400, isCombo: true, oneTime: false },   // ₦890 + ₦14 fee
  premium_pro_single: { amountKobo: 100600, isCombo: false, oneTime: false },     // ₦990 + ₦16 fee
  premium_pro_combo: { amountKobo: 120900, isCombo: true, oneTime: false },       // ₦1,190 + ₦19 fee
  premium_single_monthly: { amountKobo: 79000, isCombo: false, oneTime: false },
  premium_combo_monthly: { amountKobo: 89000, isCombo: true, oneTime: false },
  premium_upgrade: { amountKobo: 70100, isCombo: false, oneTime: false },
  subject_change: { amountKobo: 45000, isCombo: false, oneTime: true },           // ₦450 one-time subject change fee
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

  const {
    purpose = "premium_standard_single",
    planType,
    examTrack = "JUPEB",
    callbackUrl,
  } = req.body || {};

  const resolvedPurpose = VALID_PLANS[purpose]
    ? purpose
    : String(planType || "").toLowerCase() === "combo"
    ? "premium_pro_combo"
    : "premium_pro_single";

  const spec = VALID_PLANS[resolvedPurpose];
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
      examTrack,
    },
  };

  if (planCode) {
    payload.plan = planCode;
  }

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
