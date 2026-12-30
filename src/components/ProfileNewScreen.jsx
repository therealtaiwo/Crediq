import React, { useMemo, useState } from "react";
import {
  GoldStarIcon,
  ArrowRightBoldIcon,
  QMascotImage,
  BrandScholarAvatar,
  BrandUniversityIcon,
  BrandSlidersIcon,
  BrandCalendarIcon,
  BrandSparkIcon,
  BrandShieldCheckIcon,
  BrandSpeakerIcon,
  BrandClockIcon,
  BrandStreakFlameIcon,
} from "./CrediQIcons";
import { getUniqueConfiguredSubjects } from "../services/nbsEngine";
import {
  readNotificationPrefs,
  enableStudyNotifications,
  updateStudyNotificationPrefs,
  formatWatHour,
} from "../services/pushNotifications";

// ─── CURATED NIGERIAN UNIVERSITY ADMISSION & CUT-OFF DATABASE ────────────────
const NIGERIAN_UNIVERSITIES_GUIDANCE = [
  {
    shortName: "UNILAG",
    fullName: "University of Lagos (Akoka)",
    location: "Lagos · Federal",
    acceptsJUPEB: true,
    topCourses: [
      { course: "Medicine & Surgery", utme: "290+", jupeb: "14 – 15 pts", subjects: "English, Biology, Chemistry, Physics" },
      { course: "Computer Science", utme: "270+", jupeb: "13 pts", subjects: "English, Math, Physics, Chemistry" },
      { course: "Law", utme: "275+", jupeb: "13 – 14 pts", subjects: "English, Literature, Government, CRS/IRS" },
      { course: "Accounting / Economics", utme: "255+", jupeb: "12 pts", subjects: "English, Math, Economics, Accounting/Gov" },
    ],
  },
  {
    shortName: "UI",
    fullName: "University of Ibadan",
    location: "Ibadan · Federal",
    acceptsJUPEB: false,
    jupebNote: "UI primarily admits Direct Entry via Cambridge A-Level / IJMB / ND; UTME is the primary route.",
    topCourses: [
      { course: "Medicine & Surgery", utme: "295+", jupeb: "UTME Route", subjects: "English, Biology, Chemistry, Physics" },
      { course: "Pharmacy", utme: "275+", jupeb: "UTME Route", subjects: "English, Biology, Chemistry, Physics" },
      { course: "Law", utme: "280+", jupeb: "UTME Route", subjects: "English, Literature, Government, CRS" },
    ],
  },
  {
    shortName: "OAU",
    fullName: "Obafemi Awolowo University",
    location: "Ile-Ife · Federal",
    acceptsJUPEB: true,
    topCourses: [
      { course: "Medicine & Surgery", utme: "285+", jupeb: "14 pts", subjects: "English, Biology, Chemistry, Physics" },
      { course: "Engineering (All)", utme: "260+", jupeb: "12 – 13 pts", subjects: "English, Math, Physics, Chemistry" },
      { course: "Law", utme: "270+", jupeb: "13 pts", subjects: "English, Literature, Government, CRS" },
    ],
  },
  {
    shortName: "UNILORIN",
    fullName: "University of Ilorin",
    location: "Ilorin · Federal",
    acceptsJUPEB: true,
    topCourses: [
      { course: "Medicine & Surgery", utme: "275+", jupeb: "13 – 14 pts", subjects: "English, Biology, Chemistry, Physics" },
      { course: "Computer Science", utme: "245+", jupeb: "11 – 12 pts", subjects: "English, Math, Physics, Chemistry" },
      { course: "Business / Accounting", utme: "235+", jupeb: "10 – 11 pts", subjects: "English, Math, Economics, Accounting" },
    ],
  },
  {
    shortName: "UNIBEN",
    fullName: "University of Benin",
    location: "Benin City · Federal",
    acceptsJUPEB: true,
    topCourses: [
      { course: "Medicine & Dentistry", utme: "280+", jupeb: "13 – 14 pts", subjects: "English, Biology, Chemistry, Physics" },
      { course: "Mechanical / Electrical Eng.", utme: "250+", jupeb: "11 – 12 pts", subjects: "English, Math, Physics, Chemistry" },
    ],
  },
  {
    shortName: "UNN",
    fullName: "University of Nigeria, Nsukka",
    location: "Nsukka · Federal",
    acceptsJUPEB: true,
    topCourses: [
      { course: "Medicine & Surgery", utme: "285+", jupeb: "14 pts", subjects: "English, Biology, Chemistry, Physics" },
      { course: "Law", utme: "270+", jupeb: "13 pts", subjects: "English, Literature, Government, CRS" },
    ],
  },
  {
    shortName: "LASU",
    fullName: "Lagos State University",
    location: "Ojo, Lagos · State",
    acceptsJUPEB: true,
    topCourses: [
      { course: "Medicine & Surgery", utme: "270+", jupeb: "13 pts", subjects: "English, Biology, Chemistry, Physics" },
      { course: "Law", utme: "260+", jupeb: "12 pts", subjects: "English, Literature, Government, CRS" },
      { course: "Mass Communication", utme: "235+", jupeb: "10 pts", subjects: "English, Literature, Government, CRS/Econ" },
    ],
  },
  {
    shortName: "FUNAAB",
    fullName: "Federal University of Agriculture, Abeokuta",
    location: "Abeokuta · Federal",
    acceptsJUPEB: true,
    topCourses: [
      { course: "Computer Science", utme: "245+", jupeb: "11 pts", subjects: "English, Math, Physics, Chemistry" },
      { course: "Veterinary Medicine", utme: "250+", jupeb: "12 pts", subjects: "English, Biology, Chemistry, Physics" },
    ],
  },
];

// Clean iOS / Linear Style Sliding Switch
function BrandToggleSwitch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      style={{
        width: "50px",
        height: "28px",
        borderRadius: "999px",
        background: checked ? "#16684A" : "#D5DDD8",
        border: "none",
        padding: "3px",
        cursor: "pointer",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: checked ? "flex-end" : "flex-start",
        transition: "background 180ms ease",
        flexShrink: 0,
      }}
    >
      <span
        style={{
          width: "22px",
          height: "22px",
          borderRadius: "50%",
          background: "#FFFFFF",
          boxShadow: "0 1px 4px rgba(0,0,0,0.18)",
          display: "block",
        }}
      />
    </button>
  );
}

