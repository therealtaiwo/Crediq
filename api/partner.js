// api/partner.js — Partner Portal API (Brevo 6-Digit Email OTP, Signed Session Token, Live Funnel, Bank Details & Payout Ledger)
import crypto from "node:crypto";
import {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY as SERVICE_KEY,
} from "./_lib/supabaseAdmin.js";
import { checkBurstRateLimit, getClientIp, reportSecurityEvent } from "./_lib/securityWatchdog.js";
import { getPaystackSecretKey } from "./_lib/paystackConfig.js";

const BREVO_API_KEY = process.env.BREVO_API_KEY || "";
const PAYSTACK_SECRET_KEY = getPaystackSecretKey();
const SENDER_EMAIL = "hello@crediq.com.ng";
const SENDER_NAME = "CrediQ";

const ALLOWED_ORIGINS = new Set([
  "https://crediq.com.ng",
  "https://www.crediq.com.ng",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

function setHeaders(req, res) {
  const origin = req?.headers?.origin || "";
  if (ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Cache-Control", "no-store");
}

function sbHeaders(extra = {}) {
  return {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

async function sbSelect(table, query) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, {
    headers: sbHeaders(),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Supabase select ${table} failed (${res.status}): ${txt.slice(0, 140)}`);
  }
  return res.json();
}

function hashOtp(email, code) {
  return crypto
    .createHmac("sha256", SERVICE_KEY)
    .update(`${String(email).toLowerCase().trim()}:${String(code).trim()}`)
    .digest("hex");
}

function signPartnerToken(email) {
  const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 3600; // 7 days
  const payload = Buffer.from(
    JSON.stringify({ email: String(email).toLowerCase().trim(), role: "partner", exp })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SERVICE_KEY)
    .update(`partner_v1.${payload}`)
    .digest("base64url");
  return { token: `cqpt_${payload}.${sig}`, expiresAt: exp };
}

function verifyPartnerToken(req) {
  const auth = req.headers.authorization || "";
  const raw = auth.replace(/^Bearer\s+/i, "").trim();
  if (!raw || !raw.startsWith("cqpt_")) return null;
  const parts = raw.slice(5).split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac("sha256", SERVICE_KEY)
    .update(`partner_v1.${payload}`)
    .digest("base64url");
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data?.email || data.role !== "partner") return null;
    if (Date.now() / 1000 > Number(data.exp || 0)) return null;
    return { email: String(data.email).toLowerCase().trim() };
  } catch {
    return null;
  }
}

async function sendPartnerOtpEmail(toEmail, partnerName, code) {
  if (!BREVO_API_KEY) {
    throw new Error("Email service is not configured on the server (missing BREVO_API_KEY).");
  }
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": BREVO_API_KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: SENDER_NAME, email: SENDER_EMAIL },
      to: [{ email: toEmail, name: partnerName || "CrediQ Partner" }],
      subject: `${code} is your CrediQ Partner Portal login code`,
      htmlContent: `
        <div style="font-family: 'Onest', Arial, sans-serif; max-width: 480px; margin: 0 auto; background: #FFFCF3; border: 1px solid #E4E8E3; border-radius: 20px; padding: 28px; color: #062E22;">
          <div style="font-size: 22px; font-weight: 900; letter-spacing: -0.02em; margin-bottom: 14px;">
            CrediQ<span style="color: #F5A623;">.</span>
            <span style="font-size: 12px; font-weight: 700; color: #16684A; margin-left: 8px;">Partner Portal</span>
          </div>
          <p style="font-size: 15px; line-height: 1.55; margin: 0 0 18px;">
            Hi ${partnerName ? partnerName.replace(/[<>&]/g, "") : "Partner"}, use the 6-digit code below to sign in to your CrediQ Partner Portal:
          </p>
          <div style="background: #062E22; color: #FFFFFF; border-radius: 14px; padding: 18px; text-align: center; font-size: 32px; font-weight: 900; letter-spacing: 0.25em; margin-bottom: 18px;">
            ${code}
          </div>
          <p style="font-size: 13px; color: #526961; margin: 0;">
            This code expires in 10 minutes. If you didn’t request this code, you can safely ignore this email.
          </p>
        </div>
      `,
    }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Brevo email delivery failed (${res.status}): ${txt.slice(0, 140)}`);
  }
}

function maskStudentName(displayName, id) {
  const clean = String(displayName || "").trim();
  if (clean && !/^(learner|student|scholar|guest)$/i.test(clean)) {
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0].toUpperCase()}. ${parts[1][0].toUpperCase()}.`;
    }
    return `${parts[0].slice(0, 2)}***`;
  }
  return `Student #${String(id || "").slice(0, 4).toUpperCase()}`;
}

function maskEmail(email) {
  const [local, domain] = String(email || "").split("@");
  if (!domain) return email;
  const prefix = local.length <= 2 ? local[0] || "*" : `${local.slice(0, 2)}***`;
  return `${prefix}@${domain}`;
}

async function findPartnerRowsByEmail(email) {
  const clean = String(email || "").trim().toLowerCase();
  if (!clean) return [];
  const safe = encodeURIComponent(clean);
  const rows = await sbSelect(
    "referrals",
    `select=id,referral_code,partner_name,partner_type,partner_email,commission_rate,contact_info,notes,is_active,clicks,signups,conversions,earnings,bank_name,account_number,account_name,payout_updated_at,paid_out_ngn,created_at&partner_email=ilike.${safe}&order=created_at.desc&limit=20`
  );
  return (rows || []).filter(
    (r) => String(r.partner_email || "").trim().toLowerCase() === clean
  );
}

export default async function handler(req, res) {
  setHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(200).end();

  if (!SERVICE_KEY) {
    return res.status(500).json({ error: "Server missing SUPABASE_SERVICE_ROLE_KEY" });
  }

  try {
    // ── POST: BREVO 6-DIGIT OTP AUTH & BANK DETAILS ──────────────────────────
    if (req.method === "POST") {
      const { action, ...body } = req.body || {};

      // 1. Send 6-digit Email OTP via Brevo API
      if (action === "request_otp") {
        const otpBurst = checkBurstRateLimit(`partner_otp_req:${getClientIp(req)}`, 8, 10 * 60 * 1000);
        if (otpBurst.limited) {
          await reportSecurityEvent({
            req,
            eventType: "partner_otp_bruteforce",
            severity: "high",
            endpoint: "/api/partner",
            actorEmail: String(body.email || "").trim().toLowerCase() || null,
            summary: `Partner OTP request burst blocked (${otpBurst.count} attempts in 10 min).`,
          });
          return res.status(429).json({ error: "Too many login requests from this device. Please wait a few minutes." });
        }
        const email = String(body.email || "").trim().toLowerCase();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return res.status(400).json({ error: "Enter a valid partner email address." });
        }

        const partnerRows = await findPartnerRowsByEmail(email);
        if (!partnerRows.length) {
          return res.status(404).json({
            error:
              "No CrediQ partner account is linked to that email yet. Message the CrediQ team on WhatsApp to register your email.",
          });
        }

        // Light rate-limit: max 1 OTP per 30 seconds per email
        const recent = await sbSelect(
          "partner_otps",
          `select=created_at&email=eq.${encodeURIComponent(email)}&order=created_at.desc&limit=1`
        ).catch(() => []);
        if (recent?.[0]?.created_at) {
          const ageMs = Date.now() - new Date(recent[0].created_at).getTime();
          if (ageMs < 30_000) {
            return res.status(429).json({
              error: "A login code was just sent. Please wait 30 seconds before requesting another.",
            });
          }
        }

        const code = String(crypto.randomInt(100000, 1000000));
        const codeHash = hashOtp(email, code);
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

        const insOtp = await fetch(`${SUPABASE_URL}/rest/v1/partner_otps`, {
          method: "POST",
          headers: sbHeaders(),
          body: JSON.stringify({
            email,
            code_hash: codeHash,
            expires_at: expiresAt,
            attempts: 0,
          }),
        });
        if (!insOtp.ok) {
          return res.status(500).json({ error: "Could not create login code. Please try again." });
        }

        await sendPartnerOtpEmail(
          email,
          partnerRows[0].partner_name || partnerRows[0].referral_code,
          code
        );

        return res.status(200).json({
          ok: true,
          maskedEmail: maskEmail(email),
          partnerName: partnerRows[0].partner_name || partnerRows[0].referral_code,
        });
      }

      // 2. Verify 6-digit Email OTP
      if (action === "verify_otp") {
        const email = String(body.email || "").trim().toLowerCase();
        const token = String(body.token || "").replace(/\D/g, "").trim();
        if (!email || token.length !== 6) {
          return res.status(400).json({ error: "Enter the 6-digit code sent to your email." });
        }

        const partnerRows = await findPartnerRowsByEmail(email);
        if (!partnerRows.length) {
          return res.status(403).json({ error: "Email is not registered as a CrediQ partner." });
        }

        const otpRows = await sbSelect(
          "partner_otps",
          `select=id,code_hash,expires_at,used_at,attempts&email=eq.${encodeURIComponent(email)}&used_at=is.null&order=created_at.desc&limit=1`
        );
        const latest = otpRows?.[0];
        if (!latest) {
          return res.status(401).json({ error: "No active login code found. Request a new code." });
        }
        if (new Date(latest.expires_at).getTime() < Date.now()) {
          return res.status(401).json({ error: "That code has expired. Request a fresh code." });
        }
        if ((Number(latest.attempts) || 0) >= 5) {
          return res.status(429).json({ error: "Too many wrong attempts. Request a new code." });
        }

        const expectedHash = hashOtp(email, token);
        const match =
          latest.code_hash.length === expectedHash.length &&
          crypto.timingSafeEqual(Buffer.from(latest.code_hash), Buffer.from(expectedHash));

        if (!match) {
          const nextAttempts = (Number(latest.attempts) || 0) + 1;
          await fetch(`${SUPABASE_URL}/rest/v1/partner_otps?id=eq.${encodeURIComponent(latest.id)}`, {
            method: "PATCH",
            headers: sbHeaders(),
            body: JSON.stringify({ attempts: nextAttempts }),
          }).catch(() => {});
          if (nextAttempts >= 3) {
            await reportSecurityEvent({
              req,
              eventType: "partner_otp_bruteforce",
              severity: nextAttempts >= 5 ? "high" : "warning",
              endpoint: "/api/partner",
              actorEmail: email,
              summary: `Repeated wrong 6-digit Partner OTP guesses (${nextAttempts}/5).`,
            });
          }
          return res.status(401).json({ error: "Incorrect code. Check your email and try again." });
        }

        // Mark code used
        await fetch(`${SUPABASE_URL}/rest/v1/partner_otps?id=eq.${encodeURIComponent(latest.id)}`, {
          method: "PATCH",
          headers: sbHeaders(),
          body: JSON.stringify({ used_at: new Date().toISOString() }),
        }).catch(() => {});

        const signed = signPartnerToken(email);
        return res.status(200).json({
          ok: true,
          accessToken: signed.token,
          expiresAt: signed.expiresAt,
          email,
        });
      }

      // 2.5. Live Nigerian NUBAN Account Name Verification (OPay/PalmPay style via Paystack)
      if (action === "resolve_account") {
        const user = verifyPartnerToken(req);
        if (!user) return res.status(401).json({ error: "Session expired. Please sign in again." });

        const accountNumber = String(body.accountNumber || "").replace(/\D/g, "");
        const bankCode = String(body.bankCode || "").trim();
        if (!/^\d{10}$/.test(accountNumber) || !bankCode) {
          return res.status(400).json({ error: "Enter a 10-digit account number and select a bank." });
        }
        if (!PAYSTACK_SECRET_KEY) {
          return res.status(200).json({ ok: false, manualFallback: true, error: "Auto-lookup unavailable." });
        }

        const psRes = await fetch(
          `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
          {
            headers: {
              Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
              Accept: "application/json",
            },
          }
        );
        const psData = await psRes.json().catch(() => ({}));
        if (!psRes.ok || !psData?.status || !psData?.data?.account_name) {
          return res.status(400).json({
            ok: false,
            error: psData?.message || "Could not verify that account number with the selected bank. Check the digits or bank.",
          });
        }

        return res.status(200).json({
          ok: true,
          accountName: String(psData.data.account_name).trim(),
          accountNumber: String(psData.data.account_number || accountNumber),
        });
      }

      // 3. Authenticated Partner Self-Service: Save Nigerian Bank Payout Details
      if (action === "update_bank_details") {
        const user = verifyPartnerToken(req);
        if (!user) return res.status(401).json({ error: "Session expired. Please sign in again." });

        const partnerRows = await findPartnerRowsByEmail(user.email);
        if (!partnerRows.length) {
          return res.status(403).json({ error: "Not authorized as a partner." });
        }

        const referralId = String(body.referralId || partnerRows[0].id);
        const owned = partnerRows.find((r) => r.id === referralId);
        if (!owned) {
          return res.status(403).json({ error: "You do not have permission to edit this partner record." });
        }

        const bankName = String(body.bankName || "").trim().slice(0, 80);
        const accountNumber = String(body.accountNumber || "").replace(/\D/g, "");
        const accountName = String(body.accountName || "").trim().slice(0, 120);
        const contactInfo =
          body.contactInfo !== undefined
            ? String(body.contactInfo || "").trim().slice(0, 140)
            : owned.contact_info || "";

        if (!bankName) return res.status(400).json({ error: "Select or enter your bank name." });
        if (!/^\d{10}$/.test(accountNumber)) {
          return res.status(400).json({ error: "Account number must be exactly 10 digits (NUBAN)." });
        }
        if (accountName.length < 3) {
          return res.status(400).json({ error: "Enter the full account name as shown on your bank account." });
        }

        const patchRes = await fetch(
          `${SUPABASE_URL}/rest/v1/referrals?id=eq.${encodeURIComponent(owned.id)}`,
          {
            method: "PATCH",
            headers: sbHeaders(),
            body: JSON.stringify({
              bank_name: bankName,
              account_number: accountNumber,
              account_name: accountName,
              contact_info: contactInfo,
              payout_updated_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            }),
          }
        );

        if (!patchRes.ok) {
          return res.status(500).json({ error: "Could not save bank account details. Please try again." });
        }

        return res.status(200).json({ ok: true });
      }

      return res.status(400).json({ error: `Unknown action: ${action}` });
    }

    // ── GET: PARTNER DASHBOARD DATA ──────────────────────────────────────────
    if (req.method === "GET") {
      const user = verifyPartnerToken(req);
      if (!user) return res.status(401).json({ error: "Please sign in with your partner email." });

      const partnerRows = await findPartnerRowsByEmail(user.email);
      if (!partnerRows.length) {
        return res.status(403).json({
          error: "No partner account is linked to this email. Contact CrediQ support.",
        });
      }

      const codes = partnerRows
        .map((r) => String(r.referral_code || "").trim().toUpperCase())
        .filter(Boolean);
      const refIds = partnerRows.map((r) => r.id);

      const inCodes = codes.map((c) => `"${c.replace(/"/g, "")}"`).join(",");
      const referredProfiles = codes.length
        ? await sbSelect(
            "learner_profiles",
            `select=id,display_name,email,referred_by,created_at&referred_by=in.(${encodeURIComponent(inCodes)})&order=created_at.desc&limit=1000`
          ).catch(() => [])
        : [];

      const learnerIds = (referredProfiles || []).map((p) => p.id).filter(Boolean);

      let sessionsRows = [];
      let paymentsRows = [];
      for (let i = 0; i < learnerIds.length; i += 100) {
        const inIds = learnerIds.slice(i, i + 100).join(",");
        const [sRows, pRows] = await Promise.all([
          sbSelect("learning_sessions", `select=learner_id&learner_id=in.(${inIds})&limit=2000`).catch(() => []),
          sbSelect("payments", `select=id,learner_id,amount,status,created_at&learner_id=in.(${inIds})&limit=1000`).catch(() => []),
        ]);
        sessionsRows = sessionsRows.concat(sRows || []);
        paymentsRows = paymentsRows.concat(pRows || []);
      }

      const payoutsRows = refIds.length
        ? await sbSelect(
            "partner_payouts",
            `select=id,referral_id,referral_code,amount_ngn,bank_name,account_number,account_name,reference,notes,paid_at&referral_id=in.(${refIds.join(",")})&order=paid_at.desc&limit=100`
          ).catch(() => [])
        : [];
      // Commission events are the accounting source of truth. Exclude reversed
      // events so full refunds cannot leave stale earnings in the partner portal.
      const commissionRows = refIds.length
        ? await sbSelect(
            "referral_commission_events",
            `select=id,referral_id,learner_id,payment_id,commission_amount,reversed_at&referral_id=in.(${refIds.join(",")})&reversed_at=is.null&limit=5000`
          ).catch(() => [])
        : [];

      const meaningfulSet = new Set(sessionsRows.map((s) => s.learner_id).filter(Boolean));
      const paidByLearner = {};
      for (const p of paymentsRows) {
        if (!p?.learner_id) continue;
        const st = String(p.status || "").toLowerCase();
        if (st && !["verified", "success", "paid", "completed"].includes(st)) continue;
        paidByLearner[p.learner_id] = (paidByLearner[p.learner_id] || 0) + (Number(p.amount) || 0);
      }

      const partnerEmailByCode = {};
      for (const row of partnerRows) {
        const c = String(row.referral_code || "").trim().toUpperCase();
        if (c) partnerEmailByCode[c] = String(row.partner_email || user.email || "").trim().toLowerCase();
      }

      const isSelfReferral = (prof, code) => {
        const pEmail = partnerEmailByCode[code] || "";
        const uEmail = String(prof?.email || "").trim().toLowerCase();
        return Boolean(pEmail && uEmail && pEmail === uEmail);
      };

      const learnersByCode = {};
      for (const prof of referredProfiles) {
        const code = String(prof.referred_by || "").trim().toUpperCase();
        if (!code || isSelfReferral(prof, code)) continue;
        if (!learnersByCode[code]) learnersByCode[code] = [];
        learnersByCode[code].push(prof);
      }

      const PAYOUT_MIN_NGN = 5000;
      const PAYOUT_MIN_PAID_STUDENTS = 3;

      const partners = partnerRows.map((row) => {
        const code = String(row.referral_code || "").trim().toUpperCase();
        const referred = learnersByCode[code] || [];
        const meaningfulLearners = referred.filter((u) => meaningfulSet.has(u.id)).length;
        const commissionRate = Number(row.commission_rate ?? 20);
        const partnerCommissionEvents = (commissionRows || []).filter(
          (event) => event.referral_id === row.id
        );
        const verifiedPaymentsById = new Map(
          paymentsRows
            .filter((payment) => {
              const status = String(payment.status || "").toLowerCase();
              return !status || ["verified", "success", "paid", "completed"].includes(status);
            })
            .map((payment) => [payment.id, Number(payment.amount) || 0])
        );
        const revenueNgn = partnerCommissionEvents.reduce(
          (sum, event) => sum + (verifiedPaymentsById.get(event.payment_id) || 0), 0
        );
        const paidConversions = new Set(partnerCommissionEvents.map((event) => event.learner_id)).size;
        const totalEarnedNgn = partnerCommissionEvents.reduce(
          (sum, event) => sum + (Number(event.commission_amount) || 0), 0
        );
        const paidOutNgn = Number(row.paid_out_ngn) || 0;
        const pendingBalanceNgn = Math.max(0, totalEarnedNgn - paidOutNgn);
        const eligibleForPayout =
          pendingBalanceNgn >= PAYOUT_MIN_NGN ||
          (paidConversions >= PAYOUT_MIN_PAID_STUDENTS && pendingBalanceNgn > 0);

        return {
          id: row.id,
          code,
          partnerName: row.partner_name || code,
          partnerType: row.partner_type || "tutorial_centre",
          partnerEmail: row.partner_email || user.email,
          commissionRate,
          contactInfo: row.contact_info || "",
          isActive: row.is_active !== false,
          clicks: Number(row.clicks) || 0,
          signups: Math.max(referred.length, Number(row.signups) || 0),
          meaningfulLearners,
          paidConversions,
          revenueNgn,
          totalEarnedNgn,
          paidOutNgn,
          pendingBalanceNgn,
          payoutMinNgn: PAYOUT_MIN_NGN,
          payoutMinPaidStudents: PAYOUT_MIN_PAID_STUDENTS,
          eligibleForPayout,
          bankName: row.bank_name || "",
          accountNumber: row.account_number || "",
          accountName: row.account_name || "",
          payoutUpdatedAt: row.payout_updated_at || null,
          shareUrl: `https://crediq.com.ng/?ref=${encodeURIComponent(code)}`,
          createdAt: row.created_at,
        };
      });

      const recentReferrals = referredProfiles
        .filter((prof) => {
          const code = String(prof.referred_by || "").trim().toUpperCase();
          return code && !isSelfReferral(prof, code);
        })
        .slice(0, 30)
        .map((prof) => {
          const isPaid = (paidByLearner[prof.id] || 0) > 0;
          const isStudying = meaningfulSet.has(prof.id);
          return {
            id: prof.id.slice(0, 8),
            studentLabel: maskStudentName(prof.display_name, prof.id),
            code: String(prof.referred_by || "").toUpperCase(),
            status: isPaid ? "paid" : isStudying ? "studying" : "signed_up",
            joinedAt: prof.created_at,
          };
        });

      return res.status(200).json({
        email: user.email,
        partners,
        payouts: payoutsRows,
        recentReferrals,
      });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    console.error("[api/partner] error:", err);
    return res.status(500).json({ error: err?.message || "Internal server error" });
  }
}
