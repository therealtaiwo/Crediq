// ─── CREDIQ FOUNDER HQ ADMIN API (SERVER-SIDE ZERO-TRUST GATE) ───────────────
// Strictly locked to taiwooloyedewrites@gmail.com via live Supabase JWT check.
// Never exposed in public frontend navigation. Returns 403 to all other users.

import webpush from "web-push";
import {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  FREE_LAUNCH_MODE,
  verifySupabaseBearerToken,
  callSupabaseRpc,
} from "./_lib/supabaseAdmin.js";

const STRICT_FOUNDER_EMAIL = "taiwooloyedewrites@gmail.com";

function sbHeaders(extra = {}) {
  return {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

async function sbCount(table, filter = "") {
  const url = `${SUPABASE_URL}/rest/v1/${table}?select=id${filter ? `&${filter}` : ""}`;
  const res = await fetch(url, {
    method: "HEAD",
    headers: sbHeaders({ Prefer: "count=exact" }),
  });
  const cr = res.headers.get("content-range") || "";
  const m = cr.match(/\/(\d+)$/);
  return m ? Number(m[1]) : 0;
}

async function sbSelect(table, query = "") {
  const url = `${SUPABASE_URL}/rest/v1/${table}?${query}`;
  const res = await fetch(url, { headers: sbHeaders() });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Supabase ${table} query failed (${res.status}): ${txt.slice(0, 140)}`);
  }
  return res.json();
}

async function sbSelectAll(table, query = "", pageSize = 1000) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const separator = query ? "&" : "";
    const url = `${SUPABASE_URL}/rest/v1/${table}?${query}${separator}limit=${pageSize}`;
    const res = await fetch(url, {
      headers: sbHeaders({ Range: `${offset}-${offset + pageSize - 1}`, "Range-Unit": "items" }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Supabase ${table} paged query failed (${res.status}): ${detail.slice(0, 140)}`);
    }
    const page = await res.json();
    rows.push(...page);
    if (!Array.isArray(page) || page.length < pageSize) break;
  }
  return rows;
}

