import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../config/supabase.js";

const APP_VERSION = import.meta.env?.VITE_APP_VERSION || "web";
const MONITOR_URL = `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/app-monitor`;
const nativeFetch = typeof window !== "undefined" ? window.fetch.bind(window) : fetch;
let installed = false;
let lastGlobalErrorAt = 0;

function readMonitorAuth() {
  try {
    const raw = localStorage.getItem("sb-glkzjciuoqdcfkkavioj-auth-token");
    const session = raw ? JSON.parse(raw) : null;
    return session?.access_token || null;
  } catch {
    return null;
  }
}

function getMonitorSessionId() {
  const key = "cq_monitor_session";
  try {
    let id = sessionStorage.getItem(key);
    if (!id) {
      id = typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(key, id);
    }
    return id;
  } catch {
    return "session-unavailable";
  }
}

function makeEventId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `evt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function reportAppEvent({
  eventName = "app_error",
  severity = "error",
  feature = "application",
  examTrack = null,
  subjectCode = null,
  errorCode = null,
  errorMessage = null,
  metadata = {},
}) {
  if (typeof window === "undefined") return;
  const payload = {
    event_name: String(eventName).slice(0, 80),
    severity,
    feature: String(feature || "application").slice(0, 80),
    exam_track: examTrack,
    subject_code: subjectCode,
    error_code: errorCode ? String(errorCode).slice(0, 80) : null,
    error_message: errorMessage ? String(errorMessage).slice(0, 500) : null,
    route: window.location.pathname,
    app_version: APP_VERSION,
    session_id: getMonitorSessionId(),
    metadata: {
      event_id: makeEventId(),
      captured_at: new Date().toISOString(),
      online: typeof navigator !== "undefined" ? navigator.onLine : null,
      language: typeof navigator !== "undefined" ? navigator.language || null : null,
      user_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
      platform: typeof navigator !== "undefined" ? navigator.platform : null,
      viewport: { width: window.innerWidth || null, height: window.innerHeight || null },
      timezone: (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return null; } })(),
      ...metadata,
    },
  };

  const token = readMonitorAuth();
  const headers = { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY };
  if (token) headers.Authorization = `Bearer ${token}`;

  // Use the original fetch so monitoring cannot report its own delivery failures.
  void nativeFetch(MONITOR_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    keepalive: true,
  }).then((response) => {
    if (!response.ok) console.warn("[CrediQ Monitoring] Event delivery failed:", response.status);
  }).catch((error) => {
    console.warn("[CrediQ Monitoring] Event delivery failed:", error?.message || "Unknown error");
  });
}

function safeEndpoint(input) {
  try {
    const raw = typeof input === "string" ? input : input?.url || String(input);
    const url = new URL(raw, window.location.origin);
    return { host: url.host, path: url.pathname };
  } catch {
    return { host: "unknown", path: "unknown" };
  }
}

// Fire-and-forget analytics writes. If one of these fails the student is never affected,
// and most failures are the browser/extension (ad-blockers, iOS privacy mode, data-saver)
// cancelling the request before it leaves the device, so they must not page as incidents.
const BACKGROUND_TELEMETRY_PATH = /\/rest\/v1\/(funnel_events|learner_activity_events)|\/rest\/v1\/rpc\/(increment_referral_click_v1|record_funnel_event_v1)/;
const TRANSPORT_FAILURE_MESSAGE = /^(load failed|failed to fetch|networkerror|network request failed)/i;

function classifyHttpFailure(status, bodyText = "") {
  const body = String(bodyText).toLowerCase();
  if (status === 429 || /rate.?limit|too many requests/.test(body)) return "RATE_LIMIT_OR_QUOTA";
  if (/quota|billing|insufficient_quota|resource_exhausted/.test(body)) return "API_QUOTA_EXCEEDED";
  if (status >= 500) return "SERVER_ERROR";
  if (status === 401 || status === 403) return "AUTH_OR_PERMISSION_ERROR";
  if (status === 404) return "RESOURCE_NOT_FOUND";
  if (status >= 400) return "HTTP_CLIENT_ERROR";
  return "HTTP_ERROR";
}

function extractResponseDetails(response, bodyText) {
  let parsed = {};
  try { parsed = JSON.parse(bodyText); } catch {}
  return {
    response_message: parsed?.message || parsed?.msg || parsed?.error_description || parsed?.error || null,
    response_code: parsed?.code || parsed?.error_code || null,
    request_id: response.headers.get("x-request-id") || response.headers.get("sb-request-id") || response.headers.get("cf-ray") || null,
  };
}

export function installGlobalMonitoring() {
  if (typeof window === "undefined" || installed) return;
  installed = true;

  window.addEventListener("error", (event) => {
    if (event.target && event.target !== window) {
      const target = event.target;
      const source = target.src || target.href || "";
      const endpoint = safeEndpoint(source || window.location.href);
      reportAppEvent({
        eventName: "app_resource_load_failed",
        severity: "warning",
        feature: "resource_loading",
        errorCode: "RESOURCE_LOAD_FAILED",
        errorMessage: `Failed to load ${String(target.tagName || "resource").toLowerCase()}`,
        metadata: {
          ...endpoint,
          resource_tag: String(target.tagName || "unknown").toLowerCase(),
          resource_source: String(source || "").slice(0, 500),
        },
      });
    }
  }, true);

  window.onerror = (message, source, line, column, error) => {
    const now = Date.now();
    const isOpaqueCrossOriginScriptError =
      !error && String(message || "").trim().toLowerCase() === "script error.";

    if (now - lastGlobalErrorAt > 250) {
      lastGlobalErrorAt = now;
      reportAppEvent({
        eventName: "app_uncaught_error",
        // Browsers hide the source and stack for cross-origin script errors unless
        // the third-party script opts into CORS. Do not label an unattributed
        // third-party "Script error." as a critical CrediQ application crash.
        // Keep it in the monitoring table for investigation, but as a warning.
        severity: isOpaqueCrossOriginScriptError ? "warning" : "critical",
        feature: "frontend",
        errorCode: isOpaqueCrossOriginScriptError
          ? "OPAQUE_CROSS_ORIGIN_SCRIPT_ERROR"
          : error?.name || "UNCAUGHT_ERROR",
        errorMessage: isOpaqueCrossOriginScriptError
          ? "Browser reported a cross-origin script error without source or stack details."
          : error?.message || String(message || "Unknown JavaScript error"),
        metadata: {
          script_source: String(source || "").slice(0, 500) || null,
          line: line || null,
          column: column || null,
          stack: error?.stack ? String(error.stack).slice(0, 6000) : null,
          cross_origin_details_hidden: isOpaqueCrossOriginScriptError,
        },
      });
    }
    return false;
  };

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    // A bare "Load failed" / "Failed to fetch" rejection is a dropped network request,
    // not a code crash. Keep it for investigation but do not label it critical.
    const isTransportRejection = TRANSPORT_FAILURE_MESSAGE.test(String(reason?.message || reason || "").trim());
    reportAppEvent({
      eventName: "app_unhandled_rejection",
      severity: isTransportRejection ? "warning" : "critical",
      feature: "frontend",
      errorCode: isTransportRejection ? "NETWORK_REQUEST_REJECTED" : (reason?.name || "UNHANDLED_REJECTION"),
      errorMessage: reason?.message || String(reason || "Unhandled promise rejection"),
      metadata: {
        stack: reason?.stack ? String(reason.stack).slice(0, 6000) : null,
      },
    });
  });

  const originalFetch = window.fetch.bind(window);
  const isSupabaseRead = (endpoint, method) =>
    endpoint.host.endsWith(".supabase.co") &&
    (endpoint.path.startsWith("/rest/v1/") || endpoint.path.startsWith("/auth/v1/")) &&
    (method === "GET" || method === "HEAD");

  async function fetchWithDeadline(args, timeoutMs, externalSignal) {
    const controller = new AbortController();
    let timedOut = false;
    const abortFromCaller = () => controller.abort(externalSignal?.reason);
    if (externalSignal?.aborted) abortFromCaller();
    else externalSignal?.addEventListener("abort", abortFromCaller, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new DOMException("Supabase read timed out", "TimeoutError"));
    }, timeoutMs);
    try {
      const [input, init = {}] = args;
      return await originalFetch(input, { ...init, signal: controller.signal });
    } catch (error) {
      error.cqTimedOut = timedOut;
      throw error;
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", abortFromCaller);
    }
  }

  window.fetch = async (...args) => {
    const input = args[0];
    const init = args[1] || {};
    const startedAt = Date.now();
    const endpoint = safeEndpoint(input);
    const method = String(init.method || input?.method || "GET").toUpperCase();
    const externalSignal = init.signal || input?.signal || null;
    const monitored = endpoint.path !== "/functions/v1/app-monitor";
    const useDeadline = isSupabaseRead(endpoint, method) && !externalSignal?.aborted;
    const timeoutMs = 20_000;

    const perform = () => useDeadline
      ? fetchWithDeadline(args, timeoutMs, externalSignal)
      : originalFetch(...args);

    try {
      let response;
      try {
        response = await perform();
      } catch (firstError) {
        if (!useDeadline || externalSignal?.aborted || firstError?.cqTimedOut || firstError?.name === "AbortError") throw firstError;
        try {
          await new Promise((resolve) => setTimeout(resolve, 700));
          response = await perform();
        } catch (retryError) {
          const isHiddenTab = typeof document !== "undefined" && document.visibilityState === "hidden";
          const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
          // Mobile browsers immediately kill sockets when a user switches apps or locks their screen.
          // Don't page Telegram with false-alarm incident reports for backgrounded or offline devices.
          if (monitored && !isHiddenTab && !isOffline) reportAppEvent({
            eventName: "app_network_error",
            severity: "error",
            feature: "network",
            errorCode: retryError?.cqTimedOut ? "SUPABASE_READ_TIMEOUT_AFTER_RETRY" : "FETCH_FAILED_AFTER_RETRY",
            errorMessage: retryError?.message || firstError?.message || "Supabase read failed after retry",
            metadata: {
              ...endpoint, method, duration_ms: Date.now() - startedAt,
              timeout_ms: timeoutMs, retry_attempted: true,
              first_error: firstError?.message || "Network request failed",
              retry_error: retryError?.message || "Network request failed",
              timeout_occurred: Boolean(firstError?.cqTimedOut || retryError?.cqTimedOut),
              online: typeof navigator !== "undefined" ? navigator.onLine : null,
              visibility_state: document.visibilityState,
            },
          });
          throw retryError;
        }
      }

      const isKeyWorkflow = /\/auth\/v1\/(signup|token)|\/rest\/v1\/rpc\/|^\/api\//.test(endpoint.path);
      if (response.ok && isKeyWorkflow && monitored) reportAppEvent({
        eventName: "app_http_success", severity: "info",
        feature: endpoint.host.includes("supabase") ? "supabase_api" : "application_api",
        metadata: { ...endpoint, method, http_status: response.status, duration_ms: Date.now() - startedAt, outcome: "success" },
      });

      if (!response.ok && monitored) {
        void (async () => {
          let bodyText = "";
          try { bodyText = await response.clone().text(); } catch {}
          const errorCode = classifyHttpFailure(response.status, bodyText);
          const details = extractResponseDetails(response, bodyText);
          reportAppEvent({
            eventName: "app_http_error",
            severity: response.status >= 500 || response.status === 429 || errorCode === "API_QUOTA_EXCEEDED" ? "critical" : "warning",
            feature: endpoint.host.includes("supabase") ? "supabase_api" : "external_api",
            errorCode,
            errorMessage: details.response_message || `HTTP ${response.status} from ${endpoint.host}`,
            metadata: {
              ...endpoint, method, http_status: response.status,
              duration_ms: Date.now() - startedAt,
              quota_related: errorCode === "API_QUOTA_EXCEEDED" || errorCode === "RATE_LIMIT_OR_QUOTA",
              request_id: details.request_id, provider_error_code: details.response_code,
              response_message: details.response_message, outcome: "http_error",
            },
          });
        })();
      }
      return response;
    } catch (error) {
      const isHiddenTab = typeof document !== "undefined" && document.visibilityState === "hidden";
      const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
      const failedInstantly = Date.now() - startedAt < 100 && TRANSPORT_FAILURE_MESSAGE.test(String(error?.message || ""));
      const isBackgroundTelemetry = BACKGROUND_TELEMETRY_PATH.test(endpoint.path);
      if (monitored && !externalSignal?.aborted && !useDeadline && !isHiddenTab && !isOffline) reportAppEvent({
        eventName: "app_network_error",
        // Instant failures never reached the server (blocked locally) and telemetry writes
        // are non-critical, so log them as warnings instead of paging as errors.
        severity: (isBackgroundTelemetry || failedInstantly) ? "warning" : "error",
        feature: "network",
        errorCode: error?.name === "AbortError" ? "REQUEST_ABORTED" : "FETCH_FAILED",
        errorMessage: error?.message || "Network request failed",
        metadata: {
          ...endpoint, method, duration_ms: Date.now() - startedAt,
          retry_attempted: false, online: typeof navigator !== "undefined" ? navigator.onLine : null,
          visibility_state: document.visibilityState,
        },
      });
      throw error;
    }
  };
}
