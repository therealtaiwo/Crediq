import React, { useMemo, useState } from "react";
import {
  BellOutlineIcon,
  ChecklistPillIcon,
  GoldStarIcon,
  ArrowRightBoldIcon,
  SubjectIconBadge,
  QMascotImage,
  QScreenCoach,
  InfoTip,
} from "./CrediQIcons";
import {
  computeNextBestSession,
  formatHomeExamPill,
  getConfiguredExams,
  getSubjectsForExam,
  getUniqueConfiguredSubjects,
  buildQNotifications,
} from "../services/nbsEngine";
import { filterHistoryForTrack } from "../services/supabaseBridge";
import { calcJambProjectedScore } from "../config/examConfig";
import { enableStudyNotifications } from "../services/pushNotifications";

export const CREDIQ_WHATSAPP_GROUP_URL =
  "https://chat.whatsapp.com/EpM8Ia2CVkH3EHlFko62IE?s=cl&p=a&iam=2";

function formatNaturalCta(raw = "") {
  const s = String(raw || "Start studying").trim();
  if (!s) return "Start studying";
  if (s !== s.toUpperCase()) return s;
  const keepUpper = new Set(["Q", "JAMB", "JUPEB", "UTME", "DE", "CRS"]);
  return s
    .split(/\s+/)
    .map((word, idx) => {
      const clean = word.replace(/[^A-Za-z]/g, "");
      if (keepUpper.has(clean)) return word;
      const lower = word.toLowerCase();
      return idx === 0 ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower;
    })
    .join(" ");
}

function getHomeSessionWeight(sess) {
  const mode = String(sess?.mode || "").toLowerCase();
  const total = Number(sess?.total || 0);
  if (mode === "theory") return 0.9;
  if (mode === "full" || total >= 20) return 1.0;
  if (mode === "drill" || sess?.isDrill || total >= 10) return 0.65;
  if (mode === "tutor" || mode === "guided") return 0.3;
  return 0.55;
}

function getJupebPts(acc) {
  if (acc >= 70) return { grade: "A", points: 5 };
  if (acc >= 60) return { grade: "B", points: 4 };
  if (acc >= 50) return { grade: "C", points: 3 };
  if (acc >= 45) return { grade: "D", points: 2 };
  if (acc >= 40) return { grade: "E", points: 1 };
  return { grade: "F", points: 0 };
}

function getTimeGreetingWord() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return "Good morning";
  if (h >= 12 && h < 17) return "Good afternoon";
  return "Good evening";
}

function getCleanFirstName(user) {
  const raw = (user?.name || user?.displayName || "").trim();
  if (!raw) return "";
  const lower = raw.toLowerCase();
  if (lower === "guest" || lower === "student" || lower === "learner") return "";
  return raw.split(/\s+/)[0];
}

