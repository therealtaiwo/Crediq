import { supabase } from "../config/supabase";

const PREFS_KEY = "cq_notification_prefs_v1";

export const DEFAULT_NOTIFICATION_PREFS = {
  enabled: false,
  studyHourWat: 19,
  streakSaver: true,
  weakTopicRematch: true,
  examMilestones: true,
};

export function readNotificationPrefs() {
  if (typeof window === "undefined") return { ...DEFAULT_NOTIFICATION_PREFS };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    return raw
      ? { ...DEFAULT_NOTIFICATION_PREFS, ...JSON.parse(raw) }
      : { ...DEFAULT_NOTIFICATION_PREFS };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function saveLocalNotificationPrefs(prefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({ ...DEFAULT_NOTIFICATION_PREFS, ...prefs })
    );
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

function getVapidPublicKey() {
  return (
    (typeof import.meta !== "undefined" && import.meta.env?.VITE_VAPID_PUBLIC_KEY) ||
    ""
  );
}

/**
 * Enables real Web Push only after a browser subscription is created and
 * Supabase confirms that the subscription was saved. Never reports success
 * for a local-device placeholder or a failed database write.
 */
export async function enableStudyNotifications(learnerId, prefs = {}) {
  const merged = { ...readNotificationPrefs(), ...prefs, enabled: true };

  if (!learnerId) {
    return {
      ok: false,
      reason: "account_required",
      message: "Create or sign in to your CrediQ account to save study reminders.",
    };
  }

  if (!isPushSupported()) {
    return {
      ok: false,
      reason: "unsupported",
      message: "This browser does not support push notifications. Try the installed CrediQ app or a supported browser.",
    };
  }

  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }
  if (permission !== "granted") {
    return {
      ok: false,
      reason: "denied",
      message: "Notifications are blocked in your device settings.",
    };
  }

  const vapidPublicKey = getVapidPublicKey();
  if (!vapidPublicKey) {
    return {
      ok: false,
      reason: "missing_vapid_key",
      message: "Push notifications are not configured on this version of CrediQ yet.",
    };
  }

  let subscription;
  try {
    const reg = await navigator.serviceWorker.ready;
    if (!reg?.pushManager) {
      return {
        ok: false,
        reason: "push_manager_unavailable",
        message: "Your browser could not start the push service. Please update or reinstall CrediQ and try again.",
      };
    }

    subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }
  } catch (err) {
    console.warn("[Push] Could not create Web Push subscription:", err?.message);
    return {
      ok: false,
      reason: "subscription_failed",
      message: "CrediQ could not register this device for push notifications. Please check your browser notification settings and try again.",
    };
  }

  const json = subscription?.toJSON?.() || {};
  const endpoint = json.endpoint || "";
  const p256dh = json.keys?.p256dh || "";
  const auth = json.keys?.auth || "";

  if (!endpoint.startsWith("https://") || !p256dh || !auth) {
    return {
      ok: false,
      reason: "invalid_subscription",
      message: "Your device did not return a valid push subscription. Please try again.",
    };
  }

  const { data, error } = await supabase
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
    .select("id")
    .single();

  if (error || !data?.id) {
    console.error("[Push] Subscription save failed:", error?.message || "No saved row returned");
    return {
      ok: false,
      reason: "save_failed",
      message: "Your device permission is on, but CrediQ could not save the reminder subscription. Please try again.",
    };
  }

  saveLocalNotificationPrefs(merged);

  // This is a local confirmation only; it does not represent a server push.
  try {
    const reg = await navigator.serviceWorker.ready;
    if (reg?.showNotification) {
      await reg.showNotification("Reminders are active.", {
        body: `I'll check in around ${formatWatHour(merged.studyHourWat)} WAT when a useful reminder is due.`,
        badge: "/q-notification.png",
        tag: "crediq-welcome-push",
      });
    }
  } catch (err) {
    console.warn("[Push] Local confirmation could not be shown:", err?.message);
  }

  return { ok: true, prefs: merged, subscriptionSaved: true };
}

export async function updateStudyNotificationPrefs(learnerId, nextPrefs) {
  const merged = { ...readNotificationPrefs(), ...nextPrefs };

  if (learnerId) {
    const { error } = await supabase
      .from("push_subscriptions")
      .update({
        study_hour_wat: Number(merged.studyHourWat) || 19,
        streak_saver: Boolean(merged.streakSaver),
        weak_topic_rematch: Boolean(merged.weakTopicRematch),
        exam_milestones: Boolean(merged.examMilestones),
        enabled: Boolean(merged.enabled),
        updated_at: new Date().toISOString(),
      })
      .eq("learner_id", learnerId);

    if (error) {
      console.error("[Push] Preference update failed:", error.message);
      throw new Error("CrediQ could not save your notification preferences. Please try again.");
    }
  }

  saveLocalNotificationPrefs(merged);
  return merged;
}

export function formatWatHour(hour) {
  const h = Number(hour) || 19;
  if (h === 12) return "12:00 PM";
  if (h > 12) return `${h - 12}:00 PM`;
  return `${h}:00 AM`;
}
