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
import { reportSecurityEvent } from "./_lib/securityWatchdog.js";
import { getPaystackSecretKey, getPaystackMode } from "./_lib/paystackConfig.js";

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

export default async function handler(req, res) {
  // 1. Strict server-side Supabase JWT verification
  const { user, error: authErr } = await verifySupabaseBearerToken(req);
  if (authErr || !user?.id || !user?.email) {
    return res.status(401).json({ error: "Authentication required" });
  }

  // 2. Strict single-owner email gate (never trusts client claims!)
  if (String(user.email).trim().toLowerCase() !== STRICT_FOUNDER_EMAIL) {
    await reportSecurityEvent({
      req,
      eventType: "unauthorized_admin_probe",
      severity: "critical",
      endpoint: "/api/admin",
      actorEmail: user.email,
      actorId: user.id,
      summary: `Non-founder account (${user.email}) attempted to access Founder HQ Admin API.`,
    });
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
          paystackSecretKey: Boolean(getPaystackSecretKey()),
          paystackMode: getPaystackMode(),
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
            `select=id,display_name,email,course,learner_group,subjects,target_university,target_points,whatsapp,referred_by,referral_source,is_test_account,legacy_firebase_uid,created_at&order=created_at.desc&limit=100${filter}`
          ),
          sbSelect(
            "entitlements",
            "select=id,learner_id,status,source,expires_at,created_at&entitlement_type=eq.premium&status=eq.active&limit=1000"
          ),
        ]);

        const ids = (profiles || []).map((p) => p.id).filter(Boolean);
        let pathsRows = [];
        let sessionsRows = [];
        let activityRows = [];
        if (ids.length > 0) {
          const inList = ids.join(",");
          [pathsRows, sessionsRows, activityRows] = await Promise.all([
            sbSelect("learning_paths", `select=learner_id,exam_id,status,subject_ids&learner_id=in.(${inList})&limit=500`).catch(() => []),
            sbSelect("learning_sessions", `select=learner_id,status,started_at,ended_at,provenance&learner_id=in.(${inList})&status=eq.completed&order=started_at.desc&limit=1000`).catch(() => []),
            sbSelect("learner_activity_events", `select=learner_id,exam_track,activity_type,occurred_at&learner_id=in.(${inList})&is_meaningful=eq.true&order=occurred_at.desc&limit=1000`).catch(() => []),
          ]);
        }

        const EXAM_UUID_MAP = {
          "1325dbc8-5ce8-501c-8431-0a7b505006aa": "JAMB",
          "fee3c77e-ec15-5f5f-ba7b-09d7cd463db4": "JUPEB",
          JAMB: "JAMB",
          JUPEB: "JUPEB",
        };

        const tracksByUser = {};
        for (const lp of pathsRows || []) {
          if (lp.status !== "ACTIVE") continue;
          const code = EXAM_UUID_MAP[lp.exam_id] || null;
          if (!code) continue;
          if (!tracksByUser[lp.learner_id]) tracksByUser[lp.learner_id] = new Set();
          tracksByUser[lp.learner_id].add(code);
        }

        const statsByUser = {};
        const touchUser = (uid, ts, track) => {
          if (!statsByUser[uid]) statsByUser[uid] = { sessionsCount: 0, lastActiveAt: null, activeTracks: new Set() };
          statsByUser[uid].sessionsCount += 1;
          if (track) statsByUser[uid].activeTracks.add(track);
          if (ts && (!statsByUser[uid].lastActiveAt || ts > statsByUser[uid].lastActiveAt)) {
            statsByUser[uid].lastActiveAt = ts;
          }
        };
        for (const s of sessionsRows || []) {
          const track = s.provenance?.examTrack || s.provenance?.examCode || null;
          touchUser(s.learner_id, s.ended_at || s.started_at, track);
        }
        for (const a of activityRows || []) {
          touchUser(a.learner_id, a.occurred_at, a.exam_track);
        }

        const nowMs = Date.now();
        const entByUser = {};
        for (const e of ents || []) {
          if (!e.expires_at || new Date(e.expires_at).getTime() > nowMs) {
            if (!entByUser[e.learner_id]) entByUser[e.learner_id] = e;
          }
        }

        const users = (profiles || []).map((p) => {
          const trackSet = new Set([...(tracksByUser[p.id] || [])]);
          const st = statsByUser[p.id];
          if (st?.activeTracks) st.activeTracks.forEach((t) => trackSet.add(t));
          if (trackSet.size === 0 && p.subjects && typeof p.subjects === "object" && !Array.isArray(p.subjects)) {
            if (Array.isArray(p.subjects.JAMB) && p.subjects.JAMB.length) trackSet.add("JAMB");
            if (Array.isArray(p.subjects.JUPEB) && p.subjects.JUPEB.length) trackSet.add("JUPEB");
          }
          return {
            ...p,
            examTracks: Array.from(trackSet).sort(),
            sessionsCount: st?.sessionsCount || 0,
            lastActiveAt: st?.lastActiveAt || null,
            activePass: entByUser[p.id] || null,
          };
        });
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
        const [
          profileResult,
          pathsResult,
          entitlementResult,
          paymentResult,
          sessionResult,
          activityResult,
          pushResult,
          notifResult,
          authResult,
        ] = await Promise.all([
          safeSelect("learner_profiles", `select=*&id=eq.${encodeURIComponent(learnerId)}&limit=1`),
          safeSelect("learning_paths", `select=*&learner_id=eq.${encodeURIComponent(learnerId)}&order=created_at.desc&limit=20`),
          safeSelect("entitlements", `select=*&learner_id=eq.${encodeURIComponent(learnerId)}&order=created_at.desc&limit=100`),
          safeSelect("payments", `select=*&learner_id=eq.${encodeURIComponent(learnerId)}&order=created_at.desc&limit=100`),
          safeSelect("learning_sessions", `select=*&learner_id=eq.${encodeURIComponent(learnerId)}&order=created_at.desc&limit=60`),
          safeSelect("learner_activity_events", `select=*&learner_id=eq.${encodeURIComponent(learnerId)}&order=occurred_at.desc&limit=60`),
          safeSelect("push_subscriptions", `select=id,enabled,created_at,updated_at&learner_id=eq.${encodeURIComponent(learnerId)}&limit=20`),
          safeSelect("user_notifications", `select=id,title,body,tag,created_at,read_at&user_id=eq.${encodeURIComponent(learnerId)}&order=created_at.desc&limit=20`),
          fetch(`${SUPABASE_URL}/auth/v1/admin/users/${encodeURIComponent(learnerId)}`, { headers: sbHeaders() }).catch((e) => ({ ok: false, json: async () => null, error: e.message })),
        ]);
        if (profileResult.error) return res.status(500).json({ error: `Could not load learner profile: ${profileResult.error}` });
        if (!profileResult.data?.[0]) return res.status(404).json({ error: "Student profile not found" });
        const authUser = authResult.ok ? await authResult.json().catch(() => null) : null;
        return res.status(200).json({
          profile: profileResult.data[0],
          learningPaths: pathsResult.data || [],
          auth: authUser ? { id: authUser.id, email: authUser.email, emailConfirmedAt: authUser.email_confirmed_at, lastSignInAt: authUser.last_sign_in_at, createdAt: authUser.created_at, bannedUntil: authUser.banned_until, confirmed: Boolean(authUser.email_confirmed_at) } : null,
          entitlements: entitlementResult.data || [],
          payments: paymentResult.data || [],
          sessions: sessionResult.data || [],
          activityEvents: activityResult.data || [],
          pushSubscriptions: pushResult.data || [],
          notifications: notifResult.data || [],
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
        const [refRows, referredProfiles] = await Promise.all([
          sbSelect(
            "referrals",
            "select=id,referral_code,referrer_learner_id,partner_name,partner_type,partner_email,commission_rate,contact_info,notes,is_active,clicks,signups,conversions,earnings,bank_name,account_number,account_name,payout_updated_at,paid_out_ngn,created_at,updated_at&order=created_at.desc&limit=300"
          ),
          sbSelect(
            "learner_profiles",
            "select=id,display_name,email,referred_by,created_at&referred_by=not.is.null&limit=5000"
          ),
        ]);
        const referralIds = (refRows || []).map((row) => row.id).filter(Boolean);
        const commissionRows = referralIds.length
          ? await sbSelect(
              "referral_commission_events",
              `select=id,referral_id,learner_id,payment_id,commission_amount,reversed_at&referral_id=in.(${referralIds.join(",")})&reversed_at=is.null&limit=10000`
            ).catch(() => [])
          : [];

        // Fetch sessions & payments ONLY for referred learners (eliminates 5,000-row global truncation bug)
        const referredIds = (referredProfiles || []).map((p) => p.id).filter(Boolean);
        let sessionsRows = [];
        let paymentsRows = [];
        for (let i = 0; i < referredIds.length; i += 100) {
          const inIds = referredIds.slice(i, i + 100).join(",");
          const [sChunk, pChunk] = await Promise.all([
            sbSelect("learning_sessions", `select=learner_id&learner_id=in.(${inIds})&limit=5000`).catch(() => []),
            sbSelect("payments", `select=id,learner_id,amount,status&learner_id=in.(${inIds})&limit=2000`).catch(() => []),
          ]);
          sessionsRows = sessionsRows.concat(sChunk || []);
          paymentsRows = paymentsRows.concat(pChunk || []);
        }

        const meaningfulSet = new Set(
          sessionsRows.map((s) => s.learner_id).filter(Boolean)
        );
        const learnersByCode = {};
        for (const prof of referredProfiles || []) {
          const code = String(prof.referred_by || "").trim().toUpperCase();
          if (!code) continue;
          if (!learnersByCode[code]) learnersByCode[code] = [];
          learnersByCode[code].push(prof);
        }

        const partners = (refRows || []).map((row) => {
          const code = String(row.referral_code || "").trim().toUpperCase();
          const partnerEmailLower = String(row.partner_email || "").trim().toLowerCase();
          // Automatically exclude same-email or same-account self-referrals
          const referred = (learnersByCode[code] || []).filter((u) => {
            const uEmail = String(u.email || "").trim().toLowerCase();
            if (partnerEmailLower && uEmail && uEmail === partnerEmailLower) return false;
            if (row.referrer_learner_id && u.id === row.referrer_learner_id) return false;
            return true;
          });
          const realSignups = referred.length;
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
          const estimatedPayoutNgn = partnerCommissionEvents.reduce(
            (sum, event) => sum + (Number(event.commission_amount) || 0), 0
          );
          const paidOutNgn = Number(row.paid_out_ngn) || 0;
          const pendingBalanceNgn = Math.max(0, estimatedPayoutNgn - paidOutNgn);

          return {
            id: row.id,
            code,
            partnerName: row.partner_name || code,
            partnerType: row.partner_type || "student_ambassador",
            partnerEmail: row.partner_email || "",
            commissionRate,
            contactInfo: row.contact_info || "",
            notes: row.notes || "",
            isActive: row.is_active !== false,
            clicks: Number(row.clicks) || 0,
            signups: Math.max(realSignups, Number(row.signups) || 0),
            meaningfulLearners,
            paidConversions,
            revenueNgn,
            estimatedPayoutNgn,
            paidOutNgn,
            pendingBalanceNgn,
            bankName: row.bank_name || "",
            accountNumber: row.account_number || "",
            accountName: row.account_name || "",
            payoutUpdatedAt: row.payout_updated_at || null,
            shareUrl: `https://crediq.com.ng/?ref=${encodeURIComponent(code)}`,
            portalUrl: "https://crediq.com.ng/partner",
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
            acc.totalPaidOutNgn += p.paidOutNgn;
            acc.totalPendingNgn += p.pendingBalanceNgn;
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
            totalPaidOutNgn: 0,
            totalPendingNgn: 0,
          }
        );

        return res.status(200).json({ partners, summary });
      }

      if (view === "security") {
        const [secEvents, activeEnts, allPayments, aiUsageRows, refRows, referredProfiles] =
          await Promise.all([
            sbSelect(
              "security_events",
              "select=id,event_type,severity,endpoint,ip_address,actor_email,summary,created_at&order=created_at.desc&limit=60"
            ).catch(() => []),
            sbSelect(
              "entitlements",
              "select=id,learner_id,source,source_reference,starts_at,expires_at&entitlement_type=eq.premium&status=eq.active&limit=1000"
            ).catch(() => []),
            sbSelect(
              "payments",
              "select=learner_id,status,amount&limit=2000"
            ).catch(() => []),
            sbSelect(
              "ai_tutor_usage",
              "select=learner_id,usage_date,usage_count&usage_count=gte.35&order=usage_date.desc&limit=50"
            ).catch(() => []),
            sbSelect(
              "referrals",
              "select=referral_code,partner_name,partner_email,referrer_learner_id&limit=300"
            ).catch(() => []),
            sbSelect(
              "learner_profiles",
              "select=id,email,referred_by,created_at&referred_by=not.is.null&limit=2000"
            ).catch(() => []),
          ]);

        // 1. Ghost Pro check: active premium with no verified payment & not founder grant
        const paidLearnerIds = new Set(
          (allPayments || [])
            .filter((p) => {
              const st = String(p.status || "").toLowerCase();
              return !st || ["verified", "success", "paid", "completed"].includes(st);
            })
            .map((p) => p.learner_id)
            .filter(Boolean)
        );
        const nowMs = Date.now();
        const ghostProAccounts = (activeEnts || [])
          .filter((e) => {
            if (e.expires_at && new Date(e.expires_at).getTime() <= nowMs) return false;
            const src = String(e.source || "").toLowerCase();
            if (src === "founder" || src === "referral") return false;
            return !paidLearnerIds.has(e.learner_id);
          })
          .slice(0, 30);

        // 2. Self-referral flags
        const partnerByCode = {};
        for (const r of refRows || []) {
          const c = String(r.referral_code || "").trim().toUpperCase();
          if (c) partnerByCode[c] = r;
        }
        const selfReferralFlags = (referredProfiles || [])
          .filter((u) => {
            const code = String(u.referred_by || "").trim().toUpperCase();
            const partner = partnerByCode[code];
            if (!partner) return false;
            const pEmail = String(partner.partner_email || "").trim().toLowerCase();
            const uEmail = String(u.email || "").trim().toLowerCase();
            return (pEmail && uEmail && pEmail === uEmail) || (partner.referrer_learner_id && u.id === partner.referrer_learner_id);
          })
          .slice(0, 30)
          .map((u) => ({
            learnerId: u.id,
            email: u.email,
            code: u.referred_by,
            createdAt: u.created_at,
          }));

        const events = secEvents || [];
        const criticalEvents = events.filter((e) => e.severity === "critical" || e.severity === "high").length;

        return res.status(200).json({
          summary: {
            totalEvents: events.length,
            criticalEvents,
            ghostProCount: ghostProAccounts.length,
            aiSpikeCount: (aiUsageRows || []).length,
            selfReferralCount: selfReferralFlags.length,
          },
          events,
          ghostProAccounts,
          aiSpikes: aiUsageRows || [],
          selfReferralFlags,
        });
      }

      if (view === "retention") {
        const preset = String(req.query?.preset || "30d").toLowerCase();
        const includeTest = String(req.query?.includeTest || "false").toLowerCase() === "true";
        const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;

        // Compute current calendar date in Africa/Lagos (UTC+1, no DST)
        const lagosToday = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Africa/Lagos",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date());

        const shiftIsoDate = (isoDate, deltaDays) => {
          const [y, m, d] = isoDate.split("-").map(Number);
          const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
          return dt.toISOString().slice(0, 10);
        };

        let startDate = shiftIsoDate(lagosToday, -29);
        let endDate = lagosToday;

        if (preset === "7d") {
          startDate = shiftIsoDate(lagosToday, -6);
        } else if (preset === "30d") {
          startDate = shiftIsoDate(lagosToday, -29);
        } else if (preset === "90d") {
          startDate = shiftIsoDate(lagosToday, -89);
        } else if (preset === "all") {
          startDate = "2026-05-01";
        } else if (preset === "custom") {
          const qStart = String(req.query?.startDate || "").trim();
          const qEnd = String(req.query?.endDate || "").trim();
          if (isoDateRe.test(qStart)) startDate = qStart;
          if (isoDateRe.test(qEnd)) endDate = qEnd;
          if (startDate > endDate) {
            const tmp = startDate;
            startDate = endDate;
            endDate = tmp;
          }
        }

        const [
          { data: analytics, error: rpcErr },
          { data: visitorFunnel },
        ] = await Promise.all([
          callSupabaseRpc("get_founder_retention_analytics_v1", {
            p_start_date: startDate,
            p_end_date: endDate,
            p_include_test: includeTest,
          }),
          callSupabaseRpc("get_founder_visitor_funnel_v1", {
            p_start_date: startDate,
            p_end_date: endDate,
          }).catch(() => ({ data: null })),
        ]);

        if (rpcErr) {
          return res.status(500).json({
            error: `Retention analytics query failed: ${rpcErr.message || "RPC error"}`,
          });
        }

        return res.status(200).json({
          preset,
          ...(analytics || {}),
          visitorFunnel: visitorFunnel || null,
        });
      }

      return res.status(400).json({ error: `Unknown view: ${view}` });
    }

    // ── POST: FOUNDER CONTROL ACTIONS ──────────────────────────────────────
    if (req.method === "POST") {
      const { action, ...body } = req.body || {};

      if (action === "test_paystack_live") {
        const secret = getPaystackSecretKey();
        if (!secret) return res.status(400).json({ ok: false, error: "Paystack secret key for this deployment environment not set" });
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
        const secret = getPaystackSecretKey();
        if (!secret) return res.status(500).json({ error: "Paystack secret key for this deployment environment not configured" });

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
              payload,
              { TTL: 86400, urgency: "high" }
            );
            sent++;
          } catch {
            failed++;
          }
        }
        return res.status(200).json({ ok: true, sent, failed, total: (subs || []).length });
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
          tutorial_centre: 25,
          school: 25,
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

        const partnerEmail = String(body.partnerEmail || "").trim().toLowerCase().slice(0, 140) || null;

        const insRes = await fetch(`${SUPABASE_URL}/rest/v1/referrals`, {
          method: "POST",
          headers: sbHeaders({ Prefer: "return=representation" }),
          body: JSON.stringify({
            referral_code: rawCode,
            referrer_learner_id: user.id,
            partner_name: partnerName,
            partner_type: partnerType,
            partner_email: partnerEmail,
            commission_rate: rateNum,
            contact_info: String(body.contactInfo || "").trim().slice(0, 140),
            notes: String(body.notes || "").trim().slice(0, 300),
            is_active: true,
            clicks: 0,
            signups: 0,
            conversions: 0,
            earnings: 0,
            paid_out_ngn: 0,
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
        const { id, isActive, commissionRate, partnerName, partnerEmail, contactInfo, notes } = body;
        if (!id) return res.status(400).json({ error: "Missing partner id" });
        const patch = { updated_at: new Date().toISOString() };
        if (typeof isActive === "boolean") patch.is_active = isActive;
        if (commissionRate !== undefined && commissionRate !== "") {
          patch.commission_rate = Math.min(50, Math.max(0, Number(commissionRate) || 0));
        }
        if (partnerName !== undefined) patch.partner_name = String(partnerName).trim().slice(0, 120);
        if (partnerEmail !== undefined) {
          patch.partner_email = String(partnerEmail || "").trim().toLowerCase().slice(0, 140) || null;
        }
        if (contactInfo !== undefined) patch.contact_info = String(contactInfo).trim().slice(0, 140);
        if (notes !== undefined) patch.notes = String(notes).trim().slice(0, 300);

        const patchRes = await fetch(
          `${SUPABASE_URL}/rest/v1/referrals?id=eq.${encodeURIComponent(id)}`,
          { method: "PATCH", headers: sbHeaders(), body: JSON.stringify(patch) }
        );
        if (!patchRes.ok) return res.status(500).json({ error: "Could not update partner" });
        return res.status(200).json({ ok: true });
      }

      if (action === "record_payout") {
        const { referralId, amountNgn, reference, notes } = body;
        const amt = Number(amountNgn);
        if (!referralId || !Number.isFinite(amt) || amt <= 0) {
          return res.status(400).json({ error: "Valid partner id and payout amount (₦) are required." });
        }
        const refRows = await sbSelect(
          "referrals",
          `select=id,referral_code,paid_out_ngn,bank_name,account_number,account_name&id=eq.${encodeURIComponent(referralId)}&limit=1`
        );
        const partner = refRows?.[0];
        if (!partner) return res.status(404).json({ error: "Partner not found" });

        const insPayout = await fetch(`${SUPABASE_URL}/rest/v1/partner_payouts`, {
          method: "POST",
          headers: sbHeaders({ Prefer: "return=representation" }),
          body: JSON.stringify({
            referral_id: partner.id,
            referral_code: partner.referral_code,
            amount_ngn: amt,
            bank_name: partner.bank_name || null,
            account_number: partner.account_number || null,
            account_name: partner.account_name || null,
            reference: String(reference || "").trim().slice(0, 120) || null,
            notes: String(notes || "").trim().slice(0, 240) || null,
            paid_by: user.email || user.id,
          }),
        });
        if (!insPayout.ok) {
          return res.status(500).json({ error: "Could not record payout ledger entry." });
        }

        const newPaidOut = (Number(partner.paid_out_ngn) || 0) + amt;
        await fetch(`${SUPABASE_URL}/rest/v1/referrals?id=eq.${encodeURIComponent(partner.id)}`, {
          method: "PATCH",
          headers: sbHeaders(),
          body: JSON.stringify({
            paid_out_ngn: newPaidOut,
            updated_at: new Date().toISOString(),
          }),
        });
        return res.status(200).json({ ok: true, paidOutNgn: newPaidOut });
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
