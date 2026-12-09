// ─── CREDIQ PAYSTACK MONTHLY SUBSCRIPTION INITIALIZER ────────────────────────
// Supports both Paystack auto-recurring Monthly Plans (cards) AND 1-tap 30-day
// Bank Transfer / OPay / USSD passes (hybrid Nigerian billing).
//
// Optional Vercel env vars when ready to turn off FREE_LAUNCH_MODE:
//   PAYSTACK_SECRET_KEY
//   PAYSTACK_PLAN_SINGLE  (e.g. PLN_xxxx — ₦990/mo Single Exam)
//   PAYSTACK_PLAN_COMBO   (e.g. PLN_yyyy — ₦1,190/mo Dual Exam Combo)

import { verifySupabaseBearerToken } from "./_lib/supabaseAdmin.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) {
    return res.status(500).json({ error: "Missing PAYSTACK_SECRET_KEY" });
  }

  const { user, error: authErr } = await verifySupabaseBearerToken(req);
  if (authErr || !user?.id || !user?.email) {
    return res.status(401).json({ error: "Please sign in to subscribe." });
  }

  const { planType = "single", examTrack = "JUPEB", callbackUrl } = req.body || {};
  const isCombo = String(planType).toLowerCase() === "combo";
  const planCode = isCombo
    ? process.env.PAYSTACK_PLAN_COMBO || ""
    : process.env.PAYSTACK_PLAN_SINGLE || "";
  const amountKobo = isCombo ? 119000 : 99000; // ₦1,190 or ₦990

  const payload = {
    email: user.email,
    amount: amountKobo,
    currency: "NGN",
    channels: ["card", "bank", "ussd", "bank_transfer"],
    callback_url: callbackUrl || "https://credi-q.vercel.app/",
    metadata: {
      uid: user.id,
      purpose: "premium_upgrade",
      planType: isCombo ? "combo" : "single",
      examTrack,
    },
  };
  // Attach Paystack recurring Plan code if configured (auto-renews monthly on cards)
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
      reference: data.data.reference,
      recurring: Boolean(planCode),
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Payment initialization error" });
  }
}
