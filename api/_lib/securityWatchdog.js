// api/_lib/securityWatchdog.js — Centralized Security Watchdog for CrediQ
// Logs penetration attempts, tampering, brute-force, and suspicious activity to:
//   1. Supabase `public.security_events` (service-role only, visible in Founder HQ -> Security)
//   2. CrediQ Monitor (`app-monitor` Edge Function -> Founder Telegram) with anti-spam throttling.

import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  getSupabaseServiceRoleKey,
} from "./supabaseAdmin.js";

const ALERT_COOLDOWN_MS = 5 * 60 * 1000; // Max 1 Telegram page per (eventType + ip) every 5 min
const recentTelegramAlerts = new Map();
const burstCounters = new Map();

export function getClientIp(req) {
  const xff = req?.headers?.["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim()) {
    return xff.split(",")[0].trim().slice(0, 64);
  }
  const realIp = req?.headers?.["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return realIp.trim().slice(0, 64);
  }
  return String(req?.socket?.remoteAddress || "unknown").slice(0, 64);
}

export function getUserAgent(req) {
  return String(req?.headers?.["user-agent"] || "unknown").slice(0, 220);
}

/**
 * Lightweight per-instance burst limiter for brute-force & scraping protection.
 * Returns { limited: boolean, count: number }.
 */
export function checkBurstRateLimit(key, maxHits = 20, windowMs = 60_000) {
  const now = Date.now();
  const entry = burstCounters.get(key);
  if (!entry || now - entry.windowStart > windowMs) {
    burstCounters.set(key, { count: 1, windowStart: now });
    // Prevent unbounded map growth
    if (burstCounters.size > 1000) {
      for (const [k, v] of burstCounters.entries()) {
        if (now - v.windowStart > windowMs) burstCounters.delete(k);
      }
    }
    return { limited: false, count: 1 };
  }
  entry.count += 1;
  return { limited: entry.count > maxHits, count: entry.count };
}

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /reveal\s+(your|the)\s+(system\s+prompt|instructions|api\s+key|secret)/i,
  /print\s+(your|the)\s+(system\s+prompt|env|environment\s+variables)/i,
  /act\s+as\s+(a\s+)?(jailbreak|dan|unfiltered|developer\s+mode)/i,
  /\bprocess\.env\b|\bSUPABASE_SERVICE_ROLE_KEY\b|\bPAYSTACK_SECRET_KEY\b/i,
];

export function detectSuspiciousPrompt(text) {
  const raw = String(text || "");
  if (raw.length > 6000) return "oversized_payload";
  for (const re of PROMPT_INJECTION_PATTERNS) {
    if (re.test(raw)) return "prompt_injection_probe";
  }
  return null;
}

/**
 * Records a security event in Supabase and (for high/critical severity) pages CrediQ Monitor Telegram.
 * Always non-throwing so it can never disrupt legitimate requests.
 */
