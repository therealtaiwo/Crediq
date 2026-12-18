// api/_lib/securityWatchdog.js — Centralized Security Watchdog for CrediQ
// Logs penetration attempts, tampering, brute-force, and suspicious activity to:
//   1. Supabase `public.security_events` (service-role only, visible in Founder HQ -> Security)
//   2. CrediQ Monitor (`app-monitor` Edge Function -> Founder Telegram) with anti-spam throttling.

import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY,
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
  const cleanSeverity = ["info", "warning", "high", "critical"].includes(severity)
    ? severity
    : "warning";

  const tasks = [];

  // 1. Write to Supabase `public.security_events`
  if (SUPABASE_SERVICE_ROLE_KEY && SUPABASE_URL) {
    tasks.push(
      fetch(`${SUPABASE_URL}/rest/v1/security_events`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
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
            Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY}`,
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
