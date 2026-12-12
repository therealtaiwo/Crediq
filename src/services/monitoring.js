import supabase from "../config/supabase";

const APP_VERSION = import.meta.env?.VITE_APP_VERSION || "web";

export function reportAppEvent({
  eventName,
  severity = "error",
  feature,
  examTrack = null,
  subjectCode = null,
  errorCode = null,
  errorMessage = null,
  metadata = {},
}) {
  if (typeof window === "undefined") return;

  const payload = {
    event_name: eventName,
    severity,
    feature,
    exam_track: examTrack,
    subject_code: subjectCode,
    error_code: errorCode ? String(errorCode).slice(0, 80) : null,
    error_message: errorMessage ? String(errorMessage).slice(0, 500) : null,
    route: window.location.pathname,
    app_version: APP_VERSION,
    session_id: getMonitorSessionId(),
    metadata: {
      online: navigator.onLine,
      language: navigator.language || null,
      ...metadata,
    },
  };

  // Monitoring must never interrupt the student's learning flow.
  // The custom Supabase client resolves HTTP failures as { data, error }.
  void (async () => {
    try {
      const result = await supabase.functions.invoke("app-monitor", { body: payload });
      if (result?.error) {
        console.warn("[CrediQ Monitoring] Event delivery failed:", result.error.message || "Unknown error");
      }
    } catch (error) {
      console.warn("[CrediQ Monitoring] Event delivery failed:", error?.message || "Unknown error");
    }
  })();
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
