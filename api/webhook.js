import crypto from "crypto";

// Disable Vercel Pages API body parsing so Paystack signatures are checked
// against the exact bytes Paystack sent, not JSON.stringify(parsedBody).
export const config = { api: { bodyParser: false } };

async function readRawBody(req) {
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody;
  if (typeof req.rawBody === "string") return Buffer.from(req.rawBody);
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === "string") return Buffer.from(req.body);
  if (req && typeof req[Symbol.asyncIterator] === "function") {
    const chunks = [];
    for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    return Buffer.concat(chunks);
  }
  // Test harness / non-Vercel adapters only. Production Vercel requests use
  // the raw stream because bodyParser is disabled above.
  if (req.body && typeof req.body === "object") return Buffer.from(JSON.stringify(req.body));
  return Buffer.alloc(0);
}

import {
  SUPABASE_URL,
  getSupabaseServiceRoleKey,
  callSupabaseRpc,
  computeServerPremiumExpiryIso,
} from "./_lib/supabaseAdmin.js";
import { reportSecurityEvent } from "./_lib/securityWatchdog.js";
import { getPaystackSecretKey } from "./_lib/paystackConfig.js";
import { sendPaymentConfirmationEmail } from "./_lib/paymentReceiptEmail.js";

async function findLearnerIdByEmailOrUid(uid, email) {
  const serviceRoleKey = getSupabaseServiceRoleKey();
  if (!serviceRoleKey) return uid || null;
  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
  };

  if (uid) {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/learner_profiles?select=id&id=eq.${encodeURIComponent(uid)}&limit=1`,
      { headers }
    );
    if (res.ok) {
      const rows = await res.json();
      if (Array.isArray(rows) && rows[0]?.id) return rows[0].id;
    }
  }

  if (email) {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/learner_profiles?select=id&email=ilike.${encodeURIComponent(
        String(email).trim()
      )}&limit=1`,
      { headers }
    );
    if (res.ok) {
      const rows = await res.json();
      if (Array.isArray(rows) && rows[0]?.id) return rows[0].id;
    }
  }

  return null;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const secret = getPaystackSecretKey();
  const serviceRoleKey = getSupabaseServiceRoleKey();
  if (!secret) {
    console.error("[webhook] Paystack secret key for this deployment environment not set");
    return res.status(500).json({ error: "Server configuration error" });
  }

  if (!serviceRoleKey) {
    console.error("[webhook] Supabase service-role key is missing for this deployment environment");
    return res.status(500).json({ error: "Supabase entitlement configuration unavailable" });
  }

  // 1. Verify HMAC-SHA512 against the exact raw bytes from Paystack.
  let rawBody;
  let event;
  try {
    rawBody = await readRawBody(req);
    const signature = String(req.headers["x-paystack-signature"] || "").trim();
    const expected = crypto.createHmac("sha512", secret).update(rawBody).digest();
    const supplied = /^[a-f0-9]{128}$/i.test(signature)
      ? Buffer.from(signature, "hex")
      : Buffer.alloc(0);
    const valid = supplied.length === expected.length &&
      crypto.timingSafeEqual(expected, supplied);
    if (!valid) throw new Error("invalid_signature");
    event = JSON.parse(rawBody.toString("utf8"));
  } catch {
    console.warn("[webhook] Invalid Paystack signature or malformed raw payload");
    await reportSecurityEvent({
      req,
      eventType: "forged_paystack_webhook",
      severity: "critical",
      endpoint: "/api/webhook",
      summary: "Paystack webhook rejected because its raw-body signature or payload was invalid.",
      metadata: {},
    });
    return res.status(401).json({ error: "Invalid signature" });
  }
  const eventName = event?.event || "";

  // Handle recurring Paystack subscription lifecycle events cleanly
  if (eventName === "subscription.create") {
    const sub = event.data || {};
    console.info("[webhook] Paystack monthly subscription created:", {
      subscription_code: sub.subscription_code,
      plan: sub.plan?.plan_code,
      email: sub.customer?.email,
    });
    return res.status(200).json({ received: true, event: "subscription.create" });
  }

  if (eventName === "subscription.disable" || eventName === "subscription.not_renew") {
    const sub = event.data || {};
    console.info("[webhook] Paystack subscription set to non-renewing (access continues until expires_at):", {
      subscription_code: sub.subscription_code,
      email: sub.customer?.email,
    });
    return res.status(200).json({ received: true, event: eventName });
  }

  if (eventName === "refund.processed") {
    const refData = event.data || {};
    const txRef = String(
      refData.transaction_reference || refData.transaction?.reference || ""
    ).trim();
    const customerEmail = refData.customer?.email || refData.transaction?.customer?.email || null;
    const refundAmountKobo = Number(refData.amount);
    const refundAmountNgn = Number.isFinite(refundAmountKobo) && refundAmountKobo > 0
      ? refundAmountKobo / 100
      : 0;

    if (!txRef || !refundAmountNgn) {
      await reportSecurityEvent({
        req,
        eventType: "paystack_refund_reconciliation_required",
        severity: "high",
        endpoint: "/api/webhook",
        actorEmail: customerEmail,
        summary: "Paystack refund notification lacked a usable transaction reference or refund amount. Manual reconciliation is required.",
        metadata: { hasReference: Boolean(txRef), refundAmountKobo: Number.isFinite(refundAmountKobo) ? refundAmountKobo : null },
        notifyTelegram: true,
      });
      return res.status(200).json({ received: true, event: "refund.processed", reconciliationRequired: true });
    }

    // The database function updates the payment, revokes only entitlements
    // funded by this payment, and reverses its partner commission atomically.
    // A missing payment or database outage must remain retryable.
    const { data: refundResult, error: refundError } = await callSupabaseRpc(
      "process_paystack_refund",
      {
        p_provider_transaction_id: txRef,
        p_refund_amount: refundAmountNgn,
      }
    );

    if (refundError) {
      console.error("[webhook] Refund processing failed; requesting retry:", refundError);
      await reportSecurityEvent({
        req,
        eventType: "paystack_refund_processing_deferred",
        severity: "high",
        endpoint: "/api/webhook",
        actorEmail: customerEmail,
        summary: "Paystack refund could not be fully reconciled in the database. Paystack retry requested.",
        metadata: { txRef, refundAmountNgn },
        notifyTelegram: true,
      });
      return res.status(503).json({ received: false, retryable: true, error: "Refund processing deferred" });
    }

    const outcome = Array.isArray(refundResult) ? refundResult[0]?.outcome : refundResult?.outcome;
    if (outcome === "partial_refund_review_required") {
      await reportSecurityEvent({
        req,
        eventType: "paystack_partial_refund_review_required",
        severity: "high",
        endpoint: "/api/webhook",
        actorEmail: customerEmail,
        summary: "A partial Paystack refund was received. CrediQ left the payment entitlement and partner commission unchanged pending manual review.",
        metadata: { txRef, refundAmountNgn },
        notifyTelegram: true,
      });
      return res.status(200).json({
        received: true,
        event: "refund.processed",
        txRef,
        reconciliationRequired: true,
      });
    }

    await reportSecurityEvent({
      req,
      eventType: "paystack_refund_processed",
      severity: "warning",
      endpoint: "/api/webhook",
      actorEmail: customerEmail,
      summary: `Paystack full refund processed (₦${refundAmountNgn.toLocaleString()}, Ref: ${txRef}). Payment, its Premium entitlement, and any partner commission were reconciled atomically.`,
      metadata: { txRef, refundAmountNgn },
      notifyTelegram: true,
    });
    return res.status(200).json({ received: true, event: "refund.processed", txRef });
  }

  if (eventName === "charge.dispute.create") {
    const disp = event.data || {};
    const txRef = String(disp.transaction?.reference || "").trim();
    const customerEmail = disp.customer?.email || disp.transaction?.customer?.email || null;
    const amountNgn = Math.round((Number(disp.refund_amount || disp.transaction?.amount) || 0) / 100);
    await reportSecurityEvent({
      req,
      eventType: "paystack_chargeback_dispute",
      severity: "high",
      endpoint: "/api/webhook",
      actorEmail: customerEmail,
      summary: `Paystack chargeback dispute opened (₦${amountNgn.toLocaleString()}, Ref: ${txRef || "unknown"}). Respond in Paystack Dashboard immediately.`,
      metadata: { txRef, amountNgn, reason: disp.reason || null },
      notifyTelegram: true,
    });
    return res.status(200).json({ received: true, event: "charge.dispute.create" });
  }

  if (eventName !== "charge.success") {
    return res.status(200).json({ received: true });
  }

  const tx = event.data || {};
  const reference = tx.reference;
  const amount = Number(tx.amount) || 0;
  const currency = String(tx.currency || "NGN").toUpperCase();
  const email = tx.customer?.email;
  const uid = tx.metadata?.uid || tx.metadata?.learner_id;
  const isRecurringPlanCharge = Boolean(tx.plan || tx.plan_object?.plan_code);
  const purpose = tx.metadata?.purpose || (amount >= 65000 ? "premium_upgrade" : "profile_edit");
  const examTrack = tx.metadata?.examTrack || "JUPEB";
  const minimumAmounts = {
    premium_jamb_season: 250000,
    premium_jamb_monthly: 100000,
    premium_jupeb_monthly: 100000,
    premium_dual_season: 350000,
    premium_dual_monthly: 150000,
    premium_upgrade: 70100,
    premium_standard_single: 70100,
    premium_standard_combo: 90400,
    premium_pro_single: 100600,
    premium_pro_combo: 120900,
    premium_single_monthly: 79000,
    premium_combo_monthly: 89000,
    profile_edit: 45000,
    subject_change: 45000,
  };
  const minRequired = minimumAmounts[purpose];

  if (!reference || currency !== "NGN" || !minRequired || amount < minRequired) {
    console.warn("[webhook] Payment below minimum threshold or invalid:", {
      hasReference: Boolean(reference),
      amount,
      currency,
      purpose,
      minRequired: minRequired || null,
    });

    // Paystack will not retry a permanently invalid/unknown transaction forever.
    // Persist it in the existing security-event ledger and page the founder so a
    // genuine paid-but-unmapped transaction is visible for manual reconciliation.
    await reportSecurityEvent({
      req,
      eventType: "paystack_payment_reconciliation_required",
      severity: "high",
      endpoint: "/api/webhook",
      actorEmail: email || null,
      summary: "Paystack reported a successful charge that CrediQ could not safely map to a supported purchase. Review the transaction in Paystack and reconcile it manually.",
      metadata: {
        reference: reference ? String(reference).slice(0, 120) : null,
        amountKobo: amount,
        currency,
        purpose: String(purpose || "").slice(0, 80),
        minimumRequiredKobo: minRequired || null,
        hasUid: Boolean(uid),
      },
      notifyTelegram: true,
    });

    return res.status(200).json({
      received: true,
      skipped: "manual_reconciliation_required",
    });
  }

  try {
    const learnerId = await findLearnerIdByEmailOrUid(uid, email);
    if (!learnerId) {
      // Do not acknowledge a paid transaction that cannot yet be mapped to a
      // learner. Paystack retries non-2xx webhook deliveries; acknowledging 200
      // here would permanently discard the activation attempt.
      console.error("[webhook] Learner mapping unavailable; requesting Paystack retry:", {
        hasUid: Boolean(uid),
        hasEmail: Boolean(email),
        reference,
      });
      return res.status(503).json({
        received: false,
        retryable: true,
        error: "Learner mapping is temporarily unavailable; retry webhook delivery",
      });
    }

    const startsAt = new Date().toISOString();
    const entitlementType =
      purpose === "profile_edit" ? "profile_edit" :
      purpose === "subject_change" ? "subject_change" : "premium";
    const isSeasonPass = purpose === "premium_jamb_season" || purpose === "premium_dual_season";
    const isMonthlyPass = entitlementType === "premium" && !isSeasonPass &&
      (purpose === "premium_jupeb_monthly" || purpose === "premium_jamb_monthly" || purpose === "premium_dual_monthly" || isRecurringPlanCharge || (amount >= 70000 && amount < 200000));
    const resolvedExpiryTrack =
      purpose === "premium_dual_season" ? "JUPEB" :
      purpose === "premium_jamb_season" ? "JAMB" :
      examTrack;
    const expiresAt =
      entitlementType === "premium"
        ? isMonthlyPass
          ? new Date(Date.now() + 31 * 86400000).toISOString()
          : computeServerPremiumExpiryIso(resolvedExpiryTrack)
        : new Date(Date.now() + 24 * 3600 * 1000).toISOString();

    const { error: rpcError } = await callSupabaseRpc(
      "record_verified_payment_and_grant_entitlement",
      {
        p_learner_id: learnerId,
        p_provider: "paystack",
        p_provider_transaction_id: String(reference).trim(),
        p_amount: amount / 100,
        p_currency: currency,
        p_provider_payload: {
          source: "paystack_webhook",
          purpose,
          examTrack,
          paystack_id: tx.id,
          paid_at: tx.paid_at,
          customer_email: email,
        },
        p_verified_at: startsAt,
        p_entitlement_type: entitlementType,
        p_starts_at: startsAt,
        p_expires_at: expiresAt,
        p_source_reference: `paystack_webhook:${reference}`,
      }
    );

    if (rpcError) {
      console.error("[webhook] RPC error:", rpcError);
      return res.status(500).json({ error: "Database entitlement grant failed" });
    }

    // If this payment fulfilled a Parent Support link, mark it paid immediately (prevents double-pay)
    const parentRequestToken = tx.metadata?.parentRequestToken;
    if (parentRequestToken && typeof parentRequestToken === "string") {
      try {
        await fetch(
          `${SUPABASE_URL}/rest/v1/parent_payment_requests?token=eq.${encodeURIComponent(parentRequestToken)}`,
          {
            method: "PATCH",
            headers: {
              apikey: serviceRoleKey,
              Authorization: `Bearer ${serviceRoleKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              status: "paid",
              paid_at: startsAt,
              paystack_reference: String(reference).trim(),
            }),
          }
        );
      } catch (parentPatchErr) {
        console.warn("[webhook] Parent payment request status sync deferred:", parentPatchErr);
      }
    }

    if (entitlementType === "premium") {
      try {
        const { error: referralError } = await callSupabaseRpc(
          "credit_referral_conversion_for_payment_v2",
          {
            p_provider_transaction_id: String(reference).trim(),
          }
        );
        if (referralError) {
          console.error("[webhook] Referral commission credit deferred:", referralError);
          // Ask Paystack to retry. The payment/entitlement RPC is idempotent,
          // and the referral ledger prevents duplicate commission on replay.
          return res.status(500).json({ error: "Referral commission processing deferred" });
        }
      } catch (referralError) {
        console.error("[webhook] Referral commission RPC unavailable:", referralError);
        return res.status(500).json({ error: "Referral commission processing deferred" });
      }
      // Send instant activation confirmation email to the student (non-blocking)
      await sendPaymentConfirmationEmail({
        learnerId,
        fallbackEmail: email || "",
        purpose,
        examTrack,
        amountNgn: Math.round(amount / 100),
        reference: String(reference).trim(),
        expiresAt,
        paidByParent: Boolean(tx.metadata?.paidByParent || parentRequestToken),
      }).catch(() => {});
    }

    console.log(`[webhook] Entitlement (${entitlementType}) granted for learner ${learnerId}, ref: ${reference}`);
    return res.status(200).json({ received: true, granted: true });
  } catch (err) {
    console.error("[webhook] Unexpected error:", err);
    return res.status(500).json({ error: "Webhook processing error" });
  }
}