export default async function handler(req, res) {
  // 1. Strict server-side Supabase JWT verification
  const { user, error: authErr } = await verifySupabaseBearerToken(req);
  if (authErr || !user?.id || !user?.email) {
    return res.status(401).json({ error: "Authentication required" });
  }

  // 2. Strict single-owner email gate (never trusts client claims!)
  if (String(user.email).trim().toLowerCase() !== STRICT_FOUNDER_EMAIL) {
    return res.status(403).json({ error: "Forbidden" });
  }

  if (!SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(500).json({ error: "Missing SUPABASE_SERVICE_ROLE_KEY on server" });
  }

  try {
    // ── GET: READ-ONLY TELEMETRY & TABLES ──────────────────────────────────
    if (req.method === "GET") {
      const view = String(req.query?.view || "overview");

      if (view === "overview") {
        const [
          totalStudents,
          totalSessions,
          totalQuestions,
          activePushDevices,
          cachedNotes,
          cachedAiExplanations,
          openAnomalies,
          entitlementRows,
          paymentRows,
        ] = await Promise.all([
          sbCount("learner_profiles"),
          sbCount("learning_sessions"),
          sbCount("questions"),
          sbCount("push_subscriptions", "enabled=eq.true"),
          sbCount("topic_notes"),
          sbCount("question_ai_cache"),
          sbCount("content_anomalies", "status=neq.resolved"),
          sbSelect("entitlements", "select=id,learner_id,status,expires_at,source&entitlement_type=eq.premium&status=eq.active&limit=1000"),
          sbSelect("payments", "select=id,amount,currency,status,created_at&limit=1000"),
        ]);

        const nowMs = Date.now();
        const activePremiumCount = (entitlementRows || []).filter((e) => {
          if (!e.expires_at) return true;
          return new Date(e.expires_at).getTime() > nowMs;
        }).length;

        const verifiedPayments = (paymentRows || []).filter(
          (p) => !p.status || ["verified", "success", "paid", "completed"].includes(String(p.status).toLowerCase())
        );
        const totalRevenueNgn = verifiedPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

        // Live health flags (never exposes secret values — booleans only!)
        const health = {
          supabaseServiceRole: Boolean(SUPABASE_SERVICE_ROLE_KEY),
          paystackSecretKey: Boolean(process.env.PAYSTACK_SECRET_KEY),
          paystackMode: process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_live_")
            ? "LIVE"
            : process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_")
            ? "TEST"
            : "UNSET",
          groqAi: Boolean(process.env.GROQ_API_KEY),
          geminiAi: Boolean(process.env.GEMINI_API_KEY),
          vapidPush: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
          cronSecret: Boolean(process.env.CRON_SECRET),
          freeLaunchMode: FREE_LAUNCH_MODE,
        };

        return res.status(200).json({
          founder: user.email,
          timestamp: new Date().toISOString(),
          stats: {
            totalStudents,
            activePremiumCount,
            totalRevenueNgn,
            totalPaymentsCount: verifiedPayments.length,
            totalSessions,
            totalQuestions,
            activePushDevices,
            cachedNotes,
            cachedAiExplanations,
            openAnomalies,
          },
          health,
        });
      }

      if (view === "users") {
        const q = String(req.query?.q || "").trim();
        const filter = q
          ? `&or=(email.ilike.*${encodeURIComponent(q)}*,display_name.ilike.*${encodeURIComponent(q)}*)`
          : "";
        const [profiles, ents] = await Promise.all([
          sbSelect(
            "learner_profiles",
            `select=id,display_name,email,course,learner_group,subjects,target_university,whatsapp,is_test_account,created_at&order=created_at.desc&limit=80${filter}`
          ),
          sbSelect(
            "entitlements",
            "select=id,learner_id,status,source,expires_at,created_at&entitlement_type=eq.premium&status=eq.active&limit=1000"
          ),
        ]);

        const nowMs = Date.now();
        const entByUser = {};
        for (const e of ents || []) {
          if (!e.expires_at || new Date(e.expires_at).getTime() > nowMs) {
            if (!entByUser[e.learner_id]) entByUser[e.learner_id] = e;
          }
        }

        const users = (profiles || []).map((p) => ({
          ...p,
          activePass: entByUser[p.id] || null,
        }));
        return res.status(200).json({ users });
      }

      if (view === "student") {
        const learnerId = String(req.query?.id || "").trim();
        if (!learnerId) return res.status(400).json({ error: "Missing student id" });
        // A missing optional table/column must not make the entire student record unusable.
        const safeSelect = async (table, query) => {
          try { return { data: await sbSelect(table, query), error: null }; }
          catch (e) { return { data: [], error: e.message }; }
        };
        const [profileResult, entitlementResult, paymentResult, sessionResult, authResult] = await Promise.all([
          safeSelect("learner_profiles", `select=*&id=eq.${encodeURIComponent(learnerId)}&limit=1`),
          safeSelect("entitlements", `select=*&learner_id=eq.${encodeURIComponent(learnerId)}&order=created_at.desc&limit=100`),
          safeSelect("payments", `select=*&learner_id=eq.${encodeURIComponent(learnerId)}&order=created_at.desc&limit=100`),
          safeSelect("learning_sessions", `select=*&learner_id=eq.${encodeURIComponent(learnerId)}&order=created_at.desc&limit=50`),
          fetch(`${SUPABASE_URL}/auth/v1/admin/users/${encodeURIComponent(learnerId)}`, { headers: sbHeaders() }).catch((e) => ({ ok: false, json: async () => null, error: e.message })),
        ]);
        if (profileResult.error) return res.status(500).json({ error: `Could not load learner profile: ${profileResult.error}` });
        if (!profileResult.data?.[0]) return res.status(404).json({ error: "Student profile not found" });
        const authUser = authResult.ok ? await authResult.json().catch(() => null) : null;
        return res.status(200).json({
          profile: profileResult.data[0],
          auth: authUser ? { id: authUser.id, email: authUser.email, emailConfirmedAt: authUser.email_confirmed_at, lastSignInAt: authUser.last_sign_in_at, createdAt: authUser.created_at, bannedUntil: authUser.banned_until, confirmed: Boolean(authUser.email_confirmed_at) } : null,
          entitlements: entitlementResult.data || [],
          payments: paymentResult.data || [],
          sessions: sessionResult.data || [],
          sectionErrors: { entitlements: entitlementResult.error, payments: paymentResult.error, sessions: sessionResult.error, auth: authResult.ok ? null : (authResult.error || `Auth lookup failed (${authResult.status})`) },
        });
      }
      if (view === "payments") {
        const [payments, profiles] = await Promise.all([
          sbSelect(
            "payments",
            "select=id,learner_id,provider,provider_transaction_id,amount,currency,status,provider_payload,verified_at,created_at&order=created_at.desc&limit=100"
          ),
          sbSelect("learner_profiles", "select=id,display_name,email&limit=1000"),
        ]);
        const pMap = Object.fromEntries((profiles || []).map((p) => [p.id, p]));
        return res.status(200).json({
          payments: (payments || []).map((tx) => ({
            ...tx,
            learnerName: pMap[tx.learner_id]?.display_name || "Unknown",
            learnerEmail: pMap[tx.learner_id]?.email || tx.provider_payload?.customer_email || "",
          })),
        });
      }

      if (view === "anomalies") {
        const anomalies = await sbSelect(
          "content_anomalies",
          "select=id,category,status,summary,details,question_id,detected_at,resolved_at&order=detected_at.desc&limit=80"
        );
        return res.status(200).json({ anomalies: anomalies || [] });
      }

      if (view === "partners") {
        const [refRows, referredProfiles, sessionsRows, paymentsRows, commissionRows, payoutRows] = await Promise.all([
          sbSelect(
            "referrals",
            "select=id,referral_code,referrer_learner_id,partner_name,partner_type,commission_rate,contact_info,notes,is_active,clicks,signups,conversions,earnings,created_at,updated_at&order=created_at.desc&limit=300"
          ),
          sbSelect(
            "learner_profiles",
            "select=id,display_name,email,referred_by,created_at&referred_by=not.is.null&limit=2000"
          ),
          sbSelect("learning_sessions", "select=learner_id&limit=5000"),
          sbSelect("payments", "select=learner_id,amount,status&limit=2000"),
          sbSelect("partner_commissions", "select=id,referral_id,commission_amount_ngn,status,payout_id&limit=10000"),
          sbSelect("partner_payouts", "select=id,referral_id,payout_month,amount_ngn,status,paid_at,payment_reference,notes&order=payout_month.desc&limit=1000"),
        ]);

        const meaningfulSet = new Set(
          (sessionsRows || []).map((s) => s.learner_id).filter(Boolean)
        );
        const verifiedPayByLearner = {};
        for (const p of paymentsRows || []) {
          if (!p?.learner_id) continue;
          const st = String(p.status || "").toLowerCase();
          if (st && !["verified", "success", "paid", "completed"].includes(st)) continue;
          verifiedPayByLearner[p.learner_id] =
            (verifiedPayByLearner[p.learner_id] || 0) + (Number(p.amount) || 0);
        }

        const learnersByCode = {};
        for (const prof of referredProfiles || []) {
          const code = String(prof.referred_by || "").trim().toUpperCase();
          if (!code) continue;
          if (!learnersByCode[code]) learnersByCode[code] = [];
          learnersByCode[code].push(prof);
        }

        const partners = (refRows || []).map((row) => {
          const code = String(row.referral_code || "").trim().toUpperCase();
          const referred = learnersByCode[code] || [];
          const realSignups = referred.length;
          const meaningfulLearners = referred.filter((u) => meaningfulSet.has(u.id)).length;
          const paidUsers = referred.filter((u) => (verifiedPayByLearner[u.id] || 0) > 0);
          const paidConversions = paidUsers.length;
          const revenueNgn = paidUsers.reduce((sum, u) => sum + (verifiedPayByLearner[u.id] || 0), 0);
          const DEFAULT_PARTNER_COMMISSION_RATES = {
            tutorial_centre: 20,
            school: 15,
            student_ambassador: 20,
            creator_community: 20,
            campaign: 0,
          };
          const commissionRate = Number(
            row.commission_rate ?? DEFAULT_PARTNER_COMMISSION_RATES[row.partner_type] ?? 20
          );
          const estimatedPayoutNgn = Math.round((revenueNgn * commissionRate) / 100);

          return {
            id: row.id,
            code,
            partnerName: row.partner_name || code,
            partnerType: row.partner_type || "student_ambassador",
            commissionRate,
            contactInfo: row.contact_info || "",
            notes: row.notes || "",
            isActive: row.is_active !== false,
            clicks: Number(row.clicks) || 0,
            signups: Math.max(realSignups, Number(row.signups) || 0),
            meaningfulLearners,
            paidConversions: Math.max(paidConversions, Number(row.conversions) || 0),
            revenueNgn,
            estimatedPayoutNgn,
            earnedCommissionNgn: (commissionRows || []).filter((c) => c.referral_id === row.id && c.status !== "voided")
              .reduce((sum, c) => sum + Number(c.commission_amount_ngn || 0), 0),
            pendingPayoutNgn: (commissionRows || []).filter((c) => c.referral_id === row.id && c.status === "pending")
              .reduce((sum, c) => sum + Number(c.commission_amount_ngn || 0), 0),
            paidCommissionNgn: (payoutRows || []).filter((p) => p.referral_id === row.id && p.status === "paid")
              .reduce((sum, p) => sum + Number(p.amount_ngn || 0), 0),
            payouts: (payoutRows || []).filter((p) => p.referral_id === row.id).map((p) => ({
              id: p.id,
              payoutMonth: p.payout_month,
              amountNgn: Number(p.amount_ngn || 0),
              status: p.status,
              paidAt: p.paid_at,
              paymentReference: p.payment_reference || "",
            })),
            shareUrl: `https://crediq.com.ng/?ref=${encodeURIComponent(code)}`,
            createdAt: row.created_at,
          };
        });

        const summary = partners.reduce(
          (acc, p) => {
            acc.totalPartners += 1;
            acc.totalClicks += p.clicks;
            acc.totalSignups += p.signups;
            acc.totalMeaningful += p.meaningfulLearners;
            acc.totalPaid += p.paidConversions;
            acc.totalRevenueNgn += p.revenueNgn;
            acc.totalPayoutNgn += p.estimatedPayoutNgn;
            return acc;
          },
          {
            totalPartners: 0,
            totalClicks: 0,
            totalSignups: 0,
            totalMeaningful: 0,
            totalPaid: 0,
            totalRevenueNgn: 0,
            totalPayoutNgn: 0,
          }
        );

        return res.status(200).json({ partners, summary });
      }

      return res.status(400).json({ error: `Unknown view: ${view}` });
    }

    // ── POST: FOUNDER CONTROL ACTIONS ──────────────────────────────────────
    if (req.method === "POST") {
      const { action, ...body } = req.body || {};

      if (action === "test_paystack_live") {
        const secret = process.env.PAYSTACK_SECRET_KEY;
        if (!secret) return res.status(400).json({ ok: false, error: "PAYSTACK_SECRET_KEY not set" });
        const psRes = await fetch("https://api.paystack.co/transaction?perPage=3", {
          headers: { Authorization: `Bearer ${secret}` },
        });
        const psJson = await psRes.json().catch(() => ({}));
        return res.status(200).json({
          ok: psRes.ok && Boolean(psJson?.status),
          mode: secret.startsWith("sk_live_") ? "LIVE" : "TEST",
          message: psJson?.message || `HTTP ${psRes.status}`,
          recentCount: Array.isArray(psJson?.data) ? psJson.data.length : 0,
        });
      }

      if (action === "grant_premium") {
        const { learnerId, email, days = 31, note = "Founder manual grant" } = body;
        let targetId = learnerId;
        if (!targetId && email) {
          const rows = await sbSelect(
            "learner_profiles",
            `select=id&email=ilike.${encodeURIComponent(String(email).trim())}&limit=1`
          );
          targetId = rows?.[0]?.id;
        }
        if (!targetId) {
          return res.status(404).json({ error: "Student not found in learner_profiles." });
        }

        const nowIso = new Date().toISOString();
        const numDays = Number(days);
        const expiresAt =
          numDays > 0 ? new Date(Date.now() + numDays * 86400000).toISOString() : null;

        const insRes = await fetch(`${SUPABASE_URL}/rest/v1/entitlements`, {
          method: "POST",
          headers: sbHeaders({ Prefer: "return=representation" }),
          body: JSON.stringify({
            learner_id: targetId,
            entitlement_type: "premium",
            status: "active",
            source: "founder",
            starts_at: nowIso,
            expires_at: expiresAt,
            source_reference: `founder_hq:${Date.now()}`,
            provenance: { granted_by: user.email, note, days: numDays },
          }),
        });
        if (!insRes.ok) {
          const errTxt = await insRes.text().catch(() => "");
          return res.status(500).json({ error: `Grant failed: ${errTxt.slice(0, 160)}` });
        }
        const created = await insRes.json();
        return res.status(200).json({ ok: true, entitlement: created?.[0] || created });
      }

      if (action === "toggle_test_account") {
        const { learnerId, isTestAccount } = body;
        if (!learnerId) return res.status(400).json({ error: "Missing learnerId" });
        const patchRes = await fetch(
          `${SUPABASE_URL}/rest/v1/learner_profiles?id=eq.${encodeURIComponent(learnerId)}`,
          {
            method: "PATCH",
            headers: sbHeaders(),
            body: JSON.stringify({
              is_test_account: Boolean(isTestAccount),
              updated_at: new Date().toISOString(),
            }),
          }
        );
        if (!patchRes.ok) return res.status(500).json({ error: "Could not update test account flag" });
        return res.status(200).json({ ok: true });
      }

      if (action === "create_test_account") {
        const {
          email,
          password,
          displayName = "CrediQ QA Scholar",
          examTrack = "JUPEB",
          withPremium = false,
          days = 31,
        } = body;
        const cleanEmail = String(email || "").trim().toLowerCase();
        if (!cleanEmail || !cleanEmail.includes("@")) {
          return res.status(400).json({ error: "Valid email is required" });
        }
        if (!password || String(password).length < 6) {
          return res.status(400).json({ error: "Password must be at least 6 characters" });
        }

        // 1. Create confirmed Supabase Auth user directly (no email click needed!)
        const authRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
          method: "POST",
          headers: sbHeaders(),
          body: JSON.stringify({
            email: cleanEmail,
            password: String(password),
            email_confirm: true,
            user_metadata: { display_name: displayName, is_test_account: true },
          }),
        });
        const authJson = await authRes.json().catch(() => ({}));
        if (!authRes.ok || !authJson?.id) {
          return res.status(400).json({
            error: authJson?.msg || authJson?.message || authJson?.error_description || "Could not create auth user",
          });
        }

        const newId = authJson.id;
        const nowIso = new Date().toISOString();
        const defaultSubs =
          examTrack === "JAMB"
            ? ["Use of English", "Mathematics", "Physics", "Chemistry"]
            : ["Physics", "Chemistry", "Biology"];

        // 2. Upsert learner_profiles row marked as is_test_account = true
        await fetch(`${SUPABASE_URL}/rest/v1/learner_profiles`, {
          method: "POST",
          headers: sbHeaders({ Prefer: "resolution=merge-duplicates" }),
          body: JSON.stringify({
            id: newId,
            email: cleanEmail,
            display_name: displayName,
            learner_group: examTrack,
            subjects: defaultSubs,
            is_test_account: true,
            created_at: nowIso,
            updated_at: nowIso,
          }),
        });

        // 3. Optionally grant instant CrediQ Pass
        if (withPremium) {
          const numDays = Number(days);
          const expiresAt =
            numDays > 0 ? new Date(Date.now() + numDays * 86400000).toISOString() : null;
          await fetch(`${SUPABASE_URL}/rest/v1/entitlements`, {
            method: "POST",
            headers: sbHeaders(),
            body: JSON.stringify({
              learner_id: newId,
              entitlement_type: "premium",
              status: "active",
              source: "founder",
              starts_at: nowIso,
              expires_at: expiresAt,
              source_reference: `founder_test_acct:${Date.now()}`,
              provenance: { granted_by: user.email, is_test_account: true },
            }),
          });
        }

        return res.status(200).json({
          ok: true,
          id: newId,
          email: cleanEmail,
          withPremium: Boolean(withPremium),
        });
      }

      if (action === "revoke_premium") {
        const { learnerId } = body;
        if (!learnerId) return res.status(400).json({ error: "Missing learnerId" });
        const patchRes = await fetch(
          `${SUPABASE_URL}/rest/v1/entitlements?learner_id=eq.${encodeURIComponent(
            learnerId
          )}&entitlement_type=eq.premium&status=eq.active`,
          {
            method: "PATCH",
            headers: sbHeaders(),
            body: JSON.stringify({ status: "revoked", updated_at: new Date().toISOString() }),
          }
        );
        if (!patchRes.ok) {
          return res.status(500).json({ error: "Could not revoke entitlement" });
        }
        return res.status(200).json({ ok: true });
      }

      if (action === "verify_paystack_ref") {
        const { reference, email } = body;
        if (!reference) return res.status(400).json({ error: "Missing Paystack reference" });
        const secret = process.env.PAYSTACK_SECRET_KEY;
        if (!secret) return res.status(500).json({ error: "PAYSTACK_SECRET_KEY not configured" });

        const psRes = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(String(reference).trim())}`,
          { headers: { Authorization: `Bearer ${secret}` } }
        );
        const psData = await psRes.json().catch(() => ({}));
        const tx = psData?.data;
        if (!psData?.status || !tx || tx.status !== "success") {
          return res.status(400).json({
            ok: false,
            error: tx?.gateway_response || psData?.message || "Paystack says this reference was not successful",
          });
        }

        const lookupEmail = String(email || tx.customer?.email || "").trim();
        let targetId = tx.metadata?.uid || null;
        if (!targetId && lookupEmail) {
          const rows = await sbSelect(
            "learner_profiles",
            `select=id&email=ilike.${encodeURIComponent(lookupEmail)}&limit=1`
          );
          targetId = rows?.[0]?.id;
        }
        if (!targetId) {
          return res.status(404).json({
            ok: false,
            error: `Payment ₦${(Number(tx.amount) || 0) / 100} succeeded on Paystack, but student "${lookupEmail}" was not found in Supabase.`,
          });
        }

        const startsAt = new Date().toISOString();
        const expiresAt = new Date(Date.now() + 31 * 86400000).toISOString();
        const { error: rpcErr } = await callSupabaseRpc(
          "record_verified_payment_and_grant_entitlement",
          {
            p_learner_id: targetId,
            p_provider: "paystack",
            p_provider_transaction_id: String(reference).trim(),
            p_amount: (Number(tx.amount) || 0) / 100,
            p_currency: String(tx.currency || "NGN").toUpperCase(),
            p_provider_payload: {
              source: "founder_hq_manual_verify",
              paystack_id: tx.id,
              paid_at: tx.paid_at,
              customer_email: lookupEmail,
            },
            p_verified_at: startsAt,
            p_entitlement_type: "premium",
            p_starts_at: startsAt,
            p_expires_at: expiresAt,
            p_source_reference: `founder_verify:${String(reference).trim()}`,
          }
        );
        if (rpcErr) {
          return res.status(500).json({ ok: false, error: rpcErr.message || "RPC activation failed" });
        }
        return res.status(200).json({
          ok: true,
          amountNgn: (Number(tx.amount) || 0) / 100,
          email: lookupEmail,
          expiresAt,
        });
      }

      if (action === "resolve_anomaly") {
        const { id } = body;
        if (!id) return res.status(400).json({ error: "Missing anomaly id" });
        const patchRes = await fetch(
          `${SUPABASE_URL}/rest/v1/content_anomalies?id=eq.${encodeURIComponent(id)}`,
          {
            method: "PATCH",
            headers: sbHeaders(),
            body: JSON.stringify({
              status: "resolved",
              resolved_at: new Date().toISOString(),
            }),
          }
        );
        if (!patchRes.ok) return res.status(500).json({ error: "Could not resolve anomaly" });
        return res.status(200).json({ ok: true });
      }

      if (action === "broadcast_push") {
        const { title, body: msgBody, testOnly = true } = body;
        if (!title || !msgBody) return res.status(400).json({ error: "Title and message are required" });
        if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
          return res.status(500).json({ error: "VAPID keys are not configured" });
        }

        webpush.setVapidDetails(
          process.env.VAPID_SUBJECT || "mailto:hello@crediq.org",
          process.env.VAPID_PUBLIC_KEY,
          process.env.VAPID_PRIVATE_KEY
        );

        const filter = testOnly
          ? `enabled=eq.true&learner_id=eq.${encodeURIComponent(user.id)}`
          : "enabled=eq.true";
        const subs = await sbSelect("push_subscriptions", `select=*&${filter}&limit=500`);
        let sent = 0;
        let failed = 0;
        const payload = JSON.stringify({
          title: String(title).slice(0, 80),
          body: String(msgBody).slice(0, 180),
          url: "/",
        });

        for (const s of subs || []) {
          try {
            await webpush.sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              payload
            );
            sent++;
          } catch {
            failed++;
          }
        }
        return res.status(200).json({ ok: true, sent, failed, total: (subs || []).length });
      }

      if (action === "sync_partner_commissions") {
        // Idempotently create one ledger entry per verified NGN payment.
        // Referral attribution is taken from the learner profile's saved referral code.
        const [refRows, attributionRows, profiles, paymentRows] = await Promise.all([
          sbSelect("referrals", "select=id,referral_code,partner_type,commission_rate"),
          sbSelectAll("referral_attributions", "select=referral_id,referred_learner_id,attributed_at&order=attributed_at.asc"),
          sbSelectAll("learner_profiles", "select=id,is_test_account"),
          sbSelectAll("payments", "select=id,learner_id,amount,currency,status,verified_at,created_at&order=created_at.asc"),
        ]);
        const partnerById = new Map((refRows || []).map((r) => [r.id, r]));
        const testLearners = new Set((profiles || []).filter((p) => p.is_test_account === true).map((p) => p.id));
        const attributionByLearner = new Map();
        for (const attribution of attributionRows || []) {
          if (testLearners.has(attribution.referred_learner_id)) continue;
          if (!attributionByLearner.has(attribution.referred_learner_id)) {
            attributionByLearner.set(attribution.referred_learner_id, attribution);
          }
        }
        const eligiblePayments = (paymentRows || []).filter((p) =>
          p?.learner_id &&
          ["verified", "success", "paid", "completed"].includes(String(p.status || "").toLowerCase()) &&
          String(p.currency || "NGN").toUpperCase() === "NGN" &&
          Number(p.amount) > 0
        );
        const paymentsByLearner = new Map();
        for (const payment of eligiblePayments) {
          const list = paymentsByLearner.get(payment.learner_id) || [];
          list.push(payment);
          paymentsByLearner.set(payment.learner_id, list);
        }
        const ledgerRows = [];
        const addMonthsClamped = (date, months) => {
          const result = new Date(date);
          const day = result.getUTCDate();
          result.setUTCDate(1);
          result.setUTCMonth(result.getUTCMonth() + months);
          const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
          result.setUTCDate(Math.min(day, lastDay));
          return result;
        };
        for (const [learnerId, learnerPayments] of paymentsByLearner) {
          const attribution = attributionByLearner.get(learnerId);
          const partner = attribution ? partnerById.get(attribution.referral_id) : null;
          if (!partner) continue;
          const attributedAt = new Date(attribution.attributed_at);
          const attributedPayments = learnerPayments.filter((payment) =>
            new Date(payment.verified_at || payment.created_at) >= attributedAt
          );
          if (!attributedPayments.length) continue;
          attributedPayments.sort((a, b) =>
            new Date(a.verified_at || a.created_at) - new Date(b.verified_at || b.created_at)
          );
          const firstVerifiedAt = attributedPayments[0].verified_at || attributedPayments[0].created_at;
          const eligibilityEndsAt = addMonthsClamped(firstVerifiedAt, 6);
          const DEFAULT_PARTNER_RATES = { tutorial_centre: 20, school: 15, student_ambassador: 20, creator_community: 20, campaign: 0 };
          const rate = Number(partner.commission_rate ?? DEFAULT_PARTNER_RATES[partner.partner_type] ?? 20);
          if (!Number.isFinite(rate) || rate <= 0 || rate > 50) continue;
          for (const payment of attributedPayments) {
            const verifiedAt = payment.verified_at || payment.created_at;
            const paymentDate = new Date(verifiedAt);
            if (paymentDate < new Date(firstVerifiedAt) || paymentDate >= eligibilityEndsAt) continue;
            const amount = Number(payment.amount);
            const commissionAmount = Math.round((amount * rate / 100) * 100) / 100;
            if (commissionAmount <= 0) continue;
            ledgerRows.push({
              referral_id: partner.id,
              payment_id: payment.id,
              learner_id: learnerId,
              payment_amount_ngn: amount,
              commission_rate: rate,
              commission_amount_ngn: commissionAmount,
              first_verified_payment_at: firstVerifiedAt,
              payment_verified_at: verifiedAt,
              eligibility_ends_at: eligibilityEndsAt.toISOString(),
              payout_month: paymentDate.toISOString().slice(0, 7) + "-01",
              status: "pending",
            });
          }
        }
        let inserted = 0;
        for (let i = 0; i < ledgerRows.length; i += 100) {
          const response = await fetch(`${SUPABASE_URL}/rest/v1/partner_commissions?on_conflict=payment_id`, {
            method: "POST",
            headers: sbHeaders({ Prefer: "resolution=ignore-duplicates,return=representation" }),
            body: JSON.stringify(ledgerRows.slice(i, i + 100)),
          });
          if (!response.ok) {
            const detail = await response.text().catch(() => "");
            throw new Error(`Commission sync failed: ${detail.slice(0, 220)}`);
          }
          const created = await response.json().catch(() => []);
          inserted += Array.isArray(created) ? created.length : 0;
        }
        return res.status(200).json({
          ok: true,
          scannedPayments: eligiblePayments.length,
          eligibleLedgerEntries: ledgerRows.length,
          inserted,
        });
      }

      if (action === "generate_partner_payouts") {
        const payoutMonth = String(body.payoutMonth || new Date().toISOString().slice(0, 7) + "-01");
        if (!/^\d{4}-\d{2}-01$/.test(payoutMonth)) {
          return res.status(400).json({ error: "payoutMonth must be YYYY-MM-01" });
        }
        const pendingRows = await sbSelect(
          "partner_commissions",
          `select=id,referral_id,commission_amount_ngn&status=eq.pending&payout_id=is.null&payout_month=lte.${encodeURIComponent(payoutMonth)}&limit=10000`
        );
        const grouped = new Map();
        for (const row of pendingRows || []) {
          const group = grouped.get(row.referral_id) || { ids: [], amount: 0 };
          group.ids.push(row.id);
          group.amount += Number(row.commission_amount_ngn || 0);
          grouped.set(row.referral_id, group);
        }
        const createdPayouts = [];
        for (const [referralId, group] of grouped) {
          const amount = Math.round(group.amount * 100) / 100;
          if (amount < 5000) continue; // Leave it pending to carry forward.
          const existing = await sbSelect(
            "partner_payouts",
            `select=id&referral_id=eq.${encodeURIComponent(referralId)}&payout_month=eq.${encodeURIComponent(payoutMonth)}&limit=1`
          );
          if (existing?.length) continue;
          const response = await fetch(`${SUPABASE_URL}/rest/v1/partner_payouts`, {
            method: "POST",
            headers: sbHeaders({ Prefer: "return=representation" }),
            body: JSON.stringify({
              referral_id: referralId,
              payout_month: payoutMonth,
              amount_ngn: amount,
              status: "pending",
              paid_at: null,
              notes: "Generated from eligible commission ledger.",
            }),
          });
          if (!response.ok) {
            const detail = await response.text().catch(() => "");
            throw new Error(`Payout creation failed: ${detail.slice(0, 220)}`);
          }
          const payout = (await response.json().catch(() => []))?.[0];
          if (!payout?.id) continue;
          const linkResponse = await fetch(
            `${SUPABASE_URL}/rest/v1/partner_commissions?id=in.(${group.ids.join(",")})&payout_id=is.null`,
            {
              method: "PATCH",
              headers: sbHeaders(),
              body: JSON.stringify({ payout_id: payout.id }),
            }
          );
          if (!linkResponse.ok) {
            throw new Error("Payout was created but ledger linking failed. Reconcile this payout before retrying.");
          }
          createdPayouts.push({ id: payout.id, referralId, amountNgn: amount });
        }
        return res.status(200).json({ ok: true, payoutMonth, created: createdPayouts.length, payouts: createdPayouts });
      }

      if (action === "mark_partner_payout_paid") {
        const payoutId = String(body.payoutId || "");
        const paymentReference = String(body.paymentReference || "").trim().slice(0, 120);
        if (!payoutId || !paymentReference) {
          return res.status(400).json({ error: "Payout ID and actual bank/payment reference are required" });
        }
        const { error: payoutError } = await callSupabaseRpc("mark_partner_payout_paid", {
          p_payout_id: payoutId,
          p_payment_reference: paymentReference,
        });
        if (payoutError) {
          const status = payoutError.status === 400 ? 409 : 500;
          return res.status(status).json({ error: payoutError.message || "Could not confirm payout" });
        }
        return res.status(200).json({ ok: true });
      }

      if (action === "create_partner") {
        const VALID_TYPES = new Set([
          "tutorial_centre",
          "school",
          "student_ambassador",
          "creator_community",
          "campaign",
        ]);
        const DEFAULT_RATES = {
          tutorial_centre: 20,
          school: 15,
          student_ambassador: 20,
          creator_community: 20,
          campaign: 0,
        };
        const partnerName = String(body.partnerName || "").trim();
        const partnerType = VALID_TYPES.has(body.partnerType) ? body.partnerType : "tutorial_centre";
        const rawCode = String(body.code || partnerName)
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, "_")
          .replace(/^_+|_+$/g, "")
          .slice(0, 28);
        if (!partnerName || !rawCode) {
          return res.status(400).json({ error: "Partner name and valid code are required" });
        }
        const rateNum =
          body.commissionRate !== undefined && body.commissionRate !== ""
            ? Math.min(50, Math.max(0, Number(body.commissionRate) || 0))
            : DEFAULT_RATES[partnerType];

        const insRes = await fetch(`${SUPABASE_URL}/rest/v1/referrals`, {
          method: "POST",
          headers: sbHeaders({ Prefer: "return=representation" }),
          body: JSON.stringify({
            referral_code: rawCode,
            referrer_learner_id: user.id,
            partner_name: partnerName,
            partner_type: partnerType,
            commission_rate: rateNum,
            contact_info: String(body.contactInfo || "").trim().slice(0, 140),
            notes: String(body.notes || "").trim().slice(0, 300),
            is_active: true,
            clicks: 0,
            signups: 0,
            conversions: 0,
            earnings: 0,
          }),
        });
        if (!insRes.ok) {
          const txt = await insRes.text().catch(() => "");
          return res.status(insRes.status === 409 ? 409 : 400).json({
            error: insRes.status === 409 ? `Code "${rawCode}" already exists` : `Could not create partner: ${txt.slice(0, 140)}`,
          });
        }
        const created = await insRes.json().catch(() => []);
        return res.status(200).json({ ok: true, partner: created?.[0] || null });
      }

      if (action === "update_partner") {
        const { id, isActive, commissionRate, partnerName, contactInfo, notes } = body;
        if (!id) return res.status(400).json({ error: "Missing partner id" });
        const patch = { updated_at: new Date().toISOString() };
        if (typeof isActive === "boolean") patch.is_active = isActive;
        if (commissionRate !== undefined && commissionRate !== "") {
          patch.commission_rate = Math.min(50, Math.max(0, Number(commissionRate) || 0));
        }
        if (partnerName !== undefined) patch.partner_name = String(partnerName).trim().slice(0, 120);
        if (contactInfo !== undefined) patch.contact_info = String(contactInfo).trim().slice(0, 140);
        if (notes !== undefined) patch.notes = String(notes).trim().slice(0, 300);

        const patchRes = await fetch(
          `${SUPABASE_URL}/rest/v1/referrals?id=eq.${encodeURIComponent(id)}`,
          { method: "PATCH", headers: sbHeaders(), body: JSON.stringify(patch) }
        );
        if (!patchRes.ok) return res.status(500).json({ error: "Could not update partner" });
        return res.status(200).json({ ok: true });
      }

      if (action === "delete_partner") {
        const { id } = body;
        if (!id) return res.status(400).json({ error: "Missing partner id" });
        const delRes = await fetch(
          `${SUPABASE_URL}/rest/v1/referrals?id=eq.${encodeURIComponent(id)}`,
          { method: "DELETE", headers: sbHeaders() }
        );
        if (!delRes.ok) return res.status(500).json({ error: "Could not delete partner" });
        return res.status(200).json({ ok: true });
      }

      return res.status(400).json({ error: `Unknown action: ${action}` });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    console.error("[api/admin] error:", err);
    return res.status(500).json({ error: err?.message || "Internal server error" });
  }
}
