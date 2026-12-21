import {
  callSupabaseRpc,
  getSupabaseServiceRoleKey,
  SUPABASE_URL,
} from "./_lib/supabaseAdmin.js";

async function reportToCrediQMonitor({ errorCode, errorMessage, status }) {
  const serviceKey = getSupabaseServiceRoleKey();
  if (!serviceKey) return { delivered: false, reason: "service-role key unavailable" };

  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/app-monitor`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({
        event_name: "push_cron_health_check_failed",
        severity: "critical",
        feature: "notifications",
        error_code: errorCode,
        error_message: errorMessage,
        route: "independent-monitor",
        metadata: {
          method: "GET",
          host: "github-actions-independent-watchdog",
          path: "/api/notification-health",
          http_status: status || null,
          source: "github_actions",
          monitor: "independent_push_cron_watchdog",
          checked_at: new Date().toISOString(),
        },
      }),
    });
    const body = await response.json().catch(() => ({}));
    return {
      delivered: response.ok && body?.ok === true && body?.stored === true,
      status: response.status,
      reason: response.ok ? null : body?.error || "app-monitor rejected the event",
    };
  } catch (error) {
    console.error("[push-cron-health] Could not report to CrediQ Monitor:", error?.message || error);
    return { delivered: false, reason: "app-monitor request failed" };
  }
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const expected = process.env.CRON_SECRET;
  const authorization = req.headers.authorization || "";
  if (!expected || authorization !== `Bearer ${expected}`) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }

  if (!getSupabaseServiceRoleKey()) {
    return res.status(503).json({ ok: false, error: "Supabase service-role configuration is missing" });
  }

  try {
    const { data, error } = await callSupabaseRpc("get_push_notification_cron_status");
    if (error) {
      console.error("[push-cron-health] Status RPC failed:", error.message);
      const alert = await reportToCrediQMonitor({
        errorCode: "PUSH_CRON_HEARTBEAT_UNAVAILABLE",
        errorMessage: error.message,
        status: error.status,
      });
      return res.status(503).json({
        ok: false,
        error: "Could not read push cron heartbeat",
        alertReportedToMonitor: alert.delivered,
      });
    }

    const status = Array.isArray(data) ? data[0] : data;
    if (!status || status.healthy !== true) {
      console.error("[push-cron-health] Unhealthy heartbeat:", JSON.stringify(status || {}));
      const alert = await reportToCrediQMonitor({
        errorCode: "PUSH_CRON_HEARTBEAT_UNHEALTHY",
        errorMessage: "The independent watchdog found no recent successful push-dispatch response.",
        status: 503,
      });
      return res.status(503).json({
        ok: false,
        ...status,
        checkedAt: new Date().toISOString(),
        alertReportedToMonitor: alert.delivered,
      });
    }

    return res.status(200).json({ ok: true, ...status, checkedAt: new Date().toISOString() });
  } catch (error) {
    console.error("[push-cron-health] Health check failed:", error?.message || error);
    const alert = await reportToCrediQMonitor({
      errorCode: "PUSH_CRON_HEALTH_CHECK_EXCEPTION",
      errorMessage: error?.message || "Unexpected health-check failure",
      status: 503,
    });
    return res.status(503).json({
      ok: false,
      error: "Push cron health check failed",
      alertReportedToMonitor: alert.delivered,
    });
  }
}
