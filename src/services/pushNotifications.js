import { safeLocalStorage, safeSessionStorage } from "../utils/safeStorage.js";
import { supabase } from "../config/supabase";

const PREFS_KEY = "cq_notification_prefs_v1";

export const DEFAULT_NOTIFICATION_PREFS = {
  enabled: false,
  studyHourWat: 19, // 7:00 PM WAT
  streakSaver: true,
  weakTopicRematch: true,
  examMilestones: true,
};

export function readNotificationPrefs() {
  if (typeof window === "undefined") return { ...DEFAULT_NOTIFICATION_PREFS };
  try {
    const raw = safeLocalStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_NOTIFICATION_PREFS, ...JSON.parse(raw) } : { ...DEFAULT_NOTIFICATION_PREFS };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function saveLocalNotificationPrefs(prefs) {
  if (typeof window === "undefined") return;
  try {
    safeLocalStorage.setItem(PREFS_KEY, JSON.stringify({ ...DEFAULT_NOTIFICATION_PREFS, ...prefs }));
  } catch {}
}

export function isPushSupported() {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator
  );
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Requests browser / TWA notification permission, subscribes via Web Push (when
 * VITE_VAPID_PUBLIC_KEY is configured), and saves preferences to Supabase `push_subscriptions`.
 */
export async function enableStudyNotifications(learnerId, prefs = {}) {
  const merged = { ...readNotificationPrefs(), ...prefs, enabled: true };
  if (!isPushSupported()) {
    return { ok: false, reason: "unsupported", message: "Install CrediQ to your home screen to enable study reminders." };
  }

  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }
  if (permission !== "granted") {
    return { ok: false, reason: "denied", message: "Notifications are blocked in your device settings." };
  }

  let endpoint = `local-device://${learnerId || "guest"}`;
  let p256dh = "";
  let auth = "";

  const DEFAULT_VAPID_PUBLIC_KEY =
    "BM47a6N-0dioSkeVveJ5DWbpeZuQQxICxeMntu_PuIRKEDquXFEpgjJia5-qPJJtMTgwIyVu4bWqIwc82A9eZGg";
  const vapidPublicKey =
    (typeof import.meta !== "undefined" && import.meta.env?.VITE_VAPID_PUBLIC_KEY) ||
    DEFAULT_VAPID_PUBLIC_KEY;
  try {
    const reg = await navigator.serviceWorker.ready;
    if (reg?.pushManager && vapidPublicKey) {
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }
      const json = sub.toJSON();
      endpoint = json.endpoint || endpoint;
      p256dh = json.keys?.p256dh || "";
      auth = json.keys?.auth || "";
    }
  } catch (err) {
    console.warn("[Push] Web Push subscription fallback:", err?.message);
  }

  saveLocalNotificationPrefs(merged);

  if (learnerId) {
    await supabase
      .from("push_subscriptions")
      .upsert(
        {
          learner_id: learnerId,
          endpoint,
          p256dh,
          auth,
          study_hour_wat: Number(merged.studyHourWat) || 19,
          streak_saver: Boolean(merged.streakSaver),
          weak_topic_rematch: Boolean(merged.weakTopicRematch),
          exam_milestones: Boolean(merged.examMilestones),
          enabled: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "endpoint" }
      )
      .catch(() => {});
  }

  // Send an instant confirmation via the active Service Worker using the monochrome Q status badge
  try {
    const reg = await navigator.serviceWorker.ready;
    if (reg?.showNotification) {
      reg.showNotification("Reminders are active.", {
        body: `I'll check in at ${formatWatHour(merged.studyHourWat)} WAT — one sharp nudge a day, zero noise.`,
        icon: "/icons/icon-192.png",
        badge: "/q-notification.png",
        tag: "crediq-welcome-push",
      });
    }
  } catch {}

  return { ok: true, prefs: merged };
}

export async function updateStudyNotificationPrefs(learnerId, nextPrefs) {
  const merged = { ...readNotificationPrefs(), ...nextPrefs };
  saveLocalNotificationPrefs(merged);
  if (learnerId) {
    await supabase
      .from("push_subscriptions")
      .update({
        study_hour_wat: Number(merged.studyHourWat) || 19,
        streak_saver: Boolean(merged.streakSaver),
        weak_topic_rematch: Boolean(merged.weakTopicRematch),
        exam_milestones: Boolean(merged.examMilestones),
        enabled: Boolean(merged.enabled),
        updated_at: new Date().toISOString(),
      })
      .eq("learner_id", learnerId)
      .catch(() => {});
  }
  return merged;
}

export function formatWatHour(hour) {
  const h = Number(hour) || 19;
  if (h === 12) return "12:00 PM";
  if (h > 12) return `${h - 12}:00 PM`;
  return `${h}:00 AM`;
}
