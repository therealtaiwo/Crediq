// api/partner.js — Partner Portal API (Email OTP Auth, Live Funnel, Bank Payout Details & Ledger)
import {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY as SERVICE_KEY,
} from "./_lib/supabaseAdmin.js";

const ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  SERVICE_KEY;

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

async function verifyJwt(req) {
  const auth = req.headers.authorization || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;

  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const user = await res.json().catch(() => null);
  if (!user?.id || !user?.email) return null;
  return user;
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
  // PostgREST case-insensitive exact match using ilike without wildcards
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
    // ── POST: OTP AUTH & PARTNER SELF-SERVICE ACTIONS ────────────────────────
    if (req.method === "POST") {
      const { action, ...body } = req.body || {};

      // 1. Send 6-digit Email OTP via Supabase Auth (Brevo SMTP: hello@crediq.com.ng)
      if (action === "request_otp") {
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

        const otpRes = await fetch(`${SUPABASE_URL}/auth/v1/otp`, {
          method: "POST",
          headers: {
            apikey: ANON_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email,
            create_user: true,
            data: { role: "partner", partner_name: partnerRows[0].partner_name || "" },
          }),
        });

        if (!otpRes.ok) {
          const txt = await otpRes.text().catch(() => "");
          let msg = "Could not send login code. Please wait 60 seconds and try again.";
          try {
            const parsed = JSON.parse(txt);
            if (parsed?.msg || parsed?.error_description || parsed?.message) {
              msg = parsed.msg || parsed.error_description || parsed.message;
            }
          } catch {}
          return res.status(otpRes.status === 429 ? 429 : 400).json({ error: msg });
        }

        return res.status(200).json({
          ok: true,
          maskedEmail: maskEmail(email),
          partnerName: partnerRows[0].partner_name || partnerRows[0].referral_code,
        });
      }

      // 2. Verify 6-digit Email OTP
      if (action === "verify_otp") {
        const email = String(body.email || "").trim().toLowerCase();
        const token = String(body.token || "").replace(/\s+/g, "").trim();
        if (!email || !/^\d{6,8}$/.test(token)) {
          return res.status(400).json({ error: "Enter the 6-digit code sent to your email." });
        }

        const partnerRows = await findPartnerRowsByEmail(email);
        if (!partnerRows.length) {
          return res.status(403).json({ error: "Email is not registered as a CrediQ partner." });
        }

        let authPayload = null;
        let lastErr = "Invalid or expired code. Request a fresh code and try again.";

        for (const otpType of ["email", "magiclink", "signup"]) {
          const vRes = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
            method: "POST",
            headers: {
              apikey: ANON_KEY,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ email, token, type: otpType }),
          });
          if (vRes.ok) {
            authPayload = await vRes.json().catch(() => null);
            if (authPayload?.access_token) break;
          } else {
            const txt = await vRes.text().catch(() => "");
            try {
              const parsed = JSON.parse(txt);
              if (parsed?.msg || parsed?.error_description) {
                lastErr = parsed.msg || parsed.error_description;
              }
            } catch {}
          }
        }

        if (!authPayload?.access_token) {
          return res.status(401).json({ error: lastErr });
        }

        return res.status(200).json({
          ok: true,
          accessToken: authPayload.access_token,
          refreshToken: authPayload.refresh_token || "",
          expiresAt: authPayload.expires_at || Math.floor(Date.now() / 1000) + 3600,
          email,
        });
      }

      // 3. Authenticated Partner Self-Service: Save Nigerian Bank Payout Details
      if (action === "update_bank_details") {
        const user = await verifyJwt(req);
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

    // ── GET: PARTNER DASHBOARD DATA (JWT-VERIFIED) ───────────────────────────
    if (req.method === "GET") {
      const user = await verifyJwt(req);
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

      // Query referred learners ONLY for this partner's code(s)
      const inCodes = codes.map((c) => `"${c.replace(/"/g, "")}"`).join(",");
      const referredProfiles = codes.length
        ? await sbSelect(
            "learner_profiles",
            `select=id,display_name,referred_by,created_at&referred_by=in.(${encodeURIComponent(inCodes)})&order=created_at.desc&limit=1000`
          ).catch(() => [])
        : [];

      const learnerIds = (referredProfiles || []).map((p) => p.id).filter(Boolean);

      let sessionsRows = [];
      let paymentsRows = [];
      if (learnerIds.length > 0) {
        // Chunk in groups of 100 to stay well under PostgREST URL limits
        const chunks = [];
        for (let i = 0; i < learnerIds.length; i += 100) {
          chunks.push(learnerIds.slice(i, i + 100));
        }
        for (const chunk of chunks) {
          const inIds = chunk.join(",");
          const [sRows, pRows] = await Promise.all([
            sbSelect("learning_sessions", `select=learner_id&learner_id=in.(${inIds})&limit=2000`).catch(() => []),
            sbSelect("payments", `select=learner_id,amount,status,created_at&learner_id=in.(${inIds})&limit=1000`).catch(() => []),
          ]);
          sessionsRows = sessionsRows.concat(sRows || []);
          paymentsRows = paymentsRows.concat(pRows || []);
        }
      }

      const payoutsRows = refIds.length
        ? await sbSelect(
            "partner_payouts",
            `select=id,referral_id,referral_code,amount_ngn,bank_name,account_number,account_name,reference,notes,paid_at&referral_id=in.(${refIds.join(",")})&order=paid_at.desc&limit=100`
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

      const learnersByCode = {};
      for (const prof of referredProfiles) {
        const code = String(prof.referred_by || "").trim().toUpperCase();
        if (!code) continue;
        if (!learnersByCode[code]) learnersByCode[code] = [];
        learnersByCode[code].push(prof);
      }

      const partners = partnerRows.map((row) => {
        const code = String(row.referral_code || "").trim().toUpperCase();
        const referred = learnersByCode[code] || [];
        const meaningfulLearners = referred.filter((u) => meaningfulSet.has(u.id)).length;
        const paidUsers = referred.filter((u) => (paidByLearner[u.id] || 0) > 0);
        const paidConversions = paidUsers.length;
        const revenueNgn = paidUsers.reduce((sum, u) => sum + (paidByLearner[u.id] || 0), 0);
        const commissionRate = Number(row.commission_rate ?? 20);
        const totalEarnedNgn = Math.round((revenueNgn * commissionRate) / 100);
        const paidOutNgn = Number(row.paid_out_ngn) || 0;
        const pendingBalanceNgn = Math.max(0, totalEarnedNgn - paidOutNgn);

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
          paidConversions: Math.max(paidConversions, Number(row.conversions) || 0),
          revenueNgn,
          totalEarnedNgn,
          paidOutNgn,
          pendingBalanceNgn,
          bankName: row.bank_name || "",
          accountNumber: row.account_number || "",
          accountName: row.account_name || "",
          payoutUpdatedAt: row.payout_updated_at || null,
          shareUrl: `https://crediq.com.ng/?ref=${encodeURIComponent(code)}`,
          createdAt: row.created_at,
        };
      });

      const recentReferrals = referredProfiles.slice(0, 30).map((prof) => {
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
