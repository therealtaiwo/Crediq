import {
  verifySupabaseBearerToken,
  callSupabaseRpc,
  computeServerPremiumExpiryIso,
  getSupabaseServiceRoleKey,
} from "./_lib/supabaseAdmin.js";
import { checkBurstRateLimit, getClientIp, reportSecurityEvent } from "./_lib/securityWatchdog.js";
import { getPaystackSecretKey } from "./_lib/paystackConfig.js";
import { sendPaymentConfirmationEmail } from "./_lib/paymentReceiptEmail.js";

const PURPOSE_CONFIG = {
  // Current 2027 pricing
  premium_jamb_season: {
    minAmountKobo: 250000, // ₦2,500 one-time — JAMB Pass till exam day
    entitlementType: "premium",
    durationDays: null,
    expiryTrack: "JAMB",
  },
  premium_jamb_monthly: {
    minAmountKobo: 100000, // ₦1,000/month — JAMB Monthly Pass
    entitlementType: "premium",
    durationDays: 31,
  },
  premium_jupeb_monthly: {
    minAmountKobo: 100000, // ₦1,000/month — JUPEB Monthly Pass
    entitlementType: "premium",
    durationDays: 31,
  },
  premium_dual_season: {
    minAmountKobo: 350000, // ₦3,500 one-time — JAMB + JUPEB Dual Pass till exam day
    entitlementType: "premium",
    durationDays: null,
    expiryTrack: "JUPEB",
  },
  premium_dual_monthly: {
    minAmountKobo: 150000, // ₦1,500/month — JAMB + JUPEB Dual Monthly Pass
    entitlementType: "premium",
    durationDays: 31,
  },
  premium_monthly: {
    minAmountKobo: 79000, // ₦790/month — single unified CrediQ Pass (JAMB & JUPEB)
    entitlementType: "premium",
    durationDays: 31,
  },
  premium_upgrade: {
    minAmountKobo: 70100,
    entitlementType: "premium",
    durationDays: 31,
  },
  premium_standard_single: {
    minAmountKobo: 70100, // ₦690 + ₦11 Paystack 1.5% fee
    entitlementType: "premium",
    durationDays: 31,
  },
  premium_standard_combo: {
    minAmountKobo: 90400, // ₦890 + ₦14 Paystack 1.5% fee
    entitlementType: "premium",
    durationDays: 31,
  },
  premium_pro_single: {
    minAmountKobo: 100600, // ₦990 + ₦16 Paystack 1.5% fee
    entitlementType: "premium",
    durationDays: 31,
  },
  premium_pro_combo: {
    minAmountKobo: 120900, // ₦1,190 + ₦19 Paystack 1.5% fee
    entitlementType: "premium",
    durationDays: 31,
  },
  premium_single_monthly: {
    minAmountKobo: 79000, // ₦790/month — Single Exam (JAMB or JUPEB)
    entitlementType: "premium",
    durationDays: 31,
  },
  premium_combo_monthly: {
    minAmountKobo: 89000, // ₦890/month — Dual Exam (JAMB + JUPEB)
    entitlementType: "premium",
    durationDays: 31,
  },
  profile_edit: {
    minAmountKobo: 45000, // ₦450
    entitlementType: "profile_edit",
  },
  subject_change: {
    minAmountKobo: 45000, // ₦450
    entitlementType: "subject_change",
  },
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ verified: false, error: "Method not allowed" });
  }

  // 1. Authenticate caller via Supabase JWT
  const { user, error: authError } = await verifySupabaseBearerToken(req);
  if (authError || !user?.id) {
    return res.status(401).json({ verified: false, error: "Authentication required" });
  }

  const burst = checkBurstRateLimit(`verify_pay:${user.id}:${getClientIp(req)}`, 12, 5 * 60 * 1000);
  if (burst.limited) {
    await reportSecurityEvent({
      req,
      eventType: "payment_verify_bruteforce",
      severity: "high",
      endpoint: "/api/verify-payment",
      actorEmail: user.email || null,
      actorId: user.id,
      summary: `Rapid payment verification burst blocked (${burst.count} attempts in 5 min).`,
    });
    return res.status(429).json({ verified: false, error: "Too many verification attempts. Please wait a few minutes." });
  }

  const { reference, purpose: requestedPurpose, examTrack = "JUPEB" } = req.body || {};
  if (!reference || typeof reference !== "string" || reference.trim().length < 5) {
    return res.status(400).json({ verified: false, error: "Missing or invalid payment reference" });
  }

  const secretKey = getPaystackSecretKey();
  if (!secretKey) {
    console.error("[verify-payment] Paystack secret key for this deployment environment not set");
    return res.status(500).json({ verified: false, error: "Server payment configuration error" });
  }

  const serviceRoleKey = getSupabaseServiceRoleKey();
  if (!serviceRoleKey) {
    console.error("[verify-payment] SUPABASE_SERVICE_ROLE_KEY not set");
    return res.status(500).json({
      verified: false,
      code: "SUPABASE_SERVICE_ROLE_KEY_MISSING",
      error: "Server entitlement configuration error",
      diagnostics: {
        vercelEnvironment: process.env.VERCEL_ENV || "unknown",
        serviceRoleKeyConfigured: false,
        acceptedVariableNames: ["SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SERVICE_KEY"],
        supabaseUrlConfigured: Boolean(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL),
      },
    });
  }

  try {
    // 2. Verify transaction directly with Paystack
    const paystackRes = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference.trim())}`,
      {
        headers: {
          Authorization: `Bearer ${secretKey}`,
        },
      }
    );

    const data = await paystackRes.json().catch(() => ({}));
    const tx = data?.data;

    if (!paystackRes.ok) {
      console.error("[verify-payment] Paystack verification unavailable:", paystackRes.status, data?.message);
      return res.status(502).json({
        verified: false,
        code: "PAYSTACK_UNAVAILABLE",
        error: "Paystack is temporarily unavailable. Verification will be retried.",
      });
    }

    if (tx?.status === "pending" || tx?.status === "ongoing" || tx?.status === "processing") {
      return res.status(202).json({
        verified: false,
        code: "PAYMENT_PENDING",
        error: "Paystack has not completed processing this payment yet.",
      });
    }

    if (!data?.status || !tx || tx.status !== "success") {
      return res.status(400).json({
        verified: false,
        code: "PAYMENT_NOT_SUCCESSFUL",
        error: tx?.gateway_response || data?.message || "Paystack has not confirmed a successful payment",
      });
    }

    // Paystack's signed transaction metadata is the source of truth for the plan.
    // The client-supplied purpose is only a fallback for legacy transactions without metadata.
    const purpose = tx.metadata?.purpose || requestedPurpose || "premium_upgrade";
    const purposeSpec = PURPOSE_CONFIG[purpose];
    if (!purposeSpec) {
      return res.status(400).json({ verified: false, error: "Unknown payment purpose. Please contact support with your payment reference." });
    }
    const verifiedExamTrack = tx.metadata?.examTrack || examTrack;

    // 3. Enforce exact kobo threshold & currency
    const paidKobo = Number(tx.amount) || 0;
    const currency = String(tx.currency || "NGN").toUpperCase();
    if (currency !== "NGN" || paidKobo < purposeSpec.minAmountKobo) {
      await reportSecurityEvent({
        req,
        eventType: "payment_amount_tamper",
        severity: "high",
        endpoint: "/api/verify-payment",
        actorEmail: user.email || null,
        actorId: user.id,
        summary: `Insufficient payment amount submitted (${paidKobo} kobo vs required ${purposeSpec.minAmountKobo} kobo).`,
        metadata: { reference: reference.trim(), purpose, currency, paidKobo },
      });
      return res.status(400).json({
        verified: false,
        error: `Insufficient payment amount (received ${paidKobo} kobo, required ${purposeSpec.minAmountKobo} kobo)`,
      });
    }

    // 4. Verify payer identity matches the authenticated learner (if email or metadata.uid is present)
    const txEmail = tx.customer?.email ? String(tx.customer.email).trim().toLowerCase() : null;
    const userEmail = user.email ? String(user.email).trim().toLowerCase() : null;
    const metaUid = tx.metadata?.uid || tx.metadata?.learner_id || null;

    if (metaUid && metaUid !== user.id) {
      await reportSecurityEvent({
        req,
        eventType: "payment_account_mismatch",
        severity: "high",
        endpoint: "/api/verify-payment",
        actorEmail: user.email || null,
        actorId: user.id,
        summary: "User attempted to claim a Paystack payment reference belonging to another account.",
        metadata: { reference: reference.trim(), metaUid },
      });
      return res.status(403).json({
        verified: false,
        error: "Payment reference belongs to a different account",
      });
    }
    if (!metaUid && txEmail && userEmail && txEmail !== userEmail) {
      await reportSecurityEvent({
        req,
        eventType: "payment_account_mismatch",
        severity: "high",
        endpoint: "/api/verify-payment",
        actorEmail: user.email || null,
        actorId: user.id,
        summary: "User attempted to verify a Paystack payment whose customer email did not match.",
        metadata: { reference: reference.trim(), txEmail },
      });
      return res.status(403).json({
        verified: false,
        error: "Payment customer email does not match authenticated user",
      });
    }

    // A reference alone is not proof of ownership. If Paystack supplies neither
    // the server-stamped learner UID nor a customer email we can match, fail
    // closed rather than allowing any signed-in account to claim the payment.
    if (!metaUid && (!txEmail || !userEmail)) {
      await reportSecurityEvent({
        req,
        eventType: "payment_identity_unverifiable",
        severity: "high",
        endpoint: "/api/verify-payment",
        actorEmail: user.email || null,
        actorId: user.id,
        summary: "Manual payment verification rejected because the Paystack transaction had no verifiable account identity.",
        metadata: { reference: reference.trim(), hasTransactionEmail: Boolean(txEmail), hasUserEmail: Boolean(userEmail) },
      });
      return res.status(403).json({
        verified: false,
        error: "We could not verify that this payment belongs to your account. Please contact support with your payment reference.",
      });
    }

    // 5. Record verified payment and grant entitlement via existing Supabase SECURITY DEFINER RPC
    const startsAt = new Date().toISOString();
    const isMonthlyPass =
      Boolean(purposeSpec.durationDays) || (!purposeSpec.expiryTrack && paidKobo >= 70000 && paidKobo < 200000);
    const expiresAt =
      purposeSpec.entitlementType === "premium"
        ? isMonthlyPass
          ? new Date(Date.now() + (purposeSpec.durationDays || 31) * 86400000).toISOString()
          : computeServerPremiumExpiryIso(purposeSpec.expiryTrack || verifiedExamTrack)
        : new Date(Date.now() + 24 * 3600 * 1000).toISOString();

    const { data: rpcResult, error: rpcError } = await callSupabaseRpc(
      "record_verified_payment_and_grant_entitlement",
      {
        p_learner_id: user.id,
        p_provider: "paystack",
        p_provider_transaction_id: reference.trim(),
        p_amount: paidKobo / 100,
        p_currency: currency,
        p_provider_payload: {
          purpose,
          examTrack: verifiedExamTrack,
          paystack_id: tx.id,
          channel: tx.channel,
          paid_at: tx.paid_at,
          customer_email: txEmail,
        },
        p_verified_at: startsAt,
        p_entitlement_type: purposeSpec.entitlementType,
        p_starts_at: startsAt,
        p_expires_at: expiresAt,
        p_source_reference: `paystack:${reference.trim()}`,
      }
    );

    if (rpcError) {
      console.error("[verify-payment] RPC error:", rpcError);
      return res.status(503).json({
        verified: false,
        code: "ENTITLEMENT_GRANT_RETRYABLE",
        error: "Payment was verified, but CrediQ could not activate the entitlement yet. Please retry shortly.",
      });
    }

    // 6. Credit ambassador referral conversion on premium upgrade (non-blocking)
    if (purposeSpec.entitlementType === "premium") {
      try {
        const { error: referralError } = await callSupabaseRpc(
          "credit_referral_conversion_for_payment_v2",
          {
            p_provider_transaction_id: reference.trim(),
          }
        );
        if (referralError) {
          // Payment is already verified. Do not turn a partner-accounting
          // outage into a failed student payment; a retry remains safe.
          console.error("[verify-payment] Referral commission credit deferred:", referralError);
        }
      } catch (referralError) {
        console.error("[verify-payment] Referral commission RPC unavailable:", referralError);
      }

      // Send instant activation receipt email to the student (non-blocking)
      await sendPaymentConfirmationEmail({
        learnerId: user.id,
        fallbackEmail: userEmail || txEmail || "",
        purpose,
        examTrack: verifiedExamTrack,
        amountNgn: Math.round(paidKobo / 100),
        reference: reference.trim(),
        expiresAt,
        paidByParent: Boolean(tx.metadata?.paidByParent),
      }).catch(() => {});
    }

    return res.status(200).json({
      verified: true,
      purpose,
      reference: reference.trim(),
      amount: paidKobo,
      email: txEmail || userEmail,
      paidAt: tx.paid_at || startsAt,
      premiumExpiry: expiresAt,
      entitlement: Array.isArray(rpcResult) ? rpcResult[0] : rpcResult,
    });
  } catch (err) {
    console.error("[verify-payment] Unexpected error:", err);
    return res.status(500).json({ verified: false, error: "Could not verify payment with Paystack" });
  }
}
