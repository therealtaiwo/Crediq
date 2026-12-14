const APP_VERSION = import.meta.env?.VITE_APP_VERSION || "web";
const SUPABASE_URL = import.meta.env?.VITE_SUPABASE_URL || "https://glkzjciuoqdcfkkavioj.supabase.co";
const SUPABASE_ANON_KEY = import.meta.env?.VITE_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdsa3pqY2l1b3FkY2Zra2F2aW9qIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc2NjU3MDUsImV4cCI6MjEwMzI0MTcwNX0.eWPsiQNbjOtU7Q7C0PXDyLYRqqrNdv-YRza1B3m3FQ4";
const MONITOR_URL = `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/app-monitor`;
const nativeFetch = typeof window !== "undefined" ? window.fetch.bind(window) : fetch;
let installed = false;
let lastGlobalErrorAt = 0;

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
      online: typeof navigator !== "undefined" ? navigator.onLine : null,
      language: typeof navigator !== "undefined" ? navigator.language || null : null,
      ...metadata,
    },
  };

  // Use the native fetch captured before instrumentation to prevent monitoring recursion.
  void nativeFetch(MONITOR_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify(payload),
    keepalive: true,
  }).then((response) => {
    if (!response.ok) console.warn("[CrediQ Monitoring] Event delivery failed:", response.status);
  }).catch((error) => {
    console.warn("[CrediQ Monitoring] Event delivery failed:", error?.message || "Unknown error");
  });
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

export function installGlobalMonitoring() {
  if (typeof window === "undefined" || installed) return;
  installed = true;

  window.addEventListener("error", (event) => {
    // Resource loading errors do not reach window.onerror.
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
        metadata: endpoint,
      });
    }
  }, true);

  window.onerror = (message, source, line, column, error) => {
    const now = Date.now();
    if (now - lastGlobalErrorAt > 250) {
      lastGlobalErrorAt = now;
      const endpoint = safeEndpoint(source || window.location.href);
      reportAppEvent({
        eventName: "app_uncaught_error",
        severity: "critical",
        feature: "frontend",
        errorCode: error?.name || "UNCAUGHT_ERROR",
        errorMessage: error?.message || String(message || "Unknown JavaScript error"),
        metadata: { ...endpoint, line: line || null, column: column || null },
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
    });
  });

  // Observe HTTP failures from Supabase, AI providers, payment services and other fetch APIs.
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const input = args[0];
    const init = args[1] || {};
    const startedAt = Date.now();
    const endpoint = safeEndpoint(input);
    const method = String(init.method || input?.method || "GET").toUpperCase();

    try {
      const response = await originalFetch(...args);
      if (!response.ok && endpoint.path !== "/functions/v1/app-monitor") {
        void (async () => {
          let bodyText = "";
          try { bodyText = await response.clone().text(); } catch {}
          const errorCode = classifyHttpFailure(response.status, bodyText);
          reportAppEvent({
            eventName: "app_http_error",
            severity: response.status >= 500 || response.status === 429 || errorCode === "API_QUOTA_EXCEEDED" ? "critical" : "warning",
            feature: endpoint.host.includes("supabase") ? "supabase_api" : "external_api",
            errorCode,
            errorMessage: `HTTP ${response.status} from ${endpoint.host}`,
            metadata: {
              ...endpoint,
              method,
              http_status: response.status,
              duration_ms: Date.now() - startedAt,
              quota_related: errorCode === "API_QUOTA_EXCEEDED" || errorCode === "RATE_LIMIT_OR_QUOTA",
            },
          });
        })();
      }
      return response;
    } catch (error) {
      // Mobile connections can briefly drop while a request is in flight.
      // Retry safe reads once before reporting a critical network failure.
      // Never retry writes, aborted requests, or the monitoring endpoint itself.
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
          errorCode: "FETCH_FAILED",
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