export default function HomeScreen({
  user,
  history = [],
  resumeSession = null,
  onResumeSession,
  onNav,
  onSelectSubject,
  onSwitchTrack,
  onEditSetup,
  onSaveProgress,
  onOpenNotifications,
  serverNotifications = [],
  onMarkServerNotificationRead,
  onMarkAllServerNotificationsRead,
  onOpenServerNotification,
  showSavePlanPrompt = false,
  onDismissSavePlan,
  onOpenChallenges,
  dark = false,
  onToggleDark,
}) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [pushPerm, setPushPerm] = useState(() =>
    typeof Notification !== "undefined" ? Notification.permission : "default"
  );
  const [readIds, setReadIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("cq_notif_read_v1") || "[]");
    } catch {
      return [];
    }
  });

  const greetingWord = getTimeGreetingWord();
  const firstName = getCleanFirstName(user);
  const examPillText = useMemo(() => formatHomeExamPill(user), [user]);
  const subjects = useMemo(() => getUniqueConfiguredSubjects(user), [user]);
  const nbs = useMemo(
    () => computeNextBestSession({ user, history, resumeSession }),
    [user, history, resumeSession]
  );

  const activeTrack = user?.examTrack || "JAMB";
  const configuredExams = useMemo(() => getConfiguredExams(user), [user]);
  const isDualPrep = configuredExams.includes("JAMB") && configuredExams.includes("JUPEB");

  // Exact real projected score & per-subject mastery snapshot (strictly separated for JAMB /400 and JUPEB /16)
  const homeSnapshot = useMemo(() => {
    const computeSubjectStatsForTrack = (trackCode, subList) => {
      const allTrackHist = filterHistoryForTrack(history, trackCode).filter((h) => h.subject);
      const objHist = allTrackHist.filter((h) => h.mode !== "Theory");
      const thHist = allTrackHist.filter((h) => h.mode === "Theory");
      const statsMap = {};
      for (const sub of subList) {
        const subObj = objHist.filter((h) => h.subject === sub);
        if (subObj.length > 0) {
          const recent = subObj.slice(-8);
          const wSum = recent.reduce((s, x) => s + getHomeSessionWeight(x), 0);
          const wAcc =
            wSum > 0
              ? recent.reduce((s, x) => s + (Number(x.pct) || 0) * getHomeSessionWeight(x), 0) / wSum
              : 0;
          const subTh = thHist.filter((t) => t.subject === sub);
          const thAvg =
            subTh.length > 0
              ? subTh.reduce((s, t) => s + (Number(t.pct) || 0), 0) / subTh.length
              : null;
          const avg = Math.round(
            trackCode === "JUPEB" && thAvg !== null ? wAcc * 0.65 + thAvg * 0.35 : wAcc
          );
          const qCount = subObj.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
          statsMap[sub] = { accuracy: avg, questionsAnswered: qCount };
        }
      }
      return statsMap;
    };

    const computeTrackProjection = (trackCode) => {
      const trackSubs = getSubjectsForExam(user, trackCode);
      const effectiveSubs = trackSubs.length > 0 ? trackSubs : subjects;
      const trackStatsMap = computeSubjectStatsForTrack(trackCode, effectiveSubs);
      const withData = effectiveSubs
        .map((sub) => {
          const st = trackStatsMap[sub];
          if (!st) return null;
          const conf = Math.min(1, Number(st.questionsAnswered || 0) / 15);
          const honestAcc = Math.round(st.accuracy * conf + 45 * (1 - conf));
          return { subject: sub, honestAcc };
        })
        .filter(Boolean);

      if (!withData.length) {
        return {
          track: trackCode,
          hasData: false,
          pillLabel: trackCode === "JAMB" ? "Score / 400" : "Score / 16",
          pillValue: "Track →",
          shortValue: trackCode === "JAMB" ? "—/400" : "—/16",
          statsMap: trackStatsMap,
        };
      }

      if (trackCode === "JAMB") {
        const jambSubStats = effectiveSubs.slice(0, 4).map((sub) => {
          const found = withData.find((x) => x.subject === sub);
          return { subject: sub, accuracy: found ? found.honestAcc : 35 };
        });
        const projected400 = calcJambProjectedScore(effectiveSubs, jambSubStats);
        return {
          track: "JAMB",
          hasData: true,
          pillLabel: "Projected",
          pillValue: `${projected400} / 400`,
          shortValue: `${projected400}/400`,
          statsMap: trackStatsMap,
        };
      }

      const jupebGrades = effectiveSubs.slice(0, 3).map((sub) => {
        const found = withData.find((x) => x.subject === sub);
        return getJupebPts(found ? found.honestAcc : 35);
      });
      const basePts = jupebGrades.reduce((sum, g) => sum + g.points, 0);
      const noFBonus = jupebGrades.length === 3 && jupebGrades.every((g) => g.grade !== "F") ? 1 : 0;
      const totalPts = basePts + noFBonus;
      return {
        track: "JUPEB",
        hasData: true,
        pillLabel: "Projected",
        pillValue: `${totalPts} / 16 pts`,
        shortValue: `${totalPts}/16`,
        statsMap: trackStatsMap,
      };
    };

    const jambProj = configuredExams.includes("JAMB") ? computeTrackProjection("JAMB") : null;
    const jupebProj = configuredExams.includes("JUPEB") ? computeTrackProjection("JUPEB") : null;
    const activeProj =
      (activeTrack === "JAMB" ? jambProj : jupebProj) || computeTrackProjection(activeTrack);

    // Per-subject accuracy map across ALL unique configured subjects (for Home subject bento tiles)
    const subjectAccMap = {};
    for (const sub of subjects) {
      const activeStat = activeProj.statsMap?.[sub];
      const otherStat = (activeTrack === "JAMB" ? jupebProj : jambProj)?.statsMap?.[sub];
      if (activeStat) {
        subjectAccMap[sub] = activeStat;
      } else if (otherStat) {
        subjectAccMap[sub] = otherStat;
      } else {
        const fallbackAll = (history || []).filter((h) => h.subject === sub && h.mode !== "Theory");
        if (fallbackAll.length > 0) {
          const recent = fallbackAll.slice(-8);
          const wSum = recent.reduce((s, x) => s + getHomeSessionWeight(x), 0);
          const wAcc =
            wSum > 0
              ? recent.reduce((s, x) => s + (Number(x.pct) || 0) * getHomeSessionWeight(x), 0) / wSum
              : 0;
          const qCount = fallbackAll.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
          subjectAccMap[sub] = { accuracy: Math.round(wAcc), questionsAnswered: qCount };
        }
      }
    }

    return {
      hasData: activeProj.hasData,
      pillLabel: activeProj.pillLabel,
      pillValue: activeProj.pillValue,
      jambProj,
      jupebProj,
      subjectAccMap,
    };
  }, [user, history, activeTrack, subjects, configuredExams]);

  const notifications = useMemo(
    () => buildQNotifications({ user, history, nbs }),
    [user, history, nbs]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => n.unread && !readIds.includes(n.id)).length,
    [notifications, readIds]
  );
  const serverUnreadCount = useMemo(
    () => serverNotifications.filter((item) => !item.read_at).length,
    [serverNotifications]
  );

  const isGuestOrUnsaved = Boolean(user?.isGuest || !user?.email);

  const markAllRead = () => {
    const allIds = notifications.map((n) => n.id);
    setReadIds(allIds);
    try {
      localStorage.setItem("cq_notif_read_v1", JSON.stringify(allIds));
    } catch {}
  };

  const handleEnableBrowserReminders = async () => {
    if (typeof Notification === "undefined") return;
    try {
      const res = await enableStudyNotifications(user?.uid, { studyHourWat: 19, streakSaver: true });
      setPushPerm(Notification.permission);
      if (res?.ok) {
        localStorage.setItem("cq_notif_scheduled", String(Date.now()));
        if (onOpenNotifications) onOpenNotifications();
      }
    } catch {}
  };

  const handlePrimaryNbsAction = () => {
    if (isGuestOrUnsaved && onSaveProgress) {
      onSaveProgress("signup");
      return;
    }
    if (nbs.action === "CONTINUE_SESSION" && onResumeSession && resumeSession) {
      onResumeSession(resumeSession);
      return;
    }
    if (nbs.exam && user?.examTrack && nbs.exam !== user.examTrack && onSwitchTrack) {
      onSwitchTrack(nbs.exam);
    }
    if (nbs.action === "PRACTISE_THEORY") {
      if (onSelectSubject && nbs.subject) {
        onSelectSubject(nbs.subject, { mode: "theory", exam: "JUPEB" });
      } else if (onNav) {
        onNav("theory");
      }
      return;
    }
    if (nbs.action === "TEST_COURSE_UNIT") {
      if (onSelectSubject && nbs.subject) {
        onSelectSubject(nbs.subject, { mode: "quick", exam: nbs.exam });
      } else if (onNav) {
        onNav("setup");
      }
      return;
    }
    if (nbs.action === "PRACTISE_TOPIC") {
      if (onSelectSubject && nbs.subject) {
        onSelectSubject(nbs.subject, {
          mode: "practice",
          topic: nbs.topic,
          exam: nbs.exam,
        });
      } else if (onNav) {
        onNav("setup");
      }
      return;
    }
    // Default / REVIEW_TOPIC / SWITCH_SUBJECT / START_NEXT_TOPIC / START_STUDYING -> Study
    if (onSelectSubject && nbs.subject) {
      onSelectSubject(nbs.subject, {
        mode: "study",
        topic: nbs.topic,
        exam: nbs.exam,
        slideIdx: nbs.slideIdx,
      });
    } else if (onNav) {
      onNav("notes");
    }
  };

  const handleSubjectCardClick = (subjectName) => {
    if (onSelectSubject) {
      onSelectSubject(subjectName, { mode: "study" });
    } else if (onNav) {
      onNav("notes");
    }
  };

  const handleExamPillClick = () => {
    if (onNav) {
      onNav("analytics");
    } else if (onEditSetup) {
      onEditSetup();
    }
  };

  const handleNotifItemAction = (item) => {
    setNotifOpen(false);
    if (item.actionType === "NBS") {
      handlePrimaryNbsAction();
    } else if (item.actionType === "STUDY_SUBJECT" && item.subject) {
      handleSubjectCardClick(item.subject);
    } else if (item.actionType === "OPEN_TESTS" && onNav) {
      onNav("setup");
    } else if (item.actionType === "OPEN_PROGRESS" && onNav) {
      onNav("analytics");
    }
  };

  const speechLines = (nbs.speechText || "Ready when\nyou are.").split("\n");

  return (
    <div className="cq-page-shell">
      <div className="cq-container">
        {/* ── 1. Top Header Row: Greeting + Notification Bell ── */}
        <header className="cq-home-header">
          <div>
            {firstName ? (
              <>
                <div className="cq-greeting-sub">{greetingWord},</div>
                <h1 className="cq-greeting-name">
                  {firstName}
                  <span className="cq-gold-dot">.</span>
                </h1>
              </>
            ) : (
              <h1 className="cq-greeting-single">
                {greetingWord}
                <span className="cq-gold-dot">.</span>
              </h1>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {onToggleDark && (
              <button
                type="button"
                className="cq-bell-btn"
                aria-label={dark ? "Switch to Light Mode" : "Switch to Dark Mode"}
                title={dark ? "Switch to Light Mode" : "Night reading mode"}
                onClick={onToggleDark}
              >
                {dark ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="4.5" stroke="#FAB008" strokeWidth="2" />
                    <path
                      d="M12 2.5V5M12 19V21.5M4.5 12H2M22 12H19.5M5.6 5.6L7.4 7.4M16.6 16.6L18.4 18.4M18.4 5.6L16.6 7.4M7.4 16.6L5.6 18.4"
                      stroke="#FAB008"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                ) : (
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </button>
            )}

            <button
              type="button"
              className="cq-bell-btn"
              aria-label="Notifications"
              onClick={() => {
                setNotifOpen(true);
                markAllRead();
                if (onMarkAllServerNotificationsRead) onMarkAllServerNotificationsRead();
              }}
              style={{ position: "relative" }}
            >
              <BellOutlineIcon size={22} />
              {(unreadCount > 0 || serverUnreadCount > 0) && (
                <span
                  style={{
                    position: "absolute",
                    top: "10px",
                    right: "11px",
                    width: "9px",
                    height: "9px",
                    borderRadius: "50%",
                    background: "#FAB008",
                    border: dark ? "1.8px solid #0E2B2A" : "1.8px solid #FFFFFF",
                  }}
                />
              )}
            </button>
          </div>
        </header>

        {/* ── First-Time Q Coach Bubble ── */}
        <QScreenCoach screenId="home" userName={firstName} />

        {/* ── 2. Exam Combination Pill + Compact Live Projected Score Pill ── */}
        <div className="cq-exam-pill-row">
          <button
            type="button"
            data-tour="home-pill"
            className="cq-exam-pill"
            onClick={handleExamPillClick}
            title="View your projected score & progress"
          >
            <ChecklistPillIcon size={18} />
            <span>{examPillText}</span>
          </button>

          {isDualPrep ? (
            <div className="cq-home-dual-scores" role="group" aria-label="Projected scores by exam">
              {[homeSnapshot.jambProj, homeSnapshot.jupebProj].filter(Boolean).map((proj) => (
                <button
                  key={proj.track}
                  type="button"
                  className={`cq-home-dual-chip${activeTrack === proj.track ? " is-active" : ""}`}
                  onClick={() => {
                    if (onSwitchTrack && activeTrack !== proj.track) {
                      onSwitchTrack(proj.track);
                    }
                    if (onNav) onNav("analytics");
                  }}
                  title={`Open your ${proj.track} projected score & progress`}
                >
                  <span className="cq-home-dual-tag">{proj.track}</span>
                  <span className="cq-home-dual-val">{proj.shortValue}</span>
                </button>
              ))}
            </div>
          ) : (
            <button
              type="button"
              className="cq-home-score-pill"
              onClick={() => onNav && onNav("analytics")}
              title="Open your projected score & readiness breakdown"
            >
              <span style={{ color: "var(--cq-slate)", fontWeight: 600 }}>
                {homeSnapshot.pillLabel}
              </span>
              <span className="cq-home-score-pill-val">{homeSnapshot.pillValue}</span>
            </button>
          )}
        </div>

        {isGuestOrUnsaved && showSavePlanPrompt && (
          <div
            onClick={() => onDismissSavePlan && onDismissSavePlan()}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(6, 33, 27, 0.56)",
              backdropFilter: "blur(4px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "20px",
              zIndex: 9990,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#FFFFFF",
                border: "1.5px solid #F2D794",
                borderRadius: "24px",
                padding: "20px 20px 18px",
                width: "100%",
                maxWidth: "380px",
                boxShadow: "0 24px 60px rgba(6, 33, 27, 0.28)",
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "10px", marginBottom: "10px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 800, letterSpacing: "0.08em", color: "#B87E00", textTransform: "uppercase", marginBottom: "4px" }}>
                    SAVE YOUR STUDY PLAN
                  </div>
                  <div style={{ fontSize: "17px", fontWeight: 800, color: "#0B4644", lineHeight: 1.28 }}>
                    Create a free account to save your progress &amp; continue anytime
                  </div>
                </div>
                {onDismissSavePlan && (
                  <button
                    type="button"
                    onClick={onDismissSavePlan}
                    aria-label="Dismiss save prompt"
                    style={{
                      background: "none",
                      border: "none",
                      color: "#56645E",
                      fontSize: "16px",
                      fontWeight: 700,
                      cursor: "pointer",
                      padding: "2px 4px",
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginTop: "14px" }}>
                <button
                  type="button"
                  className="btn-press"
                  onClick={() => (onSaveProgress ? onSaveProgress("signup") : onNav && onNav("auth"))}
                  style={{
                    height: "46px",
                    borderRadius: "999px",
                    border: "none",
                    background: "#0B4644",
                    color: "#FFFFFF",
                    fontSize: "13.5px",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  Create free account
                </button>
                <button
                  type="button"
                  className="btn-press"
                  onClick={() => (onSaveProgress ? onSaveProgress("login") : onNav && onNav("auth"))}
                  style={{
                    height: "46px",
                    borderRadius: "999px",
                    border: "1.5px solid #D5E0D7",
                    background: "#FFFCF3",
                    color: "#0B4644",
                    fontSize: "13.5px",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  Log in
                </button>
              </div>
            </div>
          </div>
        )}

        {isGuestOrUnsaved && (
          <div className="cq-save-progress-row">
            <button
              type="button"
              className="cq-save-progress-link"
              onClick={() => (onSaveProgress ? onSaveProgress("signup") : onNav && onNav("auth"))}
            >
              Save your progress
            </button>
          </div>
        )}

        {/* ── 3. Q Mascot + Speech Bubble & Hero NBS Card ("YOUR NEXT MOVE") ── */}
        <section
          className="cq-nbs-stage"
          data-tour="home-nbs"
          aria-label="Your next recommended session"
        >
          <div className="cq-mascot-perch">
            <div className="cq-speech-bubble" role="status">
              {speechLines.map((line, idx) => (
                <div key={idx}>{line}</div>
              ))}
            </div>

            <div className="cq-mascot-crop">
              <QMascotImage
                pose={nbs.qPose || "helpful"}
                priority={true}
                size={384}
                alt="Q mascot welcoming you"
              />
            </div>
          </div>

          <div className="cq-nbs-card">
            {/* Subtle Warm Gold Corner Radiance & Sheen (Unified with Study Plan Card) */}
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                top: "-60px",
                right: "-60px",
                width: "210px",
                height: "210px",
                borderRadius: "50%",
                background: "radial-gradient(circle, rgba(250,176,8,0.16) 0%, rgba(250,176,8,0) 70%)",
                pointerEvents: "none",
                zIndex: 0,
              }}
            />
            <div className="cq-nbs-sheen" aria-hidden="true" />

            <div className="cq-nbs-eyebrow" style={{ justifyContent: "space-between", width: "100%", position: "relative", zIndex: 1 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "7px" }}>
                <GoldStarIcon size={16} />
                <span>YOUR NEXT MOVE</span>
              </span>
              <InfoTip
                onDark
                title="How CrediQ picks Your Next Move"
                body="Instead of guessing what to read today, CrediQ looks at your scores and picks the single best task to raise your marks fastest."
                bullets={[
                  "Weak topics you missed recently come first.",
                  "Subjects you haven’t practised in a while get rotated in.",
                  "As your exam gets closer, it shifts you into timed tests.",
                ]}
              />
            </div>

            <h2 className="cq-nbs-title">{nbs.title}</h2>
            <p className="cq-nbs-desc">{nbs.reason}</p>

            <button
              type="button"
              className="cq-nbs-cta"
              onClick={handlePrimaryNbsAction}
            >
              <span>{formatNaturalCta(nbs.ctaLabel || "Start studying")}</span>
              <ArrowRightBoldIcon size={19} />
            </button>
          </div>
        </section>

        {/* ── 4. Your Subjects Vertical Bento Grid ── */}
        <section aria-label="Your subjects" data-tour="home-subjects">
          <h3 className="cq-section-title">
            Your subjects<span className="cq-gold-dot">.</span>
          </h3>

          <div className="cq-subjects-grid">
            {subjects.map((sub, idx) => {
              const stat = homeSnapshot.subjectAccMap[sub];
              const hasSubData = Boolean(stat && typeof stat.accuracy === "number");
              const pct = hasSubData ? Math.max(8, Math.min(100, stat.accuracy)) : 0;
              return (
                <button
                  key={sub}
                  type="button"
                  className="cq-subject-card cq-subject-bento cq-stagger-item"
                  style={{ "--i": idx }}
                  onClick={() => handleSubjectCardClick(sub)}
                >
                  <div className="cq-subject-bento-top">
                    <SubjectIconBadge subject={sub} />
                    <span className={`cq-subject-bento-stat${hasSubData ? "" : " is-new"}`}>
                      {hasSubData ? `${stat.accuracy}%` : "Start →"}
                    </span>
                  </div>

                  <div style={{ width: "100%" }}>
                    <div className="cq-subject-name" style={{ fontSize: "15.5px", fontWeight: 800 }}>
                      {sub}
                    </div>
                    <div className="cq-subject-bento-track" aria-hidden="true">
                      <div
                        className="cq-subject-bento-fill"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* ── 4B. First-Class Student Challenges Entry Card ── */}
        {onOpenChallenges && (
          <section aria-label="Student Challenges" style={{ marginTop: "20px" }}>
            <button
              type="button"
              onClick={onOpenChallenges}
              className="cq-apple-card cq-apple-card-interactive"
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                padding: "16px 16px",
                borderRadius: "22px",
                border: "1.5px solid #0B4644",
                background: "#0B4644",
                color: "#FFFCF3",
                textAlign: "left",
                cursor: "pointer",
                fontFamily: "'Onest', sans-serif",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                  <span style={{ fontSize: "10.5px", fontWeight: 900, letterSpacing: "0.08em", color: "#FAB008", textTransform: "uppercase" }}>
                    CHALLENGES
                  </span>
                  <span style={{ fontSize: "10px", fontWeight: 800, background: "rgba(250,176,8,0.18)", color: "#FAB008", padding: "2px 7px", borderRadius: "999px" }}>
                    GROUP QUIZ
                  </span>
                </div>
                <div style={{ fontSize: "15.5px", fontWeight: 800, color: "#FFFFFF", lineHeight: 1.22 }}>
                  Host or Join a Group Challenge
                </div>
                <div style={{ fontSize: "12.5px", color: "rgba(255,252,243,0.8)", marginTop: "3px" }}>
                  Invite classmates on WhatsApp — zero login needed to join.
                </div>
              </div>
              <span
                style={{
                  padding: "9px 13px",
                  borderRadius: "12px",
                  background: "#FAB008",
                  color: "#0B4644",
                  fontSize: "12.5px",
                  fontWeight: 900,
                  flexShrink: 0,
                }}
              >
                Open →
              </span>
            </button>
          </section>
        )}

        {/* ── 5. Student WhatsApp Study Community Card ── */}
        <section aria-label="CrediQ student community" style={{ marginTop: "20px" }}>
          <a
            href={CREDIQ_WHATSAPP_GROUP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="cq-apple-card cq-apple-card-interactive"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              padding: "15px 16px",
              textDecoration: "none",
              borderRadius: "22px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
              <span
                style={{
                  width: "40px",
                  height: "40px",
                  borderRadius: "50%",
                  background: "#E6F4EC",
                  color: "#16684A",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
                <div
                  style={{
                    fontSize: "14.5px",
                    fontWeight: 800,
                    color: "#0B4644",
                    lineHeight: 1.25,
                  }}
                >
                  Join CrediQ WhatsApp Group
                </div>
                <div
                  style={{
                    fontSize: "12.5px",
                    color: "#56645E",
                    marginTop: "2px",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  Study updates, tips &amp; fellow JAMB / JUPEB scholars
                </div>
              </div>
            </div>

            <span
              style={{
                background: "#E6F4EC",
                color: "#16684A",
                borderRadius: "999px",
                padding: "6px 13px",
                fontSize: "12.5px",
                fontWeight: 800,
                flexShrink: 0,
                whiteSpace: "nowrap",
              }}
            >
              Join ↗
            </span>
          </a>
        </section>
      </div>

      {/* ── Q NOTIFICATIONS DRAWER / MODAL ────────────────────────────────── */}
      {notifOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Q's Study Notifications"
          onClick={() => setNotifOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(11, 70, 68, 0.45)",
            backdropFilter: "blur(4px)",
            zIndex: 260,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "490px",
              maxHeight: "86dvh",
              overflowY: "auto",
              background: "#FFFCF3",
              borderRadius: "26px",
              border: "1.5px solid #E4E8E3",
              padding: "22px 20px 24px",
              boxShadow: "0 20px 44px rgba(11, 70, 68, 0.24)",
            }}
          >
            {/* Drawer Header */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "16px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div style={{ width: "48px", height: "48px", flexShrink: 0 }}>
                  <QMascotImage
                    pose="helpful"
                    size={256}
                    alt="Q"
                    style={{ width: "100%", height: "100%", objectFit: "contain" }}
                  />
                </div>
                <div>
                  <h2
                    style={{
                      fontSize: "22px",
                      fontWeight: 800,
                      color: "#0B4644",
                      lineHeight: 1.15,
                    }}
                  >
                    Q’s Updates<span className="cq-gold-dot">.</span>
                  </h2>
                  <div style={{ fontSize: "13px", color: "#56645E", fontWeight: 500 }}>
                    Personal study nudges & readiness alerts
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                aria-label="Close notifications"
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "50%",
                  background: "#FFFFFF",
                  border: "1px solid #E4E8E3",
                  color: "#0B4644",
                  fontSize: "18px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </div>

            {/* Browser Reminder Permission Banner */}
            {pushPerm !== "granted" && typeof Notification !== "undefined" && (
              <div
                style={{
                  background: "#FDF3D7",
                  border: "1.5px solid #F2D794",
                  borderRadius: "18px",
                  padding: "14px 16px",
                  marginBottom: "16px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: "14px",
                      fontWeight: 800,
                      color: "#0B4644",
                      marginBottom: "2px",
                    }}
                  >
                    Turn on Q’s 8:00 PM reminder?
                  </div>
                  <div style={{ fontSize: "12.5px", color: "#56645E", lineHeight: 1.35 }}>
                    I’ll send a useful reminder around your chosen study time.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleEnableBrowserReminders}
                  style={{
                    background: "#0B4644",
                    color: "#FFFFFF",
                    border: "none",
                    borderRadius: "12px",
                    padding: "9px 14px",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  Enable
                </button>
              </div>
            )}

            {/* Durable server inbox: these reminders remain available after the device reconnects. */}
            {serverNotifications.length > 0 && (
              <section style={{ marginBottom: "14px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 2px 8px" }}>
                  <span style={{ fontSize: "12px", fontWeight: 800, letterSpacing: "0.06em", color: "#16684A", textTransform: "uppercase" }}>
                    Saved reminders
                  </span>
                  {serverUnreadCount > 0 && (
                    <span style={{ fontSize: "11px", fontWeight: 800, color: "#16684A" }}>
                      {serverUnreadCount} unread
                    </span>
                  )}
                </div>
                <div style={{ display: "flex", flexDirection: "column", borderTop: "1px solid #E8ECE7" }}>
                  {serverNotifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (onOpenServerNotification) onOpenServerNotification(item);
                        else if (onMarkServerNotificationRead) onMarkServerNotificationRead(item.id);
                      }}
                      style={{
                        width: "100%",
                        textAlign: "left",
                        background: item.read_at ? "transparent" : "rgba(250,176,8,0.07)",
                        border: "none",
                        borderBottom: "1px solid #E8ECE7",
                        padding: "13px 4px",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "12px",
                        fontFamily: "'Onest', sans-serif",
                      }}
                    >
                      <span style={{
                        width: "8px",
                        height: "8px",
                        borderRadius: "50%",
                        background: item.read_at ? "#B8C2BC" : "#FAB008",
                        marginTop: "7px",
                        flexShrink: 0,
                      }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "8px", marginBottom: "3px" }}>
                          <span style={{ fontSize: "14px", fontWeight: 800, color: "#0B4644", lineHeight: 1.25 }}>
                            {item.title}
                          </span>
                          <span style={{ fontSize: "10.5px", color: "#7A8983", fontWeight: 600, flexShrink: 0 }}>
                            {item.created_at ? new Date(item.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""}
                          </span>
                        </div>
                        <p style={{ fontSize: "13px", color: "#56645E", lineHeight: 1.44, margin: "0 0 5px" }}>
                          {item.body}
                        </p>
                        <span style={{ fontSize: "12px", fontWeight: 800, color: "#16684A" }}>
                          Open reminder →
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* WhatsApp Community Banner inside Q's Updates Drawer */}
            <a
              href={CREDIQ_WHATSAPP_GROUP_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                background: "#E6F4EC",
                border: "1px solid #C8DFD1",
                borderRadius: "16px",
                padding: "12px 14px",
                marginBottom: "14px",
                textDecoration: "none",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: "13.5px", fontWeight: 800, color: "#0B4644" }}>
                  CrediQ Student WhatsApp Group
                </div>
                <div style={{ fontSize: "12px", color: "#56645E", marginTop: "1px" }}>
                  Get exam alerts &amp; connect with scholars
                </div>
              </div>
              <span
                style={{
                  background: "#0B4644",
                  color: "#FAB008",
                  borderRadius: "999px",
                  padding: "6px 12px",
                  fontSize: "12px",
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                Join ↗
              </span>
            </a>

            {/* Clean Editorial Notification Feed (Zero Card Overload — iOS / Linear style) */}
            <div style={{ display: "flex", flexDirection: "column" }}>
              {notifications.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNotifItemAction(item)}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    background: "transparent",
                    border: "none",
                    borderTop: idx === 0 ? "1px solid #E8ECE7" : "none",
                    borderBottom: "1px solid #E8ECE7",
                    padding: "14px 4px",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "12px",
                    fontFamily: "'Onest', sans-serif",
                  }}
                >
                  <span
                    style={{
                      width: "8px",
                      height: "8px",
                      borderRadius: "50%",
                      background: item.tagColor === "#FAB008" ? "#FAB008" : "#16684A",
                      marginTop: "7px",
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "baseline",
                        justifyContent: "space-between",
                        gap: "8px",
                        marginBottom: "3px",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "15px",
                          fontWeight: 800,
                          color: "#0B4644",
                          lineHeight: 1.25,
                        }}
                      >
                        {item.title}
                      </span>
                      <span style={{ fontSize: "11.5px", color: "#7A8983", fontWeight: 600, flexShrink: 0 }}>
                        {item.timeLabel}
                      </span>
                    </div>
                    <p
                      style={{
                        fontSize: "13.5px",
                        color: "#56645E",
                        lineHeight: 1.44,
                        margin: "0 0 6px",
                      }}
                    >
                      {item.body}
                    </p>
                    <span
                      style={{
                        fontSize: "12.5px",
                        fontWeight: 800,
                        color: "#16684A",
                      }}
                    >
                      {item.ctaLabel || "Open"} →
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