// ─── PROFILE SCREEN (Human Scholar Avatar, Clean Pass Placement, Brand Icons & Refined Settings) ─
export default function ProfileNewScreen({
  user,
  streak = { count: 0, studiedToday: false },
  onEditExamSetup,
  onPreviewWelcome,
  onSignIn,
  onLogout,
  onEditProfile,
  onOpenTimetable,
  onUpgradePremium,
  onManualVerifyPayment,
  onSwitchTrack,
  onToggleDevTier,
  themeMode = "light",
  onChangeThemeMode,
}) {
  // Inner Sub-Views: "main" | "pass" | "guidance" | "settings" | "integrity"
  const [subView, setSubView] = useState("main");
  const [uniSearch, setUniSearch] = useState("");
  const [selectedPlan, setSelectedPlan] = useState(() => {
    const tracks = user?.examTracks || [];
    return tracks.length > 1 || user?.preparationMode === "BOTH" ? "combo" : "single";
  });
  const [selectedTier, setSelectedTier] = useState("pro"); // standard | pro

  // Persistent Settings state
  const [voiceSpeed, setVoiceSpeed] = useState(() => {
    try {
      return Number(localStorage.getItem("cq_voice_rate")) || 1.0;
    } catch {
      return 1.0;
    }
  });
  const [reminderSlot, setReminderSlot] = useState(() => {
    try {
      return localStorage.getItem("cq_reminder_slot") || "20:00";
    } catch {
      return "20:00";
    }
  });
  const [soundEffects, setSoundEffects] = useState(() => {
    try {
      return localStorage.getItem("cq_sound_fx") !== "0";
    } catch {
      return true;
    }
  });
  const [tipsResetDone, setTipsResetDone] = useState(false);
  const [pushPrefs, setPushPrefs] = useState(() => readNotificationPrefs());
  const [pushStatusMsg, setPushStatusMsg] = useState("");
  const [pushBusy, setPushBusy] = useState(false);

  const handleTogglePush = async (nextEnabled) => {
    setPushStatusMsg("");
    if (!nextEnabled) {
      try {
        const updated = await updateStudyNotificationPrefs(user?.uid, { enabled: false });
        setPushPrefs(updated);
        setPushStatusMsg("Study reminders paused.");
      } catch (err) {
        setPushStatusMsg(err?.message || "Could not pause reminders. Please try again.");
      }
      return;
    }
    setPushBusy(true);
    try {
      const res = await enableStudyNotifications(user?.uid, pushPrefs);
      if (res.ok) {
        setPushPrefs(res.prefs);
        setPushStatusMsg(`Active — this device is registered. Q will check in around ${formatWatHour(res.prefs.studyHourWat)} WAT when a useful reminder is due.`);
      } else {
        setPushStatusMsg(res.message || "Could not enable reminders.");
      }
    } catch (err) {
      setPushStatusMsg(err?.message || "Could not enable reminders. Please try again.");
    } finally {
      setPushBusy(false);
    }
  };

  const handleUpdatePushField = async (patch) => {
    try {
      const updated = await updateStudyNotificationPrefs(user?.uid, patch);
      setPushPrefs(updated);
      setPushStatusMsg("Notification preferences saved.");
    } catch (err) {
      setPushStatusMsg(err?.message || "Could not save notification preferences.");
    }
  };

  const isGuest = Boolean(user?.isGuest || !user?.email);
  const activeTrack = user?.examTrack || "JAMB";
  const configuredTracks = user?.examTracks || [activeTrack];
  const isDualPrep = configuredTracks.length > 1 || user?.preparationMode === "BOTH";
  const uniqueSubjects = useMemo(() => getUniqueConfiguredSubjects(user), [user]);

  const jambSubjects = user?.subjectsByTrack?.JAMB || [];
  const jupebSubjects = user?.subjectsByTrack?.JUPEB || [];

  const passDaysRemaining = useMemo(() => {
    if (!user?.isPremium) return 0;
    if (!user?.premiumExpiry) return 30;
    const diff = Math.ceil((new Date(user.premiumExpiry).getTime() - Date.now()) / 86400000);
    return Math.max(1, diff);
  }, [user?.isPremium, user?.premiumExpiry]);

  const pendingPaystackRef = useMemo(() => {
    try {
      return localStorage.getItem("cq_pending_ref") || "";
    } catch {
      return "";
    }
  }, []);

  // ── SUB-VIEW 1: ADMISSION GUIDANCE ────────────────────────────────────────
  if (subView === "guidance") {
    const filteredUnis = NIGERIAN_UNIVERSITIES_GUIDANCE.filter((u) => {
      if (!uniSearch.trim()) return true;
      const q = uniSearch.toLowerCase();
      return (
        u.shortName.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        u.location.toLowerCase().includes(q) ||
        u.topCourses.some((c) => c.course.toLowerCase().includes(q))
      );
    });

    return (
      <div className="cq-page-shell">
        <div className="cq-container" style={{ paddingTop: "16px" }}>
          <button
            type="button"
            onClick={() => setSubView("main")}
            style={{
              background: "none",
              border: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              color: "#0B4644",
              fontSize: "15px",
              fontWeight: 700,
              cursor: "pointer",
              padding: "6px 0",
              marginBottom: "14px",
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path
                d="M15 6L9 12L15 18"
                stroke="#0B4644"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Profile</span>
          </button>

          <h1
            style={{
              fontSize: "30px",
              fontWeight: 800,
              color: "#0B4644",
              lineHeight: 1.12,
              marginBottom: "8px",
            }}
          >
            Admission Guidance<span className="cq-gold-dot">.</span>
          </h1>
          <p
            style={{
              fontSize: "15px",
              color: "#56645E",
              lineHeight: 1.45,
              marginBottom: "18px",
            }}
          >
            Compare UTME score targets, JUPEB Direct Entry points, and required subject combinations across Nigerian universities.
          </p>

          <input
            type="text"
            value={uniSearch}
            onChange={(e) => setUniSearch(e.target.value)}
            placeholder="Search university or course (e.g. UNILAG, Medicine, Law)..."
            style={{
              width: "100%",
              height: "50px",
              borderRadius: "16px",
              border: "1px solid #E4E8E3",
              background: "#FFFFFF",
              padding: "0 16px",
              fontSize: "15px",
              color: "#0B4644",
              outline: "none",
              marginBottom: "18px",
            }}
          />

          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {filteredUnis.map((uni) => (
              <div
                key={uni.shortName}
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E4E8E3",
                  borderRadius: "22px",
                  padding: "18px",
                  boxShadow: "var(--cq-shadow-card)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: "10px",
                    marginBottom: "12px",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "2px" }}>
                      <span
                        style={{
                          fontSize: "20px",
                          fontWeight: 800,
                          color: "#0B4644",
                        }}
                      >
                        {uni.shortName}
                      </span>
                      <span
                        style={{
                          background: uni.acceptsJUPEB ? "#E6F4EC" : "#FDF3D7",
                          color: uni.acceptsJUPEB ? "#16684A" : "#8C5800",
                          borderRadius: "999px",
                          padding: "2px 10px",
                          fontSize: "11px",
                          fontWeight: 800,
                        }}
                      >
                        {uni.acceptsJUPEB ? "Accepts JUPEB + UTME" : "UTME Primary"}
                      </span>
                    </div>
                    <div style={{ fontSize: "14px", fontWeight: 600, color: "#0B4644" }}>
                      {uni.fullName}
                    </div>
                    <div style={{ fontSize: "12.5px", color: "#56645E" }}>{uni.location}</div>
                  </div>
                </div>

                {uni.jupebNote && (
                  <div
                    style={{
                      background: "#FDF3D7",
                      borderRadius: "12px",
                      padding: "9px 12px",
                      fontSize: "12.5px",
                      color: "#0B4644",
                      marginBottom: "10px",
                      fontWeight: 600,
                    }}
                  >
                    {uni.jupebNote}
                  </div>
                )}

                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {uni.topCourses.map((c) => (
                    <div
                      key={c.course}
                      style={{
                        background: "#FAFBF9",
                        border: "1px solid #ECEEEB",
                        borderRadius: "14px",
                        padding: "11px 13px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: "6px",
                          marginBottom: "4px",
                        }}
                      >
                        <span style={{ fontSize: "14.5px", fontWeight: 800, color: "#0B4644" }}>
                          {c.course}
                        </span>
                        <div style={{ display: "flex", gap: "6px" }}>
                          <span
                            style={{
                              background: "#FDF3D7",
                              color: "#0B4644",
                              borderRadius: "8px",
                              padding: "2px 8px",
                              fontSize: "11.5px",
                              fontWeight: 800,
                            }}
                          >
                            UTME: {c.utme}
                          </span>
                          <span
                            style={{
                              background: "#E8EFEA",
                              color: "#0B4644",
                              borderRadius: "8px",
                              padding: "2px 8px",
                              fontSize: "11.5px",
                              fontWeight: 800,
                            }}
                          >
                            JUPEB: {c.jupeb}
                          </span>
                        </div>
                      </div>
                      <div style={{ fontSize: "12.5px", color: "#56645E" }}>
                        Subjects: <strong style={{ color: "#0B4644" }}>{c.subjects}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── SUB-VIEW 2: INTENTIONAL UNIFIED SETTINGS (Clean Grouped Architecture, Zero Emojis) ─
  if (subView === "settings") {
    const handleSaveVoiceSpeed = (spd) => {
      setVoiceSpeed(spd);
      try {
        localStorage.setItem("cq_voice_rate", String(spd));
      } catch {}
    };

    const handleSaveReminderSlot = (slot) => {
      setReminderSlot(slot);
      try {
        localStorage.setItem("cq_reminder_slot", slot);
      } catch {}
    };

    const handleToggleSound = () => {
      const next = !soundEffects;
      setSoundEffects(next);
      try {
        localStorage.setItem("cq_sound_fx", next ? "1" : "0");
      } catch {}
    };

    const handleResetQCoachTips = () => {
      try {
        ["home", "study", "tests", "progress"].forEach((s) => {
          localStorage.removeItem(`cq_qtour_seen_${s}_v3`);
          localStorage.removeItem(`cq_qcoach_seen_${s}_v2`);
        });
        setTipsResetDone(true);
      } catch {}
    };

    return (
      <div className="cq-page-shell">
        <div className="cq-container" style={{ paddingTop: "16px" }}>
          <button
            type="button"
            onClick={() => setSubView("main")}
            style={{
              background: "none",
              border: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              color: "#0B4644",
              fontSize: "15px",
              fontWeight: 700,
              cursor: "pointer",
              padding: "6px 0",
              marginBottom: "14px",
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path
                d="M15 6L9 12L15 18"
                stroke="#0B4644"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Profile</span>
          </button>

          <h1
            style={{
              fontSize: "32px",
              fontWeight: 800,
              color: "#0B4644",
              marginBottom: "6px",
              letterSpacing: "-0.02em",
            }}
          >
            Settings<span className="cq-gold-dot">.</span>
          </h1>
          <p style={{ fontSize: "15px", color: "#56645E", marginBottom: "24px" }}>
            Audio, study reminders, and interface preferences.
          </p>

          {/* GROUP 1: STUDY & AUDIO */}
          <div
            style={{
              fontSize: "12px",
              fontWeight: 800,
              color: "#56645E",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              marginBottom: "8px",
              paddingLeft: "4px",
            }}
          >
            Study & Audio
          </div>

          <section
            style={{
              background: "#FFFFFF",
              border: "1px solid #E4E8E3",
              borderRadius: "22px",
              padding: "6px 18px",
              marginBottom: "24px",
              boxShadow: "var(--cq-shadow-card)",
            }}
          >
            {/* Row 1: Voice Speed */}
            <div style={{ padding: "14px 0", borderBottom: "1px solid #ECEEEB" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  marginBottom: "12px",
                }}
              >
                <span
                  style={{
                    width: "34px",
                    height: "34px",
                    borderRadius: "10px",
                    background: "#EDF3EF",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <BrandSpeakerIcon size={17} color="#0B4644" />
                </span>
                <div>
                  <div style={{ fontSize: "15.5px", fontWeight: 700, color: "#0B4644" }}>
                    Voice Reading Speed
                  </div>
                  <div style={{ fontSize: "12.5px", color: "#56645E" }}>
                    Pace when listening to lessons in Study
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr 1fr",
                  background: "#F4F6F3",
                  borderRadius: "12px",
                  padding: "4px",
                }}
              >
                {[
                  { val: 0.9, label: "0.9x Calm" },
                  { val: 1.0, label: "1.0x Normal" },
                  { val: 1.2, label: "1.2x Fast" },
                ].map((opt) => {
                  const on = voiceSpeed === opt.val;
                  return (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => handleSaveVoiceSpeed(opt.val)}
                      style={{
                        height: "36px",
                        borderRadius: "9px",
                        border: "none",
                        background: on ? "#FFFFFF" : "transparent",
                        color: on ? "#0B4644" : "#56645E",
                        boxShadow: on ? "0 2px 6px rgba(11,70,68,0.08)" : "none",
                        fontSize: "13px",
                        fontWeight: on ? 800 : 600,
                        cursor: "pointer",
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 2: Daily Study Reminder */}
            <div style={{ padding: "14px 0" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  marginBottom: "12px",
                }}
              >
                <span
                  style={{
                    width: "34px",
                    height: "34px",
                    borderRadius: "10px",
                    background: "#EDF3EF",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <BrandClockIcon size={17} color="#0B4644" />
                </span>
                <div>
                  <div style={{ fontSize: "15.5px", fontWeight: 700, color: "#0B4644" }}>
                    Daily Study Reminder
                  </div>
                  <div style={{ fontSize: "12.5px", color: "#56645E" }}>
                    Preferred time for Q’s daily streak check-in
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr 1fr",
                  background: "#F4F6F3",
                  borderRadius: "12px",
                  padding: "4px",
                }}
              >
                {[
                  { slot: "07:00", label: "7:00 AM" },
                  { slot: "16:00", label: "4:00 PM" },
                  { slot: "20:00", label: "8:00 PM" },
                ].map((opt) => {
                  const on = reminderSlot === opt.slot;
                  return (
                    <button
                      key={opt.slot}
                      type="button"
                      onClick={() => handleSaveReminderSlot(opt.slot)}
                      style={{
                        height: "36px",
                        borderRadius: "9px",
                        border: "none",
                        background: on ? "#FFFFFF" : "transparent",
                        color: on ? "#0B4644" : "#56645E",
                        boxShadow: on ? "0 2px 6px rgba(11,70,68,0.08)" : "none",
                        fontSize: "13px",
                        fontWeight: on ? 800 : 600,
                        cursor: "pointer",
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* GROUP 2: INTERFACE & GUIDANCE */}
          <div
            style={{
              fontSize: "12px",
              fontWeight: 800,
              color: "#56645E",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              marginBottom: "8px",
              paddingLeft: "4px",
            }}
          >
            Interface & Guidance
          </div>

          <section
            style={{
              background: "#FFFFFF",
              border: "1px solid #E4E8E3",
              borderRadius: "22px",
              padding: "4px 18px",
              boxShadow: "var(--cq-shadow-card)",
            }}
          >
            {/* Motion Feedback Toggle */}
            {/* TWA / PWA Smart Study Reminders */}
            <div
              style={{
                padding: "16px 0",
                borderBottom: "1px solid #ECEEEB",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "14px",
                }}
              >
                <div>
                  <div style={{ fontSize: "15.5px", fontWeight: 700, color: "#0B4644" }}>
                    Daily Q Study Reminders
                  </div>
                  <div style={{ fontSize: "13px", color: "#56645E" }}>
                    Max 1 nudge/day + 9 PM streak-saver · Quiet 10 PM–6 AM WAT
                  </div>
                </div>
                <BrandToggleSwitch
                  checked={Boolean(pushPrefs.enabled)}
                  onChange={handleTogglePush}
                  label="Toggle daily Q study reminders"
                />
              </div>

              {pushPrefs.enabled && (
                <div style={{ marginTop: "14px", display: "grid", gap: "10px" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#56645E", marginBottom: "6px" }}>
                      Preferred Study Time (WAT)
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                      {[6, 16, 19, 20, 21].map((hr) => {
                        const active = Number(pushPrefs.studyHourWat) === hr;
                        return (
                          <button
                            key={hr}
                            type="button"
                            disabled={pushBusy}
                            onClick={() => handleUpdatePushField({ studyHourWat: hr })}
                            style={{
                              padding: "6px 11px",
                              borderRadius: "999px",
                              fontSize: "12px",
                              fontWeight: 700,
                              cursor: "pointer",
                              border: active ? "1.5px solid #FAB008" : "1px solid #DCE3DD",
                              background: active ? "#FAB008" : "#F4F6F3",
                              color: "#0B4644",
                            }}
                          >
                            {formatWatHour(hr)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", fontSize: "12.5px", color: "#56645E" }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={Boolean(pushPrefs.streakSaver)}
                        onChange={(e) => handleUpdatePushField({ streakSaver: e.target.checked })}
                      />
                      9 PM Streak-Saver
                    </label>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={Boolean(pushPrefs.weakTopicRematch)}
                        onChange={(e) => handleUpdatePushField({ weakTopicRematch: e.target.checked })}
                      />
                      48h Weak-Topic Rematch
                    </label>
                  </div>
                </div>
              )}

              {pushStatusMsg && (
                <div style={{ marginTop: "8px", fontSize: "12.5px", fontWeight: 600, color: "#16684A" }}>
                  {pushStatusMsg}
                </div>
              )}
            </div>

            {/* Answer Motion Cues */}
            <div
              style={{
                padding: "16px 0",
                borderBottom: "1px solid #ECEEEB",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "14px",
              }}
            >
              <div>
                <div style={{ fontSize: "15.5px", fontWeight: 700, color: "#0B4644" }}>
                  Answer Motion Cues
                </div>
                <div style={{ fontSize: "13px", color: "#56645E" }}>
                  Subtle bounce feedback when selecting answers
                </div>
              </div>
              <BrandToggleSwitch
                checked={soundEffects}
                onChange={handleToggleSound}
                label="Toggle answer motion cues"
              />
            </div>

            {/* Replay Spotlight Tour */}
            <div
              style={{
                padding: "16px 0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "14px",
              }}
            >
              <div>
                <div style={{ fontSize: "15.5px", fontWeight: 700, color: "#0B4644" }}>
                  Interactive Screen Walkthroughs
                </div>
                <div style={{ fontSize: "13px", color: "#56645E" }}>
                  Replay Q’s spotlight tour across Home, Study, Tests & Progress
                </div>
              </div>
              <button
                type="button"
                onClick={handleResetQCoachTips}
                style={{
                  background: tipsResetDone ? "#E6F4EC" : "#F4F6F3",
                  border: tipsResetDone ? "1px solid #A7D7B9" : "1px solid #DCE3DD",
                  color: tipsResetDone ? "#16684A" : "#0B4644",
                  borderRadius: "11px",
                  padding: "8px 14px",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {tipsResetDone ? "Ready ✓" : "Replay"}
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ── SUB-VIEW 3: TERMS, PRIVACY & ACADEMIC INTEGRITY ───────────────────────
  if (subView === "integrity") {
    return (
      <div className="cq-page-shell">
        <div className="cq-container" style={{ paddingTop: "16px" }}>
          <button
            type="button"
            onClick={() => setSubView("main")}
            style={{
              background: "none",
              border: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              color: "#0B4644",
              fontSize: "15px",
              fontWeight: 700,
              cursor: "pointer",
              padding: "6px 0",
              marginBottom: "14px",
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path
                d="M15 6L9 12L15 18"
                stroke="#0B4644"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Profile</span>
          </button>

          <h1
            style={{
              fontSize: "28px",
              fontWeight: 800,
              color: "#0B4644",
              lineHeight: 1.15,
              marginBottom: "16px",
            }}
          >
            Academic Integrity & Terms<span className="cq-gold-dot">.</span>
          </h1>

          {/* Zero Examination Malpractice Pledge Card */}
          <div
            style={{
              background: "#0B4644",
              borderRadius: "24px",
              padding: "22px 20px",
              color: "#FFFFFF",
              marginBottom: "18px",
              boxShadow: "var(--cq-shadow-hero)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px" }}>
              <span
                style={{
                  width: "44px",
                  height: "44px",
                  borderRadius: "14px",
                  background: "rgba(250, 176, 8, 0.16)",
                  border: "1px solid rgba(250, 176, 8, 0.4)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <BrandShieldCheckIcon size={24} color="#FAB008" />
              </span>
              <div>
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: 800,
                    color: "#FAB008",
                    letterSpacing: "0.07em",
                    textTransform: "uppercase",
                  }}
                >
                  OUR ACADEMIC PLEDGE
                </div>
                <h2
                  style={{
                    fontSize: "20px",
                    fontWeight: 800,
                    color: "#FFFFFF",
                    lineHeight: 1.18,
                  }}
                >
                  Zero Examination Malpractice
                </h2>
              </div>
            </div>

            <p
              style={{
                fontSize: "14.5px",
                color: "rgba(255, 252, 243, 0.9)",
                lineHeight: 1.5,
                marginBottom: "12px",
              }}
            >
              CrediQ is built to make Nigerian students genuinely confident and capable. We strictly oppose examination malpractice, leaked papers, live exam-hall assistance, or academic dishonesty of any kind.
            </p>
            <div
              style={{
                background: "rgba(255, 252, 243, 0.1)",
                borderRadius: "14px",
                padding: "12px 14px",
                fontSize: "13px",
                color: "#FFFCF3",
                lineHeight: 1.45,
              }}
            >
              Every question and lesson on CrediQ comes from historical past papers and official syllabus curricula for honest preparation ahead of exam day.
            </div>
          </div>

          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E4E8E3",
              borderRadius: "20px",
              padding: "20px",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            <div>
              <h3 style={{ fontSize: "16.5px", fontWeight: 800, color: "#0B4644", marginBottom: "4px" }}>
                1. Data Privacy & Exam Separation
              </h3>
              <p style={{ fontSize: "13.5px", color: "#56645E", lineHeight: 1.48 }}>
                Your JAMB and JUPEB learning paths, session histories, and scores are stored securely and kept strictly separate under your single account.
              </p>
            </div>

            <div>
              <h3 style={{ fontSize: "16.5px", fontWeight: 800, color: "#0B4644", marginBottom: "4px" }}>
                2. Monthly Student Pass
              </h3>
              <p style={{ fontSize: "13.5px", color: "#56645E", lineHeight: 1.48 }}>
                CrediQ Pass (JAMB ₦2,500 until JAMB exam day or ₦1,000/30 days · JUPEB ₦1,000/30 days · Dual ₦3,500 until JAMB exam day or ₦1,500/30 days) gives you full access via Paystack with zero automatic recurring debit.
              </p>
            </div>

            <div
              style={{
                display: "flex",
                gap: "14px",
                paddingTop: "10px",
                borderTop: "1px solid #ECEEEB",
              }}
            >
              <a
                href="/terms.html"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontSize: "13.5px",
                  fontWeight: 800,
                  color: "#16684A",
                  textDecoration: "none",
                }}
              >
                Terms of Service ↗
              </a>
              <span style={{ color: "#D5E0D7" }}>·</span>
              <a
                href="/privacy.html"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontSize: "13.5px",
                  fontWeight: 800,
                  color: "#16684A",
                  textDecoration: "none",
                }}
              >
                Privacy Policy ↗
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── SUB-VIEW 4: CREDIQ PASS (2027 Pricing: JAMB ₦2,500/₦1,000 · JUPEB ₦1,000 · Dual ₦3,500/₦1,500) ──
  if (subView === "pass") {
    const allPassOptions = [
      { id: "jamb_season", label: "JAMB · Until Exam Day", price: 2500, suffix: "one-time", sub: "Access until JAMB exam day", purpose: "premium_jamb_season", track: "JAMB", scope: "Full JAMB UTME access across all 4 subjects until JAMB exam day" },
      { id: "jamb_monthly", label: "JAMB · Monthly", price: 1000, suffix: "/ 30 days", sub: "Flexible · No auto-debit", purpose: "premium_jamb_monthly", track: "JAMB", scope: "30 days full JAMB UTME access across all 4 subjects" },
      { id: "jupeb_monthly", label: "JUPEB · Monthly", price: 1000, suffix: "/ 30 days", sub: "All 11 subjects + Theory", purpose: "premium_jupeb_monthly", track: "JUPEB", scope: "Full JUPEB OBJ + AI-graded Written Theory access" },
      { id: "dual_season", label: "Both · Until JAMB Exam Day", price: 3500, suffix: "one-time", sub: "JAMB + JUPEB access until JAMB exam day", purpose: "premium_dual_season", track: "JUPEB", scope: "Full access to both JAMB UTME & JUPEB until JAMB exam day" },
      { id: "dual_monthly", label: "Both · Monthly", price: 1500, suffix: "/ 30 days", sub: "JAMB + JUPEB · 30 days", purpose: "premium_dual_monthly", track: "JUPEB", scope: "30 days full access to both JAMB UTME & JUPEB" },
    ];
    // Only show plans relevant to the student's configured exam track.
    const passOptions = isDualPrep
      ? allPassOptions.filter((option) => option.id.startsWith("dual_"))
      : activeTrack === "JUPEB"
      ? allPassOptions.filter((option) => option.id === "jupeb_monthly")
      : allPassOptions.filter((option) => option.id.startsWith("jamb_"));
    const defaultOptId =
      passOptions.some((option) => option.id === selectedPlan)
        ? selectedPlan
        : isDualPrep
        ? "dual_season"
        : activeTrack === "JUPEB"
        ? "jupeb_monthly"
        : "jamb_season";
    const activeOpt = passOptions.find((o) => o.id === defaultOptId) || passOptions[0];
    const priceNaira = activeOpt.price;
    const activeKobo = priceNaira * 100;
    const activePurpose = activeOpt.purpose;

    const passFeatures = [
      activeOpt.scope,
      "Never get stuck on 'Wrong — Answer B' — Q explains every missed question simply",
      "Short visual lessons & timed mocks — built for when textbooks feel too long",
      "Unlimited weak-topic drills & JUPEB written theory marking",
    ];

    return (
      <div className="cq-page-shell">
        <div className="cq-container" style={{ paddingTop: "16px" }}>
          <button
            type="button"
            onClick={() => setSubView("main")}
            style={{
              background: "none",
              border: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              color: "#0B4644",
              fontSize: "15px",
              fontWeight: 700,
              cursor: "pointer",
              padding: "6px 0",
              marginBottom: "12px",
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path
                d="M15 6L9 12L15 18"
                stroke="#0B4644"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Profile</span>
          </button>

          <div
            style={{
              background: "#0B4644",
              borderRadius: "24px",
              padding: "22px 20px",
              color: "#FFFFFF",
              marginBottom: "18px",
              boxShadow: "var(--cq-shadow-hero)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "14px", marginBottom: "10px" }}>
              <div style={{ width: "68px", height: "68px", flexShrink: 0 }}>
                <QMascotImage
                  pose="celebration"
                  size={256}
                  alt="CrediQ Pass"
                  style={{ width: "100%", height: "100%", objectFit: "contain" }}
                />
              </div>
              <div>
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: 800,
                    color: "#FAB008",
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                  }}
                >
                  CREDIQ PASS
                </div>
                <h1
                  style={{
                    fontSize: "26px",
                    fontWeight: 800,
                    color: "#FFFFFF",
                    lineHeight: 1.12,
                  }}
                >
                  One simple plan<span className="cq-gold-dot">.</span>
                </h1>
              </div>
            </div>
            <p
              style={{
                fontSize: "14px",
                color: "rgba(255, 252, 243, 0.86)",
                lineHeight: 1.45,
                margin: 0,
              }}
            >
              Know your real score before exam day — full study notes, Q explanations, and theory marking with zero automatic renewal.
            </p>
          </div>

          {/* 2027 Exam & Billing Selector */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: passOptions.length === 1 ? "1fr" : "1fr 1fr",
              gap: "8px",
              marginBottom: "14px",
            }}
          >
            {passOptions.map((s) => {
              const on = activeOpt.id === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedPlan(s.id)}
                  style={{
                    border: on ? "2px solid #0B4644" : "1px solid #D8E2DC",
                    borderRadius: "14px",
                    padding: "10px 10px",
                    cursor: "pointer",
                    background: on ? "#FFFDF2" : "#FFFFFF",
                    color: "#0B4644",
                    boxShadow: on ? "0 4px 12px rgba(11,70,68,0.10)" : "none",
                    fontFamily: "'Onest', sans-serif",
                    textAlign: "left",
                  }}
                >
                  <div style={{ fontSize: "12.5px", fontWeight: 800 }}>{s.label}</div>
                  <div style={{ fontSize: "15px", fontWeight: 900, color: on ? "#16684A" : "#0B4644", marginTop: "2px" }}>
                    ₦{s.price.toLocaleString()}
                  </div>
                  <div style={{ fontSize: "10.5px", color: "#56645E", marginTop: "1px" }}>{s.sub}</div>
                </button>
              );
            })}
          </div>

          {/* Active Plan Summary Card */}
          <div
            style={{
              background: "#FFFDF6",
              border: "2.5px solid #FAB008",
              borderRadius: "22px",
              padding: "20px 18px",
              marginBottom: "16px",
              textAlign: "center",
            }}
          >
            <div
              style={{
                fontSize: "11px",
                fontWeight: 800,
                color: "#B88100",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                marginBottom: "4px",
              }}
            >
              CREDIQ PASS · {activeOpt.label.toUpperCase()}
            </div>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "center", gap: "4px" }}>
              <span style={{ fontSize: "38px", fontWeight: 900, color: "#0B4644", letterSpacing: "-0.03em" }}>
                ₦{priceNaira.toLocaleString()}
              </span>
              <span style={{ fontSize: "14px", color: "#56645E", fontWeight: 700 }}>{activeOpt.suffix}</span>
            </div>
            <div style={{ fontSize: "12.5px", color: "#16684A", marginTop: "4px", fontWeight: 700 }}>
              {activeOpt.sub} · Zero auto-debit
            </div>
          </div>

          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E4E8E3",
              borderRadius: "20px",
              padding: "18px",
              marginBottom: "16px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "11px" }}>
              {passFeatures.map((feat) => (
                <div
                  key={feat}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    fontSize: "14px",
                    color: "#0B4644",
                    fontWeight: 600,
                  }}
                >
                  <span
                    style={{
                      width: "20px",
                      height: "20px",
                      borderRadius: "50%",
                      background: "#E6F4EC",
                      color: "#16684A",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "12px",
                      fontWeight: 800,
                      flexShrink: 0,
                    }}
                  >
                    ✓
                  </span>
                  <span>{feat}</span>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isGuest && onSignIn) {
                onSignIn();
                return;
              }
              if (onUpgradePremium) {
                onUpgradePremium({
                  amountKobo: activeKobo,
                  purpose: activePurpose,
                  examTrack: activeOpt.track,
                });
              }
            }}
            style={{
              width: "100%",
              height: "56px",
              borderRadius: "16px",
              background: "#FAB008",
              color: "#0B4644",
              border: "2px solid #0B4644",
              fontSize: "16.5px",
              fontWeight: 800,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "10px",
              marginBottom: "8px",
            }}
          >
            <span>
              {isGuest
                ? `Sign in to continue (₦${priceNaira.toLocaleString()})`
                : `Unlock Now · ₦${priceNaira.toLocaleString()}`}
            </span>
            <ArrowRightBoldIcon size={19} />
          </button>

          <div style={{ textAlign: "center", fontSize: "11.5px", color: "#64748B", marginBottom: "12px" }}>
            Instant unlock · OPay, PalmPay, cards &amp; bank transfer · <a href="/terms" target="_blank" rel="noopener noreferrer" style={{ color: "#16684A", fontWeight: 700 }}>Terms</a>
          </div>

          {pendingPaystackRef && onManualVerifyPayment && (
            <div
              style={{
                marginTop: "14px",
                padding: "16px",
                borderRadius: "14px",
                border: "1px solid #D8E4D9",
                background: "#F5F8F3",
                textAlign: "left",
              }}
            >
              <div style={{ color: "#0B4644", fontSize: "14px", fontWeight: 800, marginBottom: "5px" }}>
                Already paid but still locked?
              </div>
              <div style={{ color: "#53635A", fontSize: "12.5px", lineHeight: 1.5, marginBottom: "12px" }}>
                Check your payment again. If your access still hasn't appeared, contact our support team directly.
              </div>
              <button
                type="button"
                onClick={() => onManualVerifyPayment(pendingPaystackRef)}
                style={{
                  width: "100%",
                  minHeight: "46px",
                  borderRadius: "11px",
                  background: "#0B4644",
                  border: "1px solid #0B4644",
                  color: "#FFFCF3",
                  fontSize: "14px",
                  fontWeight: 800,
                  cursor: "pointer",
                  marginBottom: "10px",
                }}
              >
                Check my payment status
              </button>
              <a
                href="https://wa.me/2348028278538"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "block",
                  color: "#0B4644",
                  fontSize: "13px",
                  fontWeight: 800,
                  lineHeight: 1.5,
                  textDecoration: "none",
                  padding: "9px 0 2px",
                }}
              >
                WhatsApp support · +234 802 827 8538
              </a>
              <a
                href="tel:+2348028278538"
                style={{
                  display: "inline-block",
                  color: "#53635A",
                  fontSize: "12px",
                  fontWeight: 700,
                  paddingTop: "5px",
                  textDecoration: "underline",
                }}
              >
                Call support
              </a>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── MAIN PROFILE VIEW ─────────────────────────────────────────────────────
  // Ordered cleanly:
  // 1. Header
  // 2. Clean White Human Scholar Identity Card (NO Q mascot inside user avatar, simple metadata row)
  // 3. Your Preparation Setup Card
  // 4. Clean Understated CrediQ Pass Row (Positioned BELOW Preparation Setup as requested!)
  // 5. Hub Menu with Bespoke Brand SVG Icons (Zero Colored Emojis!)
  // 6. Sign Out

  return (
    <div className="cq-page-shell">
      <div className="cq-container">
        {/* 1. Header */}
        <header style={{ marginBottom: "16px" }}>
          <div className="cq-greeting-sub">Your account & setup,</div>
          <h1 className="cq-greeting-name">
            Profile<span className="cq-gold-dot">.</span>
          </h1>
        </header>

        {/* 2. Clean Human Scholar Identity Card */}
        <section
          style={{
            background: "#FFFFFF",
            border: "1px solid #E4E8E3",
            borderRadius: "24px",
            padding: "20px",
            marginBottom: "18px",
            boxShadow: "var(--cq-shadow-card)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
              marginBottom: "16px",
              minWidth: 0,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0, flex: 1 }}>
              {/* Custom CrediQ Human Scholar Avatar */}
              <BrandScholarAvatar name={user?.name || "Scholar"} size={54} />

              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: "20px",
                    fontWeight: 800,
                    color: "#083A38",
                    lineHeight: 1.15,
                    marginBottom: "3px",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {user?.name || "Scholar"}
                  
                </div>
                <div
                  style={{
                    fontSize: "12.5px",
                    color: "#5C5A54",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {isGuest ? "Unsaved guest profile" : user?.email}
                </div>
              </div>
            </div>

            {!isGuest && onEditProfile && (
              <button
                type="button"
                onClick={onEditProfile}
                style={{
                  background: "#FAF7F0",
                  border: "1px solid #ECE7DB",
                  borderRadius: "999px",
                  padding: "7px 14px",
                  fontSize: "13px",
                  fontWeight: 700,
                  color: "#083A38",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                Edit
              </button>
            )}
          </div>

          {/* Simple Minimal Summary Bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              paddingTop: "14px",
              borderTop: "1px solid #ECEEEB",
              fontSize: "13.5px",
              fontWeight: 600,
              color: "#56645E",
            }}
          >
            <span>
              <strong style={{ color: "#0B4644" }}>
                {isDualPrep ? "JAMB + JUPEB" : activeTrack}
              </strong>{" "}
              · {uniqueSubjects.length} subjects
            </span>

            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                color: "#0B4644",
                fontWeight: 700,
              }}
            >
              <BrandStreakFlameIcon size={15} />
              <span>
                {streak?.count || 0} day{streak?.count === 1 ? "" : "s"}
              </span>
            </span>
          </div>

          {isGuest && (
            <button
              type="button"
              onClick={onSignIn}
              style={{
                marginTop: "16px",
                width: "100%",
                height: "48px",
                borderRadius: "14px",
                background: "#0B4644",
                color: "#FFFFFF",
                border: "none",
                fontSize: "15px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Save your progress
            </button>
          )}
        </section>

        {/* 2B. Appearance Selector (Light · Dark · System) */}
        {onChangeThemeMode && (
          <section
            style={{
              background: "var(--cq-surface)",
              border: "1px solid var(--cq-border)",
              borderRadius: "22px",
              padding: "16px 18px",
              marginBottom: "18px",
              boxShadow: "var(--cq-shadow-card)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
              <div>
                <div style={{ fontSize: "15.5px", fontWeight: 800, color: "var(--cq-text)" }}>
                  Appearance
                </div>
                <div style={{ fontSize: "12.5px", color: "var(--cq-slate)", marginTop: "2px" }}>
                  Midnight Forest mode for late-night reading
                </div>
              </div>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: "6px",
                background: "var(--cq-surface-subtle)",
                padding: "4px",
                borderRadius: "14px",
              }}
            >
              {[
                { id: "light", label: "Light" },
                { id: "dark", label: "Dark" },
                { id: "system", label: "System" },
              ].map((opt) => {
                const active = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeThemeMode(opt.id)}
                    style={{
                      height: "38px",
                      borderRadius: "11px",
                      border: "none",
                      background: active ? "#0B4644" : "transparent",
                      color: active ? "#FAB008" : "var(--cq-slate)",
                      fontSize: "13.5px",
                      fontWeight: 800,
                      cursor: "pointer",
                      transition: "all 150ms ease",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 3. Examination Preparation Setup Card */}
        <section
          style={{
            background: "#FFFFFF",
            border: "1px solid #E4E8E3",
            borderRadius: "24px",
            padding: "20px",
            marginBottom: "18px",
            boxShadow: "var(--cq-shadow-card)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "14px",
            }}
          >
            <div>
              <div
                style={{
                  fontSize: "11.5px",
                  fontWeight: 800,
                  color: "#16684A",
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  marginBottom: "2px",
                }}
              >
                PREPARATION SETUP
              </div>
              <h2 style={{ fontSize: "20px", fontWeight: 800, color: "#0B4644" }}>
                {isDualPrep ? "JAMB + JUPEB" : activeTrack}
                
              </h2>
            </div>

            <button
              type="button"
              onClick={onEditExamSetup}
              style={{
                background: "#E8EFEA",
                border: "1px solid #D5E0D7",
                borderRadius: "999px",
                padding: "7px 15px",
                fontSize: "13px",
                fontWeight: 700,
                color: "#0B4644",
                cursor: "pointer",
              }}
            >
              Change setup
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "14px" }}>
            {jambSubjects.length > 0 && (
              <div
                style={{
                  background: "#FAFBF9",
                  border: "1px solid #ECEEEB",
                  borderRadius: "14px",
                  padding: "12px 14px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "3px",
                  }}
                >
                  <span style={{ fontSize: "14px", fontWeight: 800, color: "#0B4644" }}>
                    JAMB (UTME)
                  </span>
                  <span style={{ fontSize: "12px", fontWeight: 600, color: "#56645E" }}>
                    4 subjects
                  </span>
                </div>
                <div style={{ fontSize: "13.5px", color: "#56645E" }}>
                  {jambSubjects.join(" · ")}
                </div>
              </div>
            )}

            {jupebSubjects.length > 0 && (
              <div
                style={{
                  background: "#FAFBF9",
                  border: "1px solid #ECEEEB",
                  borderRadius: "14px",
                  padding: "12px 14px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "3px",
                  }}
                >
                  <span style={{ fontSize: "14px", fontWeight: 800, color: "#0B4644" }}>
                    JUPEB
                  </span>
                  <span style={{ fontSize: "12px", fontWeight: 600, color: "#56645E" }}>
                    3 subjects
                  </span>
                </div>
                <div style={{ fontSize: "13.5px", color: "#56645E" }}>
                  {jupebSubjects.join(" · ")}
                </div>
              </div>
            )}
          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            {isDualPrep ? (
              ["JAMB", "JUPEB"].map((tr) => {
                const isAct = activeTrack === tr;
                return (
                  <button
                    key={tr}
                    type="button"
                    onClick={() => onSwitchTrack && onSwitchTrack(tr)}
                    style={{
                      flex: 1,
                      height: "42px",
                      borderRadius: "12px",
                      border: isAct ? "2px solid #0B4644" : "1px solid #E4E8E3",
                      background: isAct ? "#0B4644" : "#FFFFFF",
                      color: isAct ? "#FFFFFF" : "#0B4644",
                      fontSize: "13.5px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {isAct ? `Active: ${tr} ✓` : `Switch to ${tr}`}
                  </button>
                );
              })
            ) : (
              <button
                type="button"
                onClick={onEditExamSetup}
                style={{
                  width: "100%",
                  height: "44px",
                  borderRadius: "12px",
                  border: "1.5px solid #16684A",
                  background: "#FFFFFF",
                  color: "#16684A",
                  fontSize: "14px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                + Add {activeTrack === "JAMB" ? "JUPEB" : "JAMB (UTME)"}
              </button>
            )}
          </div>
        </section>

        {/* 4. Distinctive, Refined CrediQ Pass Card — Placed BELOW Preparation Setup */}
        <section
          onClick={() => setSubView("pass")}
          style={{
            background: "#0B4644",
            borderRadius: "22px",
            padding: "18px 20px",
            marginBottom: "18px",
            color: "#FFFFFF",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "14px",
            cursor: "pointer",
            boxShadow: "0 8px 22px rgba(11, 70, 68, 0.12)",
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "11px",
                fontWeight: 800,
                color: "#FAB008",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                marginBottom: "4px",
              }}
            >
              <GoldStarIcon size={13} />
              <span>
                {user?.isPremium
                  ? `CREDIQ PASS ACTIVE · ${passDaysRemaining}D LEFT`
                  : "CREDIQ PASS"}
              </span>
            </div>
            <div
              style={{
                fontSize: "17px",
                fontWeight: 800,
                color: "#FFFFFF",
                lineHeight: 1.22,
                marginBottom: "3px",
              }}
            >
              {user?.isPremium
                ? "Unlimited access unlocked"
                : "Unlimited study notes & theory"}
            </div>
            <div style={{ fontSize: "13px", color: "rgba(255, 252, 243, 0.78)" }}>
              {user?.isPremium
                ? "Manage your monthly student pass"
                : isDualPrep
                ? "₦3,500 until JAMB exam day · or ₦1,500/mo"
                : "JAMB ₦2,500 · JUPEB ₦1,000/mo"}
            </div>
          </div>

          <span
            style={{
              background: "#FAB008",
              color: "#0B4644",
              borderRadius: "12px",
              padding: "9px 14px",
              fontSize: "13px",
              fontWeight: 800,
              flexShrink: 0,
              whiteSpace: "nowrap",
            }}
          >
            {user?.isPremium ? "Manage" : "Unlock"}
          </span>
        </section>

        {/* 4.5 Official CrediQ WhatsApp Student Community Card */}
        <a
          href="https://chat.whatsapp.com/EpM8Ia2CVkH3EHlFko62IE?s=cl&p=a&iam=2"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            background: "#FFFFFF",
            border: "1px solid #DCE5DF",
            borderRadius: "22px",
            padding: "16px 18px",
            marginBottom: "18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            textDecoration: "none",
            boxShadow: "var(--cq-shadow-card)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "13px", minWidth: 0 }}>
            <span
              style={{
                width: "42px",
                height: "42px",
                borderRadius: "13px",
                background: "#E6F4EC",
                border: "1px solid #C8DFD1",
                color: "#16684A",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M20.5 11.8a8.5 8.5 0 0 1-12.5 7.5L3.5 20.5l1.3-4.3A8.5 8.5 0 1 1 20.5 11.8Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M9.4 9.2c.2-.4.4-.4.7-.4h.5c.2 0 .4.1.5.4l.6 1.4c.1.2.1.4-.1.6l-.5.6c.4.7 1.1 1.4 1.9 1.8l.6-.6c.2-.2.4-.2.6-.1l1.4.7c.3.1.4.3.4.5v.5c0 .4-.4.9-1 1.1-.6.2-1.6.1-2.9-.5-1.5-.7-2.7-2-3.2-3.2-.4-.9-.5-1.9.5-2.8Z"
                  fill="currentColor"
                />
              </svg>
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: "15.5px", fontWeight: 800, color: "#0B4644", marginBottom: "2px" }}>
                WhatsApp Study Community
              </div>
              <div style={{ fontSize: "13px", color: "#56645E" }}>
                Join fellow JAMB &amp; JUPEB scholars for updates &amp; live tips
              </div>
            </div>
          </div>

          <span
            style={{
              background: "#E6F4EC",
              color: "#16684A",
              borderRadius: "999px",
              padding: "7px 13px",
              fontSize: "12.5px",
              fontWeight: 800,
              flexShrink: 0,
              whiteSpace: "nowrap",
            }}
          >
            Join ↗
          </span>
        </a>

        {/* 5. Hub Menu with Bespoke CrediQ Brand SVG Icons (Zero Colored Emojis!) */}
        <section
          style={{
            background: "#FFFFFF",
            border: "1px solid #E4E8E3",
            borderRadius: "24px",
            padding: "6px 18px",
            marginBottom: "22px",
            boxShadow: "var(--cq-shadow-card)",
          }}
        >
          {[
            {
              renderIcon: () => <BrandUniversityIcon size={20} color="#0B4644" />,
              label: "Admission Guidance",
              sub: "University cut-offs & subject combinations",
              onClick: () => setSubView("guidance"),
            },
            {
              renderIcon: () => <BrandSlidersIcon size={20} color="#0B4644" />,
              label: "Settings",
              sub: "Voice speed, daily reminders & walkthroughs",
              onClick: () => setSubView("settings"),
            },
            {
              renderIcon: () => <BrandSparkIcon size={20} color="#0B4644" />,
              label: "Replay Orientation",
              sub: "Preview Q’s welcome & animated exam briefs",
              onClick: onPreviewWelcome,
            },
            {
              renderIcon: () => <BrandShieldCheckIcon size={20} color="#0B4644" />,
              label: "Academic Integrity & Terms",
              sub: "Zero examination malpractice pledge & policies",
              onClick: () => setSubView("integrity"),
            },
          ]
            .filter((item) => Boolean(item.onClick))
            .map((item, idx, arr) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                style={{
                  width: "100%",
                  background: "none",
                  border: "none",
                  borderBottom: idx < arr.length - 1 ? "1px solid #ECEEEB" : "none",
                  padding: "15px 2px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "13px" }}>
                  <span
                    style={{
                      width: "40px",
                      height: "40px",
                      borderRadius: "12px",
                      background: "#EDF3EF",
                      border: "1px solid #DCE5DF",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    {item.renderIcon()}
                  </span>
                  <div>
                    <div
                      style={{
                        fontSize: "16px",
                        fontWeight: 700,
                        color: "#0B4644",
                        marginBottom: "2px",
                      }}
                    >
                      {item.label}
                    </div>
                    <div style={{ fontSize: "13px", color: "#56645E" }}>{item.sub}</div>
                  </div>
                </div>
                <ArrowRightBoldIcon size={18} />
              </button>
            ))}
        </section>

        {/* 5.5 Founder / Developer Tier Switcher (Pro <-> Free) */}
        {(user?.email === "taiwooloyedewrites@gmail.com" || user?.userRole === "founder") &&
          onToggleDevTier && (
            <section
              style={{
                background: "#FFFDF6",
                border: "1.5px solid #FAB008",
                borderRadius: "20px",
                padding: "16px 18px",
                marginBottom: "18px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: "11.5px",
                      fontWeight: 800,
                      color: "#D99B00",
                      letterSpacing: "0.07em",
                      textTransform: "uppercase",
                      marginBottom: "3px",
                    }}
                  >
                    Founder Testing Mode
                  </div>
                  <div style={{ fontSize: "15px", fontWeight: 800, color: "#0B4644" }}>
                    Current view: {user?.isPremium ? "Pro (CrediQ Pass)" : "Free Tier"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleDevTier(!user?.isPremium)}
                  style={{
                    padding: "9px 14px",
                    borderRadius: "12px",
                    border: "none",
                    background: "#0B4644",
                    color: "#FFFFFF",
                    fontSize: "13px",
                    fontWeight: 800,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  Switch to {user?.isPremium ? "Free" : "Pro"}
                </button>
              </div>
            </section>
          )}

        {/* 6. Sign Out Button */}
        {!isGuest && onLogout && (
          <button
            type="button"
            onClick={onLogout}
            style={{
              width: "100%",
              height: "52px",
              borderRadius: "16px",
              background: "#FFFFFF",
              border: "1.5px solid #E4E8E3",
              color: "#C93B2B",
              fontSize: "16px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Sign out
          </button>
        )}
      </div>
    </div>
  );
}
