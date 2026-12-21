import { callSupabaseRpc, getSupabaseServiceRoleKey } from "./_lib/supabaseAdmin.js";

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
      return res.status(503).json({ ok: false, error: "Could not read push cron heartbeat", detail: error.message });
    }

    const status = Array.isArray(data) ? data[0] : data;
    if (!status || status.healthy !== true) {
      console.error("[push-cron-health] Unhealthy heartbeat:", JSON.stringify(status || {}));
      return res.status(503).json({ ok: false, ...status, checkedAt: new Date().toISOString() });
    }

    return res.status(200).json({ ok: true, ...status, checkedAt: new Date().toISOString() });
  } catch (error) {
    console.error("[push-cron-health] Health check failed:", error?.message || error);
    return res.status(503).json({ ok: false, error: "Push cron health check failed" });
  }
}