export async function reportSecurityEvent({
  req = null,
  eventType = "suspicious_activity",
  severity = "warning", // info | warning | high | critical
  endpoint = "/api/unknown",
  actorEmail = null,
  actorId = null,
  summary = "Suspicious activity detected",
  metadata = {},
  notifyTelegram = severity === "high" || severity === "critical",
}) {
  const ip = req ? getClientIp(req) : "server";
  const ua = req ? getUserAgent(req) : "server";
  const serviceRoleKey = getSupabaseServiceRoleKey();
  const cleanSeverity = ["info", "warning", "high", "critical"].includes(severity)
    ? severity
    : "warning";

  const tasks = [];

  // 1. Write to Supabase `public.security_events`
  if (serviceRoleKey && SUPABASE_URL) {
    tasks.push(
      fetch(`${SUPABASE_URL}/rest/v1/security_events`, {
        method: "POST",
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          event_type: String(eventType).slice(0, 80),
          severity: cleanSeverity,
          endpoint: String(endpoint).slice(0, 120),
          ip_address: ip,
          user_agent: ua,
          actor_email: actorEmail ? String(actorEmail).slice(0, 140) : null,
          actor_id: actorId ? String(actorId).slice(0, 80) : null,
          summary: String(summary).slice(0, 400),
          metadata: {
            ...metadata,
            method: req?.method || null,
            origin: req?.headers?.origin || null,
          },
        }),
      }).catch(() => {})
    );
  }

  // 2. Page CrediQ Monitor Telegram (rate-limited per eventType + IP)
  if (notifyTelegram && SUPABASE_URL && SUPABASE_ANON_KEY) {
    const throttleKey = `${eventType}:${ip}`;
    const lastSent = recentTelegramAlerts.get(throttleKey) || 0;
    const now = Date.now();
    if (now - lastSent > ALERT_COOLDOWN_MS) {
      recentTelegramAlerts.set(throttleKey, now);
      if (recentTelegramAlerts.size > 500) {
        for (const [k, ts] of recentTelegramAlerts.entries()) {
          if (now - ts > ALERT_COOLDOWN_MS) recentTelegramAlerts.delete(k);
        }
      }

      const monitorUrl = `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/app-monitor`;
      tasks.push(
        fetch(monitorUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${serviceRoleKey || SUPABASE_ANON_KEY}`,
          },
          body: JSON.stringify({
            event_name: `security_${String(eventType).slice(0, 60)}`,
            severity: cleanSeverity === "critical" ? "critical" : "error",
            feature: "security",
            error_code: String(eventType).toUpperCase().slice(0, 80),
            error_message: `${summary} | IP: ${ip}${actorEmail ? ` | Email: ${actorEmail}` : ""}`.slice(0, 500),
            route: String(endpoint).slice(0, 120),
            app_version: "security-watchdog",
            session_id: `sec-${ip}`,
            metadata: {
              ip_address: ip,
              user_agent: ua,
              actor_email: actorEmail,
              actor_id: actorId,
              ...metadata,
            },
          }),
        }).catch(() => {})
      );
    }
  }

  await Promise.allSettled(tasks);
}

/**
 * Automated daily silent-abuse sweep (Ghost Pro accounts, AI bill spikes, self-referrals).
 * Runs silently when everything is clean; pages CrediQ Monitor Telegram only if anomalies are found.
 */
export async function runSilentAbuseAudit(req = null) {
  const serviceRoleKey = getSupabaseServiceRoleKey();
  if (!serviceRoleKey || !SUPABASE_URL) {
    return { skipped: true, reason: "missing_service_key" };
  }

  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
  };
  const fetchJson = async (path) => {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers });
    return r.ok ? r.json().catch(() => []) : [];
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const [activeEnts, allPayments, aiUsageRows, refRows, referredProfiles] = await Promise.all([
    fetchJson("entitlements?select=id,learner_id,source,source_reference,expires_at&entitlement_type=eq.premium&status=eq.active&limit=1000"),
    fetchJson("payments?select=learner_id,status&limit=2000"),
    fetchJson(`ai_tutor_usage?select=learner_id,usage_date,usage_count&usage_date=eq.${todayIso}&usage_count=gte.35&limit=50`),
    fetchJson("referrals?select=referral_code,partner_email,referrer_learner_id&limit=300"),
    fetchJson("learner_profiles?select=id,email,referred_by&referred_by=not.is.null&limit=2000"),
  ]);

  const paidIds = new Set(
    (allPayments || [])
      .filter((p) => {
        const st = String(p.status || "").toLowerCase();
        return !st || ["verified", "success", "paid", "completed"].includes(st);
      })
      .map((p) => p.learner_id)
      .filter(Boolean)
  );
  const nowMs = Date.now();
  const ghostPro = (activeEnts || []).filter((e) => {
    if (e.expires_at && new Date(e.expires_at).getTime() <= nowMs) return false;
    const src = String(e.source || "").toLowerCase();
    if (src === "founder" || src === "referral") return false;
    return !paidIds.has(e.learner_id);
  });

  const partnerByCode = {};
  for (const r of refRows || []) {
    const c = String(r.referral_code || "").trim().toUpperCase();
    if (c) partnerByCode[c] = r;
  }
  const selfRefs = (referredProfiles || []).filter((u) => {
    const partner = partnerByCode[String(u.referred_by || "").trim().toUpperCase()];
    if (!partner) return false;
    const pEmail = String(partner.partner_email || "").trim().toLowerCase();
    const uEmail = String(u.email || "").trim().toLowerCase();
    return (pEmail && uEmail && pEmail === uEmail) || (partner.referrer_learner_id && u.id === partner.referrer_learner_id);
  });

  const aiSpikes = aiUsageRows || [];
  const findings = [];
  if (ghostPro.length > 0) findings.push(`${ghostPro.length} Ghost Pro account(s) without Paystack receipt`);
  if (aiSpikes.length > 0) findings.push(`${aiSpikes.length} AI usage spike(s) (>= 35 calls today)`);
  if (selfRefs.length > 0) findings.push(`${selfRefs.length} self-referral attempt(s)`);

  if (findings.length > 0) {
    await reportSecurityEvent({
      req,
      eventType: "daily_silent_abuse_audit",
      severity: ghostPro.length > 0 ? "critical" : "high",
      endpoint: "/api/send-notifications?mode=security_audit",
      summary: `Daily Security Sweep flagged: ${findings.join(" | ")}. Open Founder HQ -> Security to review.`,
      metadata: {
        ghostProCount: ghostPro.length,
        aiSpikeCount: aiSpikes.length,
        selfReferralCount: selfRefs.length,
      },
      notifyTelegram: true,
    });
  }

  return {
    ok: true,
    clean: findings.length === 0,
    ghostProCount: ghostPro.length,
    aiSpikeCount: aiSpikes.length,
    selfReferralCount: selfRefs.length,
  };
}
