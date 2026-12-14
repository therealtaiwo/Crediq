import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../config/supabase.js";

const APP_VERSION = import.meta.env?.VITE_APP_VERSION || "web";
const SUPABASE_URL = import.meta.env?.VITE_SUPABASE_URL || "https://glkzjciuoqdcfkkavioj.supabase.co";
const SUPABASE_ANON_KEY = import.meta.env?.VITE_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJIUzI1NiIsInR5cCI6IkpXVCJ9";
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
    if (now - lastGlobalErrorAt > 250) {
      lastGlobalErrorAt = now;
      reportAppEvent({
        eventName: "app_uncaught_error",
        severity: "critical",
        feature: "frontend",
        errorCode: error?.name || "UNCAUGHT_ERROR",
        errorMessage: error?.message || String(message || "Unknown JavaScript error"),
        metadata: {
          script_source: String(source || "").slice(0, 500) || null,
          line: line || null,
          column: column || null,
          stack: error?.stack ? String(error.stack).slice(0, 6000) : null,
          cross_origin_details_hidden: !error && String(message || "").toLowerCase().includes("script error"),
        },
      });
    }
    return false;
  };

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    reportAppEvent({
      eventName: "app_unhandled_rejection",
      severity: "critical",
      feature: "frontend",
      errorCode: reason?.name || "UNHANDLED_REJECTION",
      errorMessage: reason?.message || String(reason || "Unhandled promise rejection"),
      metadata: {
        stack: reason?.stack ? String(reason.stack).slice(0, 6000) : null,
      },
    });
  });

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const input = args[0];
    const init = args[1] || {};
    const startedAt = Date.now();
    const endpoint = safeEndpoint(input);
    const method = String(init.method || input?.method || "GET").toUpperCase();

    try {
      const response = await originalFetch(...args);
      const isKeyWorkflow = /\/auth\/v1\/(signup|token)|\/rest\/v1\/rpc\/|^\/api\//.test(endpoint.path);
      if (response.ok && isKeyWorkflow && endpoint.path !== "/functions/v1/app-monitor") {
        reportAppEvent({
          eventName: "app_http_success",
          severity: "info",
          feature: endpoint.host.includes("supabase") ? "supabase_api" : "application_api",
          metadata: {
            ...endpoint,
            method,
            http_status: response.status,
            duration_ms: Date.now() - startedAt,
            outcome: "success",
          },
        });
      }
      if (!response.ok && endpoint.path !== "/functions/v1/app-monitor") {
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
              ...endpoint,
              method,
              http_status: response.status,
              duration_ms: Date.now() - startedAt,
              quota_related: errorCode === "API_QUOTA_EXCEEDED" || errorCode === "RATE_LIMIT_OR_QUOTA",
              request_id: details.request_id,
              provider_error_code: details.response_code,
              response_message: details.response_message,
            },
          });
        })();
      }
      return response;
    } catch (error) {
      const isSafeRead = method === "GET" || method === "HEAD";
      const canRetry = isSafeRead &&
        endpoint.path !== "/functions/v1/app-monitor" &&
        !init.signal?.aborted &&
        error?.name !== "AbortError";

      if (canRetry) {
        try {
          await new Promise((resolve) => setTimeout(resolve, 400));
          return await originalFetch(...args);
        } catch (retryError) {
          if (endpoint.path !== "/functions/v1/app-monitor") {
            reportAppEvent({
              eventName: "app_network_error",
              severity: "critical",
              feature: "network",
              errorCode: "FETCH_FAILED_AFTER_RETRY",
              errorMessage: retryError?.message || error?.message || "Network request failed after retry",
              metadata: {
                ...endpoint,
                method,
                duration_ms: Date.now() - startedAt,
                retry_attempted: true,
                first_error: error?.message || "Network request failed",
                online: typeof navigator !== "undefined" ? navigator.onLine : null,
              },
            });
          }
          throw retryError;
        }
      }

      if (endpoint.path !== "/functions/v1/app-monitor") {
        reportAppEvent({
          eventName: "app_network_error",
          severity: "critical",
          feature: "network",
          errorCode: error?.name === "AbortError" ? "REQUEST_ABORTED" : "FETCH_FAILED",
          errorMessage: error?.message || "Network request failed",
          metadata: {
            ...endpoint,
            method,
            duration_ms: Date.now() - startedAt,
            retry_attempted: false,
            online: typeof navigator !== "undefined" ? navigator.onLine : null,
          },
        });
      }
      throw error;
    }
  };
}
