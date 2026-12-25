import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChecklistPillIcon,
  GoldStarIcon,
  ArrowRightBoldIcon,
  SubjectIconBadge,
  QMascotImage,
  QScreenCoach,
  BrandStreakFlameIcon,
  BrandTargetIcon,
  BrandClockIcon,
  BrandShieldCheckIcon,
  InfoTip,
} from "./CrediQIcons";
import { filterHistoryForTrack } from "../services/supabaseBridge";
import { readUnfinishedTasks } from "../services/nbsEngine";
import { calcJambProjectedScore, getDaysUntilExam } from "../config/examConfig";
import { getCurriculumForSubject } from "../data/studyCurriculum";
import { AnimatedNumber } from "./MotionPrimitives";

// ─── PROGRESS SCREEN (Weighted Readiness + Micro-Dopamine + Sacred Pre-Exam Report Card) ──
// Zero colored emojis. Zero imprinted how-it-works paragraphs inside cards.

function computeJupebPointsFromAccuracy(acc) {
  if (acc >= 70) return { grade: "A", points: 5 };
  if (acc >= 60) return { grade: "B", points: 4 };
  if (acc >= 50) return { grade: "C", points: 3 };
  if (acc >= 45) return { grade: "D", points: 2 };
  if (acc >= 40) return { grade: "E", points: 1 };
  return { grade: "F", points: 0 };
}

// Exam-realistic session weights: Timed Mocks > Drills > Untimed Guided Practice
function getSessionWeight(sess) {
  const mode = String(sess?.mode || "").toLowerCase();
  const total = Number(sess?.total || 0);
  if (mode === "theory") return 0.9;
  if (mode === "full" || total >= 20) return 1.0;
  if (mode === "drill" || sess?.isDrill || total >= 10) return 0.65;
  if (mode === "tutor" || mode === "guided") return 0.3;
  return 0.55;
}

// Generates a crisp 1080x1920 vertical PNG readiness card for WhatsApp Status & X
async function generateReadinessStatusCard({
  studentName = "",
  activeTrack = "JAMB",
  projectedLabel = "0 / 400",
  readinessPct = 0,
  subjectBreakdown = [],
  streakDays = 0,
}) {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // 1. Midnight Forest gradient background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0B4644");
  bg.addColorStop(0.55, "#062624");
  bg.addColorStop(1, "#041918");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient gold & emerald glows
  const g1 = ctx.createRadialGradient(W * 0.82, H * 0.14, 20, W * 0.82, H * 0.14, 480);
  g1.addColorStop(0, "rgba(250, 176, 8, 0.22)");
  g1.addColorStop(1, "rgba(250, 176, 8, 0)");
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(W * 0.18, H * 0.78, 20, W * 0.18, H * 0.78, 520);
  g2.addColorStop(0, "rgba(22, 163, 110, 0.20)");
  g2.addColorStop(1, "rgba(22, 163, 110, 0)");
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  const roundRect = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  // Outer golden frame
  roundRect(48, 48, W - 96, H - 96, 48);
  ctx.strokeStyle = "rgba(250, 176, 8, 0.35)";
  ctx.lineWidth = 3;
  ctx.stroke();

  // 2. Top Wordmark + Exam Track Badge
  ctx.textAlign = "left";
  ctx.font = "800 58px Onest, system-ui, sans-serif";
  ctx.fillStyle = "#FFFCF3";
  ctx.fillText("CrediQ", 104, 158);
  const wCrediQ = ctx.measureText("CrediQ").width;
  ctx.fillStyle = "#FAB008";
  ctx.fillText(".", 104 + wCrediQ, 158);

  const badgeText = activeTrack === "JUPEB" ? "JUPEB DIRECT ENTRY" : "JAMB UTME 2027";
  ctx.font = "800 26px Onest, system-ui, sans-serif";
  const bw = ctx.measureText(badgeText).width + 52;
  roundRect(W - 104 - bw, 110, bw, 58, 29);
  ctx.fillStyle = "rgba(250, 176, 8, 0.16)";
  ctx.fill();
  ctx.strokeStyle = "rgba(250, 176, 8, 0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#FAB008";
  ctx.textAlign = "center";
  ctx.fillText(badgeText, W - 104 - bw / 2, 148);

  // 3. Load Q Mascot (fail-safe)
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.crossOrigin = "anonymous";
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = readinessPct >= 65 ? "/images/q/384/q-celebration.webp" : "/images/q/384/q-proud.webp";
    });
    ctx.drawImage(img, (W - 260) / 2, 224, 260, 260);
  } catch (_) {}

  // 4. Student Eyebrow + Giant Projected Score
  const firstName = (studentName || "").trim().split(/\s+/)[0];
  const eyebrow = firstName
    ? `${firstName.toUpperCase()}'S PROJECTED ${activeTrack} SCORE`
    : `MY PROJECTED ${activeTrack} SCORE`;
  ctx.textAlign = "center";
  ctx.font = "800 30px Onest, system-ui, sans-serif";
  ctx.fillStyle = "rgba(255, 252, 243, 0.72)";
  ctx.fillText(eyebrow, W / 2, 550);

  ctx.font = "900 148px Onest, system-ui, sans-serif";
  ctx.fillStyle = "#FAB008";
  ctx.fillText(projectedLabel, W / 2, 705);

  // Readiness Progress Bar
  const barW = 760;
  const barX = (W - barW) / 2;
  const barY = 765;
  roundRect(barX, barY, barW, 28, 14);
  ctx.fillStyle = "rgba(255, 252, 243, 0.12)";
  ctx.fill();
  const clamped = Math.max(6, Math.min(100, Number(readinessPct) || 0));
  roundRect(barX, barY, Math.round((barW * clamped) / 100), 28, 14);
  const fillGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  fillGrad.addColorStop(0, "#16A36E");
  fillGrad.addColorStop(1, "#FAB008");
  ctx.fillStyle = fillGrad;
  ctx.fill();

  const metaLine =
    streakDays > 0
      ? `${readinessPct}% Exam Readiness  ·  ${streakDays}-Day Study Streak`
      : `${readinessPct}% Exam Readiness`;
  ctx.font = "700 34px Onest, system-ui, sans-serif";
  ctx.fillStyle = "#FFFCF3";
  ctx.fillText(metaLine, W / 2, 862);

  // 5. Subject Standing Card (Cream surface)
  const subs = (subjectBreakdown || []).slice(0, 4);
  const cardX = 104;
  const cardY = 940;
  const cardW = W - 208;
  const cardH = Math.max(360, 140 + subs.length * 98);
  roundRect(cardX, cardY, cardW, cardH, 36);
  ctx.fillStyle = "#FFFCF3";
  ctx.fill();

  ctx.textAlign = "left";
  ctx.font = "800 26px Onest, system-ui, sans-serif";
  ctx.fillStyle = "#56645E";
  ctx.fillText("SUBJECT STANDING", cardX + 46, cardY + 68);

  ctx.textAlign = "right";
  ctx.fillStyle = "#16684A";
  ctx.fillText("TRACKED BY Q", cardX + cardW - 46, cardY + 68);

  ctx.strokeStyle = "#E4E8E3";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + 46, cardY + 96);
  ctx.lineTo(cardX + cardW - 46, cardY + 96);
  ctx.stroke();

  subs.forEach((s, idx) => {
    const rowY = cardY + 162 + idx * 96;
    ctx.textAlign = "left";
    ctx.font = "800 36px Onest, system-ui, sans-serif";
    ctx.fillStyle = "#0B4644";
    ctx.fillText(String(s.subject || "").slice(0, 22), cardX + 46, rowY);

    const scoreTxt =
      s.accuracy !== null && s.accuracy !== undefined
        ? activeTrack === "JUPEB" && s.gradeInfo
          ? `Grade ${s.gradeInfo.grade} (${s.gradeInfo.points} pts)`
          : `${s.accuracy}%`
        : "Starting";
    ctx.textAlign = "right";
    ctx.font = "800 36px Onest, system-ui, sans-serif";
    ctx.fillStyle = s.accuracy >= 65 ? "#16684A" : "#B45309";
    ctx.fillText(scoreTxt, cardX + cardW - 46, rowY);

    if (idx < subs.length - 1) {
      ctx.strokeStyle = "#EEF2EE";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cardX + 46, rowY + 32);
      ctx.lineTo(cardX + cardW - 46, rowY + 32);
      ctx.stroke();
    }
  });

  // 6. Bottom Viral CTA Footer
  const ctaY = 1580;
  roundRect(140, ctaY, W - 280, 114, 57);
  ctx.fillStyle = "#FAB008";
  ctx.fill();

  ctx.textAlign = "center";
  ctx.font = "900 40px Onest, system-ui, sans-serif";
  ctx.fillStyle = "#062E22";
  ctx.fillText("Check your projected score free", W / 2, ctaY + 71);

  ctx.font = "900 54px Onest, system-ui, sans-serif";
  ctx.fillStyle = "#FFFCF3";
  ctx.fillText("crediq.com.ng", W / 2, 1775);

  ctx.font = "600 28px Onest, system-ui, sans-serif";
  ctx.fillStyle = "rgba(255, 252, 243, 0.68)";
  ctx.fillText("Free daily  ·  No download  ·  JAMB UTME & JUPEB", W / 2, 1828);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
}

function PreExamReportCardModal({
  open,
  onClose,
  user,
  activeTrack,
  readinessSummary,
  subjectBreakdown,
  microSignals,
  streakDays,
}) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const studentName =
    user?.name && user.name !== "Learner" && user.name !== "Student"
      ? user.name.split(" ")[0]
      : "Scholar";

  const targetSchool = user?.targetUniversity || "Top University";
  const shareText = `My ${activeTrack} 2026 Pre-Exam Report Card on CrediQ:\n• Projected Score: ${readinessSummary.projectedLabel}\n• Readiness: ${readinessSummary.readinessPct}%\n• Questions Conquered: ${microSignals.totalQuestions}\n• Topics Turned Green: ${microSignals.totalMastered}\nCheck yours on crediq.org`;

  const handleShare = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `${studentName}'s CrediQ Pre-Exam Report Card`,
          text: shareText,
        });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard?.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2600);
    } catch {}
  };

  const slides = [
    {
      eyebrow: "THE UNSEEN HOURS",
      headline: `${studentName}, here is what ${activeTrack} never records`,
      sub: `You showed up across ${microSignals.totalSessions} focused study session${
        microSignals.totalSessions === 1 ? "" : "s"
      } and conquered ${microSignals.totalQuestions} exam questions.`,
      highlightLabel: "YOUR STUDY PERSONA",
      highlightValue: microSignals.studyPersona,
      highlightSub:
        microSignals.avgSecPerQ > 0
          ? `Average hall speed: ${microSignals.avgSecPerQ}s per question · ${streakDays}-day consistency streak`
          : `${streakDays}-day consistency streak locked in`,
    },
    {
      eyebrow: "YOUR BIGGEST GLOW-UP",
      headline: microSignals.comebackSubject
        ? `${microSignals.comebackSubject} made the leap`
        : "Steady climb across your subjects",
      sub:
        microSignals.totalMastered > 0
          ? `You flipped ${microSignals.totalMastered} syllabus topic${
              microSignals.totalMastered === 1 ? "" : "s"
            } into green mastery before walking into the exam hall.`
          : "Every practice block built real exam-hall pattern recognition.",
      highlightLabel: "PERSONAL BEST SESSION",
      highlightValue: microSignals.personalBest
        ? `${microSignals.personalBest.pct}% in ${microSignals.personalBest.subject}`
        : `${readinessSummary.avgAcc || 0}% Accuracy`,
      highlightSub:
        microSignals.comebackDelta > 0
          ? `+${microSignals.comebackDelta}% accuracy climb from your first attempt`
          : "Consistent performance under exam conditions",
    },
    {
      eyebrow: `OFFICIAL ${activeTrack} REPORT CARD`,
      headline: readinessSummary.projectedLabel,
      sub: `Target: ${targetSchool} · Readiness Index ${readinessSummary.readinessPct}%`,
      isScorecard: true,
    },
  ];

  const cur = slides[slideIdx];
  const isLast = slideIdx === slides.length - 1;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 9800,
          background: "rgba(7, 36, 34, 0.84)",
          backdropFilter: "blur(8px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "18px",
        }}
      >
        <motion.div
          key={`rc-slide-${slideIdx}`}
          initial={{ opacity: 0, y: 20, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 280, damping: 24 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            width: "100%",
            maxWidth: "420px",
            background: "linear-gradient(165deg, #0B4644 0%, #07312F 100%)",
            border: "2px solid #FAB008",
            borderRadius: "28px",
            padding: "24px 22px 22px",
            color: "#FFFFFF",
            boxShadow: "0 28px 64px rgba(0, 0, 0, 0.48)",
            position: "relative",
          }}
        >
          {/* Top Story Bars + Close */}
          <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "18px" }}>
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSlideIdx(idx)}
                style={{
                  flex: 1,
                  height: "4px",
                  borderRadius: "999px",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  background: idx <= slideIdx ? "#FAB008" : "rgba(255, 252, 243, 0.2)",
                }}
              />
            ))}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close report card"
              style={{
                marginLeft: "6px",
                background: "rgba(255,255,255,0.1)",
                border: "none",
                color: "#FFFFFF",
                width: "28px",
                height: "28px",
                borderRadius: "50%",
                fontSize: "13px",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              background: "rgba(250, 176, 8, 0.16)",
              border: "1px solid rgba(250, 176, 8, 0.4)",
              borderRadius: "999px",
              padding: "4px 12px",
              fontSize: "11px",
              fontWeight: 800,
              letterSpacing: "0.08em",
              color: "#FAB008",
              marginBottom: "14px",
            }}
          >
            <GoldStarIcon size={13} />
            <span>{cur.eyebrow}</span>
          </div>

          <h2
            style={{
              fontSize: cur.isScorecard ? "38px" : "26px",
              fontWeight: 800,
              color: cur.isScorecard ? "#FAB008" : "#FFFFFF",
              lineHeight: 1.12,
              letterSpacing: "-0.025em",
              marginBottom: "10px",
            }}
          >
            {cur.headline}
            <span style={{ color: "#FAB008" }}>.</span>
          </h2>

          <p
            style={{
              fontSize: "14.5px",
              color: "rgba(255, 252, 243, 0.84)",
              lineHeight: 1.5,
              marginBottom: "18px",
            }}
          >
            {cur.sub}
          </p>

          {cur.isScorecard ? (
            <div
              style={{
                background: "#FFFCF3",
                color: "#0B4644",
                borderRadius: "20px",
                padding: "16px",
                marginBottom: "18px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  paddingBottom: "10px",
                  marginBottom: "10px",
                  borderBottom: "1px solid #E4E8E3",
                }}
              >
                <span style={{ fontSize: "11.5px", fontWeight: 800, color: "#56645E", letterSpacing: "0.06em" }}>
                  SUBJECT STANDING
                </span>
                <span style={{ fontSize: "11.5px", fontWeight: 800, color: "#16684A" }}>
                  VERIFIED BY Q
                </span>
              </div>
              {subjectBreakdown.map((s, idx) => (
                <div
                  key={s.subject}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "7px 0",
                    borderBottom:
                      idx < subjectBreakdown.length - 1 ? "1px solid #EEF2EE" : "none",
                  }}
                >
                  <span style={{ fontSize: "14px", fontWeight: 700, color: "#0B4644" }}>
                    {s.subject}
                  </span>
                  <span style={{ fontSize: "14px", fontWeight: 800, color: "#16684A" }}>
                    {s.accuracy !== null
                      ? activeTrack === "JUPEB" && s.gradeInfo
                        ? `Grade ${s.gradeInfo.grade} (${s.gradeInfo.points} pts)`
                        : `${s.accuracy} / 100`
                      : "Pending"}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div
              style={{
                background: "rgba(255, 252, 243, 0.08)",
                border: "1px solid rgba(255, 252, 243, 0.16)",
                borderRadius: "20px",
                padding: "18px",
                marginBottom: "18px",
              }}
            >
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                  color: "#FAB008",
                  marginBottom: "6px",
                }}
              >
                {cur.highlightLabel}
              </div>
              <div style={{ fontSize: "22px", fontWeight: 800, color: "#FFFFFF", marginBottom: "4px" }}>
                {cur.highlightValue}
              </div>
              <div style={{ fontSize: "13px", color: "rgba(255, 252, 243, 0.76)", lineHeight: 1.45 }}>
                {cur.highlightSub}
              </div>
            </div>
          )}

          {/* Footer Navigation / Share */}
          <div style={{ display: "flex", gap: "10px" }}>
            {slideIdx > 0 && (
              <button
                type="button"
                onClick={() => setSlideIdx((i) => i - 1)}
                style={{
                  height: "50px",
                  padding: "0 18px",
                  borderRadius: "14px",
                  border: "1.5px solid rgba(255,252,243,0.28)",
                  background: "transparent",
                  color: "#FFFFFF",
                  fontSize: "14px",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                Back
              </button>
            )}
            {!isLast ? (
              <button
                type="button"
                onClick={() => setSlideIdx((i) => i + 1)}
                style={{
                  flex: 1,
                  height: "50px",
                  borderRadius: "14px",
                  border: "none",
                  background: "#FAB008",
                  color: "#0B4644",
                  fontSize: "15px",
                  fontWeight: 800,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                }}
              >
                <span>Next</span>
                <ArrowRightBoldIcon size={17} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleShare}
                style={{
                  flex: 1,
                  height: "50px",
                  borderRadius: "14px",
                  border: "none",
                  background: "#FAB008",
                  color: "#0B4644",
                  fontSize: "15px",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                {copied ? "Copied Report Card ✓" : "Share My Report Card →"}
              </button>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

export default function ProgressScreen({
  user,
  history = [],
  onSwitchTrack,
  onReviewMistakes,
  onPracticeSubject,
  onOpenStudyTopic,
}) {
  const activeTrack = user?.examTrack || "JAMB";
  const configuredTracks = user?.examTracks || [activeTrack];
  const trackSubjects = useMemo(() => {
    const byTrack = user?.subjectsByTrack?.[activeTrack];
    if (Array.isArray(byTrack) && byTrack.length > 0) return byTrack;
    if (Array.isArray(user?.subjects) && user.subjects.length > 0) return user.subjects;
    return activeTrack === "JAMB"
      ? ["Use of English", "Physics", "Chemistry", "Biology"]
      : ["Physics", "Chemistry", "Biology"];
  }, [user, activeTrack]);

  const allTrackHistory = useMemo(
    () => filterHistoryForTrack(history, activeTrack).filter((h) => h.subject),
    [history, activeTrack]
  );

  const examHistory = useMemo(
    () => allTrackHistory.filter((h) => h.mode !== "Theory"),
    [allTrackHistory]
  );

  const theoryHistory = useMemo(
    () => allTrackHistory.filter((h) => h.mode === "Theory"),
    [allTrackHistory]
  );

  const subjectBreakdown = useMemo(() => {
    return trackSubjects.map((sub) => {
      const subSessions = examHistory.filter((h) => h.subject === sub);
      const syllabusTopics = getCurriculumForSubject(activeTrack, sub).flatMap(
        (c) => c.topics
      );

      const topicMap = {};
      for (const sess of subSessions) {
        for (const r of sess.questionResults || []) {
          if (!r?.topic) continue;
          const k = r.topic.trim();
          if (!topicMap[k]) {
            topicMap[k] = { topic: k, correct: 0, total: 0 };
          }
          topicMap[k].total += 1;
          if (r.correct) topicMap[k].correct += 1;
        }
        for (const wt of sess.wrongTopics || []) {
          if (!wt || wt === "Uncategorized") continue;
          const k = wt.trim();
          if (!topicMap[k]) {
            topicMap[k] = { topic: k, correct: 0, total: 2 };
          }
        }
      }

      const topicStatsList = Object.values(topicMap).map((t) => ({
        ...t,
        accuracy: Math.round((t.correct / Math.max(1, t.total)) * 100),
      }));

      const weakTopics = topicStatsList
        .filter((t) => t.accuracy < 65)
        .sort((a, b) => a.accuracy - b.accuracy)
        .slice(0, 3);

      const masteredTopics = topicStatsList
        .filter((t) => t.accuracy >= 70 && t.total >= 2)
        .sort((a, b) => b.accuracy - a.accuracy)
        .slice(0, 3);

      const starterTopic = syllabusTopics[0]?.title || `Core ${sub}`;

      if (!subSessions.length) {
        return {
          subject: sub,
          sessions: 0,
          accuracy: null,
          delta: 0,
          questionsAnswered: 0,
          gradeInfo: null,
          weakTopics: [],
          masteredTopics: [],
          starterTopic,
        };
      }

      // Weighted accuracy across recent sessions (Full Mocks > Drills > Guided Practice)
      const recent = subSessions.slice(-8);
      const weightSum = recent.reduce((s, x) => s + getSessionWeight(x), 0);
      const weightedObjAcc =
        weightSum > 0
          ? recent.reduce((s, x) => s + (Number(x.pct) || 0) * getSessionWeight(x), 0) / weightSum
          : 0;

      // For JUPEB, blend Paper II Theory sessions (35% weight) when the student has practised Theory
      const subTheory = theoryHistory.filter((t) => t.subject === sub);
      const theoryAvg =
        subTheory.length > 0
          ? subTheory.reduce((s, t) => s + (Number(t.pct) || 0), 0) / subTheory.length
          : null;

      const avgAcc = Math.round(
        activeTrack === "JUPEB" && theoryAvg !== null
          ? weightedObjAcc * 0.65 + theoryAvg * 0.35
          : weightedObjAcc
      );
      const firstAcc = Number(subSessions[0]?.pct || avgAcc);
      const latestAcc = Number(subSessions[subSessions.length - 1]?.pct || avgAcc);
      const delta = latestAcc - firstAcc;
      const totalQs = subSessions.reduce((sum, s) => sum + (Number(s.total) || 0), 0);

      let effectiveWeakTopics = weakTopics;
      if (effectiveWeakTopics.length === 0 && avgAcc < 72 && syllabusTopics.length > 0) {
        effectiveWeakTopics = [
          {
            topic: syllabusTopics[0].title,
            accuracy: avgAcc,
            total: totalQs,
          },
        ];
      }

      return {
        subject: sub,
        sessions: subSessions.length,
        accuracy: avgAcc,
        delta,
        questionsAnswered: totalQs,
        gradeInfo:
          activeTrack === "JUPEB"
            ? computeJupebPointsFromAccuracy(avgAcc)
            : { score100: avgAcc },
        weakTopics: effectiveWeakTopics,
        masteredTopics,
        starterTopic,
      };
    });
  }, [trackSubjects, examHistory, activeTrack]);

  const readinessSummary = useMemo(() => {
    const withData = subjectBreakdown.filter((s) => s.accuracy !== null);
    const allWeakTopics = subjectBreakdown.flatMap((s) =>
      s.weakTopics.map((wt) => ({ ...wt, subject: s.subject }))
    );

    if (!withData.length) {
      return {
        hasData: false,
        readinessPct: 0,
        projectedLabel: activeTrack === "JAMB" ? "— / 400" : "— / 16 pts",
        targetLabel:
          activeTrack === "JAMB"
            ? "280+ Target"
            : `${user?.targetPoints || 13} pts Target`,
        nextStepLine:
          activeTrack === "JAMB"
            ? "Take your first test to unlock your projected /400 score"
            : "Take your first test to unlock your projected /16 score",
        qPose: "helpful",
        qQuote: "Take session one\nto start growing.",
        topBlocker: {
          subject: trackSubjects[0] || "Physics",
          topic: subjectBreakdown[0]?.starterTopic || "Projectile Motion",
        },
      };
    }

    // Anti-manipulation Readiness Math:
    // 1. Bayesian confidence smoothing per subject (prevents 3/3 = 100% from inflating to 400/400)
    // 2. Subject coverage weighting (must practice ALL configured subjects to reach top readiness)
    // 3. Only count substantial sessions (>= 5 questions or theory) toward volume
    const adjustedSubjects = withData.map((s) => {
      const qCount = Number(s.questionsAnswered || s.total || 0);
      const confidence = Math.min(1, qCount / 15);
      const honestAcc = Math.round(s.accuracy * confidence + 45 * (1 - confidence));
      return { ...s, honestAcc, qCount };
    });

    const avgAcc = Math.round(
      adjustedSubjects.reduce((sum, s) => sum + s.honestAcc, 0) / adjustedSubjects.length
    );
    const totalExpectedSubs = Math.max(1, trackSubjects.length);
    const coverageRatio = Math.min(1, adjustedSubjects.length / totalExpectedSubs);
    const substantialSessions = examHistory.filter(
      (h) => h.mode === "theory" || Number(h.total || 0) >= 5
    ).length;
    const volumeScore = Math.min(100, substantialSessions * 12);
    const coverageScore = Math.round(coverageRatio * 100);
    const readinessPct = Math.min(
      98,
      Math.round(avgAcc * 0.65 + coverageScore * 0.20 + volumeScore * 0.15)
    );

    const topBlocker =
      allWeakTopics.sort((a, b) => a.accuracy - b.accuracy)[0] || {
        subject: withData[0].subject,
        topic: withData[0].starterTopic,
        accuracy: withData[0].accuracy,
      };

    const avgDelta =
      withData.length > 0
        ? Math.round(withData.reduce((sum, s) => sum + (Number(s.delta) || 0), 0) / withData.length)
        : 0;
    const trendInfo =
      examHistory.length < 2
        ? null
        : avgDelta >= 3
        ? { label: `Improving (+${avgDelta}%)`, color: "#6EE7B7", bg: "rgba(22, 163, 110, 0.22)" }
        : avgDelta <= -3
        ? { label: `Needs focus (${avgDelta}%)`, color: "#FDE68A", bg: "rgba(250, 176, 8, 0.18)" }
        : { label: "Holding steady", color: "rgba(255, 252, 243, 0.85)", bg: "rgba(255, 252, 243, 0.1)" };

    if (activeTrack === "JAMB") {
      // Untouched JAMB subjects count conservatively (35%) instead of duplicating 1 farmed subject across all 4
      const jambSubStats = trackSubjects.slice(0, 4).map((sub) => {
        const found = adjustedSubjects.find((x) => x.subject === sub);
        return { subject: sub, accuracy: found ? found.honestAcc : 35 };
      });
      const projected400 = calcJambProjectedScore(trackSubjects, jambSubStats);
      const nextMilestoneScore =
        projected400 < 200
          ? 220
          : projected400 < 250
          ? 260
          : projected400 < 280
          ? 290
          : projected400 < 320
          ? 330
          : 360;
      const ptsToNext = Math.max(5, nextMilestoneScore - projected400);

      return {
        hasData: true,
        readinessPct,
        avgAcc,
        projectedLabel: `${projected400} / 400`,
        targetLabel: `Next: ${nextMilestoneScore} UTME`,
        nextStepLine: `+${ptsToNext} UTME pts to hit ${nextMilestoneScore}`,
        qPose: projected400 >= 270 ? "celebration" : "proud",
        qQuote:
          projected400 >= 270
            ? "Top-score\nmomentum!"
            : "Every fix lifts\nyour score.",
        topBlocker,
        trendInfo,
      };
    }

    // JUPEB: untouched subjects default to 35% (Grade F / 0 pts) so you MUST practise all 3 subjects to earn 16/16 pts
    const jupebGrades = trackSubjects.slice(0, 3).map((sub) => {
      const found = adjustedSubjects.find((x) => x.subject === sub);
      const acc = found ? found.honestAcc : 35;
      return computeJupebPointsFromAccuracy(acc);
    });
    const basePts = jupebGrades.reduce((sum, g) => sum + g.points, 0);
    const noFBonus = jupebGrades.length === 3 && jupebGrades.every((g) => g.grade !== "F") ? 1 : 0;
    const totalPts = basePts + noFBonus;
    const targetPts = Number(user?.targetPoints || 13);
    const ptsGap = Math.max(1, targetPts - totalPts);

    return {
      hasData: true,
      readinessPct,
      avgAcc,
      projectedLabel: `${totalPts} / 16 pts`,
      targetLabel: `Target: ${targetPts} pts`,
      nextStepLine:
        totalPts >= targetPts
          ? `On track for ${targetPts} pts`
          : `+${ptsGap} pt${ptsGap === 1 ? "" : "s"} to reach ${targetPts} pts`,
      qPose: totalPts >= 12 ? "celebration" : "proud",
      qQuote:
        totalPts >= 12
          ? "Direct Entry\nin sight!"
          : "One grade up\n= +1 point.",
      topBlocker,
      trendInfo,
    };
  }, [subjectBreakdown, examHistory, activeTrack, trackSubjects, user?.targetPoints]);

  const [showReportCard, setShowReportCard] = useState(false);
  const daysLeft = getDaysUntilExam(activeTrack);
  const isFounderUser =
    user?.email === "taiwooloyedewrites@gmail.com" || user?.userRole === "founder";
  const canOpenReportCard = daysLeft <= 7 || isFounderUser;

  // Quiet post-session micro-dopamine signals (Personal Best, Hall Pace, Topics Turned Green, Study Persona)
  const microSignals = useMemo(() => {
    const totalQuestions = examHistory.reduce((s, h) => s + (Number(h.total) || 0), 0);
    const totalMastered = subjectBreakdown.reduce(
      (s, sub) => s + (sub.masteredTopics?.length || 0),
      0
    );
    const totalWeak = subjectBreakdown.reduce(
      (s, sub) => s + (sub.weakTopics?.length || 0),
      0
    );

    let personalBest = null;
    for (const sess of examHistory) {
      const pct = Number(sess.pct) || 0;
      if (!personalBest || pct > personalBest.pct) {
        personalBest = { subject: sess.subject, pct };
      }
    }

    const timed = examHistory.filter((s) => Number(s.duration) > 5 && Number(s.total) > 0);
    const totalDur = timed.reduce((s, x) => s + Number(x.duration), 0);
    const totalTimedQs = timed.reduce((s, x) => s + Number(x.total), 0);
    const avgSecPerQ = totalTimedQs > 0 ? Math.round(totalDur / totalTimedQs) : 0;
    const targetSec = activeTrack === "JAMB" ? 40 : 72;

    let bestDeltaSub = null;
    let bestDelta = 0;
    for (const sub of subjectBreakdown) {
      if (sub.delta > bestDelta) {
        bestDelta = sub.delta;
        bestDeltaSub = sub.subject;
      }
    }

    // Study persona from session timestamps & pace
    const nightCount = allTrackHistory.filter((s) => {
      if (!s.date) return false;
      const hr = new Date(s.date).getHours();
      return hr >= 21 || hr < 4;
    }).length;
    const studyPersona =
      nightCount > allTrackHistory.length / 2 && nightCount >= 2
        ? "Midnight Scholar"
        : avgSecPerQ > 0 && avgSecPerQ <= targetSec
        ? "Exam-Hall Speedster"
        : totalMastered >= 3
        ? "Precision Finisher"
        : "Focused Builder";

    // Monthly 30-day prep phase — strictly earned (never marks "Fix Weak Topics" done while weak topics remain or subjects are untouched!)
    const practicedSubjectsCount = subjectBreakdown.filter((s) => s.sessionsCount > 0).length;
    const minSubjectsForPhase2 = Math.min(
      Math.max(1, subjectBreakdown.length),
      Math.max(2, Math.ceil(subjectBreakdown.length * 0.6))
    );
    const hasClearedWeakTopics =
      readinessSummary.hasData &&
      totalWeak === 0 &&
      totalQuestions >= 20 &&
      practicedSubjectsCount >= minSubjectsForPhase2;

    const currentPhase = !hasClearedWeakTopics
      ? 1
      : readinessSummary.readinessPct < 75 ||
        practicedSubjectsCount < subjectBreakdown.length ||
        totalMastered < 2
      ? 2
      : 3;

    return {
      totalSessions: allTrackHistory.length,
      totalQuestions,
      totalMastered,
      personalBest,
      avgSecPerQ,
      targetSec,
      comebackSubject: bestDeltaSub,
      comebackDelta: bestDelta,
      studyPersona,
      currentPhase,
    };
  }, [examHistory, allTrackHistory, subjectBreakdown, activeTrack, readinessSummary]);

  const [expandedSubjects, setExpandedSubjects] = useState(() =>
    trackSubjects.reduce((acc, s) => ({ ...acc, [s]: true }), {})
  );

  const toggleSubjectExpand = (sub) => {
    setExpandedSubjects((prev) => ({ ...prev, [sub]: !prev[sub] }));
  };

  const streakDays = Number(user?.streak || (examHistory.length > 0 ? 1 : 0));
  const unfinishedLessons = useMemo(
    () => readUnfinishedTasks().filter((t) => !t.exam || t.exam === activeTrack),
    [activeTrack]
  );
  const [sharingCard, setSharingCard] = useState(false);
  const [shareNote, setShareNote] = useState("");

  const handleShareReadinessCard = async () => {
    if (sharingCard) return;
    setSharingCard(true);
    setShareNote("");
    try {
      const blob = await generateReadinessStatusCard({
        studentName: user?.name || "",
        activeTrack,
        projectedLabel: readinessSummary.projectedLabel,
        readinessPct: readinessSummary.hasData ? readinessSummary.readinessPct : 0,
        subjectBreakdown,
        streakDays,
      });
      if (!blob) throw new Error("Could not build image");
      const filename = `CrediQ-${activeTrack}-Readiness.png`;
      const file = new File([blob], filename, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `My CrediQ Projected ${activeTrack} Score`,
          text: `My projected ${activeTrack} score on CrediQ is ${readinessSummary.projectedLabel}. Check yours free (no download): https://crediq.com.ng`,
        });
        setShareNote("Shared!");
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        setShareNote("HD Status card saved — post it on WhatsApp or X!");
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        setShareNote("Could not generate card right now. Try again.");
      }
    } finally {
      setSharingCard(false);
      setTimeout(() => setShareNote(""), 4500);
    }
  };

  const quoteLines = (readinessSummary.qQuote || "").split("\n");

  return (
    <div className="cq-page-shell">
      <div className="cq-container">
        {/* 1. Header */}
        <header style={{ marginBottom: "14px" }}>
          <div className="cq-greeting-sub">Track your growth,</div>
          <h1 className="cq-greeting-name">
            Progress
          </h1>
        </header>

        {/* Cinematic Spotlight Tour Overlay (Never imprinted on screen!) */}
        <QScreenCoach screenId="progress" userName={user?.name} />

        {/* 2. Exam Switcher Pill & Brand Streak Pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "10px",
            marginBottom: "18px",
          }}
        >
          <div className="cq-exam-pill">
            <ChecklistPillIcon size={18} />
            <span>
              {activeTrack} · {examHistory.length} session
              {examHistory.length === 1 ? "" : "s"}
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <div
              style={{
                background: "#FDF3D7",
                border: "1px solid #F2D794",
                borderRadius: "999px",
                padding: "6px 12px",
                fontSize: "13px",
                fontWeight: 800,
                color: "#0B4644",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <BrandStreakFlameIcon size={15} />
              <span>{streakDays}d</span>
            </div>

            {configuredTracks.length > 1 && (
              <div
                style={{
                  display: "inline-flex",
                  background: "#FFFFFF",
                  border: "1px solid #E4E8E3",
                  borderRadius: "999px",
                  padding: "3px",
                }}
              >
                {["JAMB", "JUPEB"].map((tr) => {
                  const on = activeTrack === tr;
                  return (
                    <button
                      key={tr}
                      type="button"
                      onClick={() => onSwitchTrack && onSwitchTrack(tr)}
                      style={{
                        border: "none",
                        borderRadius: "999px",
                        padding: "6px 14px",
                        fontSize: "13px",
                        fontWeight: 700,
                        background: on ? "#0B4644" : "transparent",
                        color: on ? "#FFFFFF" : "#56645E",
                        cursor: "pointer",
                      }}
                    >
                      {tr}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 3. Crisp Scoreboard Hero Card (Zero imprinted explainer paragraphs!) */}
        <section
          className="cq-nbs-stage"
          data-tour="progress-hero"
          style={{ marginBottom: "24px" }}
        >
          <div className="cq-mascot-perch">
            <div className="cq-speech-bubble" style={{ maxWidth: "180px", fontSize: "14px" }}>
              {quoteLines.map((ln, idx) => (
                <div key={idx}>{ln}</div>
              ))}
            </div>
            <div className="cq-mascot-crop">
              <QMascotImage
                pose={readinessSummary.qPose || "proud"}
                size={384}
                alt="Q coaching your progress"
              />
            </div>
          </div>

          <div className="cq-nbs-card" style={{ padding: "24px 23px 22px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
                marginBottom: "16px",
              }}
            >
              <div className="cq-nbs-eyebrow" style={{ marginBottom: 0 }}>
                <span>{activeTrack} PROJECTION</span>
              </div>

              <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                <span
                  style={{
                    background: "rgba(250, 176, 8, 0.15)",
                    border: "1px solid rgba(250, 176, 8, 0.36)",
                    color: "#FAB008",
                    borderRadius: "999px",
                    padding: "4px 12px",
                    fontSize: "11.5px",
                    fontWeight: 800,
                    whiteSpace: "nowrap",
                  }}
                >
                  {readinessSummary.targetLabel}
                </span>

                {/* Compact Icon-Only Share Button */}
                <button
                  type="button"
                  onClick={handleShareReadinessCard}
                  disabled={sharingCard}
                  aria-label="Share Readiness Card"
                  title="Share Readiness Card (WhatsApp / X)"
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "50%",
                    border: "1px solid rgba(255, 252, 243, 0.2)",
                    background: "rgba(255, 252, 243, 0.1)",
                    color: "#FFFCF3",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    cursor: sharingCard ? "wait" : "pointer",
                    opacity: sharingCard ? 0.6 : 1,
                    transition: "transform 130ms ease, background 150ms ease, opacity 150ms ease",
                  }}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                    <polyline points="16 6 12 2 8 6" />
                    <line x1="12" y1="2" x2="12" y2="15" />
                  </svg>
                </button>
              </div>
            </div>

            {(() => {
              const parts = String(readinessSummary.projectedLabel || "").split("/");
              const mainScore = (parts[0] || "—").trim();
              const denom = parts[1] ? `/ ${parts[1].trim()}` : "";
              const numericMain = parseFloat(mainScore);
              const maxScale = activeTrack === "JAMB" ? 400 : 16;
              const barPct =
                readinessSummary.hasData && Number.isFinite(numericMain)
                  ? Math.max(8, Math.min(100, Math.round((numericMain / maxScale) * 100)))
                  : 0;

              return (
                <>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1.3fr 0.7fr",
                      gap: "12px",
                      alignItems: "end",
                      marginBottom: "14px",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: "12.5px",
                          color: "rgba(255,252,243,0.7)",
                          marginBottom: "5px",
                          fontWeight: 500,
                        }}
                      >
                        {activeTrack === "JAMB" ? "Projected UTME" : "Projected JUPEB"}
                      </div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "baseline",
                          gap: "6px",
                          lineHeight: 1,
                        }}
                      >
                        <span
                          style={{
                            fontSize: "48px",
                            fontWeight: 800,
                            color: "#FAB008",
                            letterSpacing: "-0.035em",
                          }}
                        >
                          {mainScore}
                        </span>
                        {denom && (
                          <span
                            style={{
                              fontSize: "20px",
                              fontWeight: 700,
                              color: "rgba(255, 252, 243, 0.56)",
                              letterSpacing: "-0.015em",
                            }}
                          >
                            {denom}
                          </span>
                        )}
                      </div>
                      {readinessSummary.trendInfo && (
                        <span
                          style={{
                            display: "inline-block",
                            marginTop: "9px",
                            padding: "3px 10px",
                            borderRadius: "999px",
                            fontSize: "11.5px",
                            fontWeight: 800,
                            color: readinessSummary.trendInfo.color,
                            background: readinessSummary.trendInfo.bg,
                          }}
                        >
                          {readinessSummary.trendInfo.label}
                        </span>
                      )}
                    </div>

                    <div style={{ textAlign: "right" }}>
                      <div
                        style={{
                          fontSize: "12.5px",
                          color: "rgba(255,252,243,0.7)",
                          marginBottom: "5px",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "flex-end",
                          gap: "4px",
                          fontWeight: 500,
                        }}
                      >
                        <span>Readiness</span>
                        <InfoTip
                          onDark
                          size={14}
                          title="What is Exam Readiness?"
                          body={`This shows how ready you are for ${activeTrack} right now based on your real practice tests — not just reading notes.`}
                          bullets={
                            activeTrack === "JAMB"
                              ? [
                                  "Full timed mocks count the most because they match the real CBT hall.",
                                  "Quick tests count medium; guided practice counts least.",
                                  "Your projected UTME score out of 400 updates after every test.",
                                ]
                              : [
                                  "Objective tests count for 65% and Theory practice counts for 35%.",
                                  "Full timed mocks count more than quick practice.",
                                  "Your projected JUPEB points (out of 16) include the +1 no-F bonus.",
                                ]
                          }
                        />
                      </div>
                      <div
                        style={{
                          fontSize: "32px",
                          fontWeight: 800,
                          lineHeight: 1.04,
                          letterSpacing: "-0.025em",
                        }}
                      >
                        {readinessSummary.hasData ? (
                          <AnimatedNumber value={readinessSummary.readinessPct} suffix="%" />
                        ) : (
                          "0%"
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Sculptural Gold Score Meter */}
                  <div
                    aria-hidden="true"
                    style={{
                      width: "100%",
                      height: "8px",
                      borderRadius: "999px",
                      background: "rgba(255, 252, 243, 0.12)",
                      overflow: "hidden",
                      marginBottom: "16px",
                    }}
                  >
                    <div
                      style={{
                        width: `${barPct}%`,
                        height: "100%",
                        borderRadius: "999px",
                        background: "linear-gradient(90deg, #FAB008 0%, #FFE082 100%)",
                        boxShadow: barPct > 0 ? "0 0 12px rgba(250, 176, 8, 0.45)" : "none",
                        transition: "width 420ms cubic-bezier(0.22, 1, 0.36, 1)",
                      }}
                    />
                  </div>
                </>
              );
            })()}

            {/* Single Clean Milestone Pill Strip */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "9px",
                background: "rgba(255, 252, 243, 0.08)",
                borderRadius: "16px",
                padding: "11px 14px",
                marginBottom: "16px",
                fontSize: "14px",
                fontWeight: 700,
                color: "#FFFFFF",
              }}
            >
              <BrandTargetIcon size={17} color="#FAB008" />
              <span>{readinessSummary.nextStepLine}</span>
            </div>

            {readinessSummary.topBlocker && (
              <button
                type="button"
                className="cq-nbs-cta"
                onClick={() => {
                  if (onOpenStudyTopic) {
                    onOpenStudyTopic(
                      readinessSummary.topBlocker.subject,
                      readinessSummary.topBlocker.topic
                    );
                  } else if (onPracticeSubject) {
                    onPracticeSubject(readinessSummary.topBlocker.subject);
                  }
                }}
              >
                <span>
                  {readinessSummary.hasData
                    ? `Fix ${readinessSummary.topBlocker.topic}`
                    : `Start ${readinessSummary.topBlocker.subject}`}
                </span>
                <ArrowRightBoldIcon size={19} />
              </button>
            )}

            {shareNote && (
              <div
                style={{
                  marginTop: "10px",
                  textAlign: "center",
                  fontSize: "12.5px",
                  fontWeight: 700,
                  color: "#FAB008",
                }}
              >
                {shareNote}
              </div>
            )}
            <div
              style={{
                marginTop: "12px",
                textAlign: "center",
                fontSize: "11px",
                color: "rgba(255, 252, 243, 0.54)",
                lineHeight: 1.4,
              }}
            >
              Projected scores estimate current readiness as you study — not a guaranteed exam result.
            </div>
          </div>
        </section>

        {/* 3.5 Post-Session Micro-Dopamine Strip + Monthly Prep Chapter + Pre-Exam Report Card */}
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "12px",
            marginBottom: "14px",
          }}
        >
          {/* Answer Speed Card */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid rgba(11, 70, 68, 0.07)",
              borderRadius: "24px",
              padding: "16px 18px",
              boxShadow: "var(--cq-shadow-card)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "4px",
                marginBottom: "6px",
              }}
            >
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "11px",
                  fontWeight: 800,
                  color: "#56645E",
                  letterSpacing: "0.05em",
                }}
              >
                <BrandClockIcon size={14} color="#16684A" />
                <span>ANSWER SPEED</span>
              </div>
              <InfoTip
                size={15}
                title="Answer Speed"
                body={`This is the average number of seconds you spend on each question during timed tests.`}
                bullets={[
                  activeTrack === "JAMB"
                    ? "In JAMB, you have 120 minutes for 180 questions — about 40 seconds per question."
                    : "In JUPEB Objective, aiming under 60 seconds per question keeps you safe.",
                  "Take more timed tests to build speed without rushing.",
                ]}
              />
            </div>
            <div style={{ fontSize: "20px", fontWeight: 800, color: "#0B4644", lineHeight: 1.15 }}>
              {microSignals.avgSecPerQ > 0 ? (
                <AnimatedNumber value={microSignals.avgSecPerQ} suffix="s each" />
              ) : (
                "— sec"
              )}
            </div>
            <div
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color:
                  microSignals.avgSecPerQ > 0 && microSignals.avgSecPerQ <= microSignals.targetSec
                    ? "#16684A"
                    : "#56645E",
                marginTop: "3px",
              }}
            >
              {microSignals.avgSecPerQ > 0
                ? microSignals.avgSecPerQ <= microSignals.targetSec
                  ? `Faster than ${microSignals.targetSec}s goal`
                  : `Aim for under ${microSignals.targetSec}s each`
                : `Goal: under ${microSignals.targetSec}s each`}
            </div>
          </div>

          {/* Best Score & Mastered Topics Card */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid rgba(11, 70, 68, 0.07)",
              borderRadius: "24px",
              padding: "16px 18px",
              boxShadow: "var(--cq-shadow-card)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "4px",
                marginBottom: "6px",
              }}
            >
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "11px",
                  fontWeight: 800,
                  color: "#56645E",
                  letterSpacing: "0.05em",
                }}
              >
                <GoldStarIcon size={14} />
                <span>BEST SCORE</span>
              </div>
              <InfoTip
                size={15}
                title="Your Best Score"
                body="The highest percentage you have scored in a single practice test so far."
                bullets={[
                  "Every time you beat your record, this number jumps up.",
                  "Topics where you score 75% or more turn green as mastered.",
                ]}
              />
            </div>
            <div style={{ fontSize: "20px", fontWeight: 800, color: "#0B4644", lineHeight: 1.15 }}>
              {microSignals.personalBest ? (
                <AnimatedNumber value={microSignals.personalBest.pct} suffix="%" />
              ) : (
                "—"
              )}
            </div>
            <div style={{ fontSize: "12px", fontWeight: 600, color: "#16684A", marginTop: "3px" }}>
              {microSignals.totalMastered > 0
                ? `${microSignals.totalMastered} topic${microSignals.totalMastered === 1 ? "" : "s"} mastered`
                : microSignals.personalBest
                ? microSignals.personalBest.subject
                : "Take 1 test to start"}
            </div>
          </div>
        </section>

        {/* 30-Day Monthly Prep Chapter Tracker + Sacred Pre-Exam Report Card Gate */}
        <section
          style={{
            background: "#FFFFFF",
            border: "1px solid rgba(11, 70, 68, 0.07)",
            borderRadius: "24px",
            padding: "18px 18px",
            marginBottom: "22px",
            boxShadow: "var(--cq-shadow-card)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "10px",
              gap: "8px",
            }}
          >
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                fontSize: "11.5px",
                fontWeight: 800,
                color: "#0B4644",
                letterSpacing: "0.05em",
              }}
            >
              <span>YOUR STUDY PLAN · {daysLeft} DAYS LEFT</span>
              <InfoTip
                size={15}
                title="Your 3-Step Study Plan"
                body={`We break your ${activeTrack} prep into 3 simple stages so you always know what to focus on next.`}
                bullets={[
                  "Step 1 (Fix Weak Topics): Find and fix the topics where you lose marks.",
                  "Step 2 (Reach Your Goal): Push your average score up to your target.",
                  "Step 3 (Exam Speed): Practise full timed papers so you finish before time runs out.",
                ]}
              />
            </div>
            <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#16684A", whiteSpace: "nowrap" }}>
              Step {microSignals.currentPhase} of 3
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px" }}>
            {[
              { id: 1, title: "Fix Weak Topics" },
              { id: 2, title: "Reach Your Goal" },
              { id: 3, title: "Exam Speed" },
            ].map((ph) => {
              const active = microSignals.currentPhase === ph.id;
              const done = microSignals.currentPhase > ph.id;
              return (
                <div
                  key={ph.id}
                  style={{
                    background: active ? "#FFFDF6" : done ? "#E8F3EC" : "#F4F6F3",
                    border: active
                      ? "1.5px solid #FAB008"
                      : done
                      ? "1px solid #C8DFD1"
                      : "1px solid #E4E8E3",
                    borderRadius: "12px",
                    padding: "8px 8px",
                    textAlign: "center",
                  }}
                >
                  <div
                    style={{
                      fontSize: "10px",
                      fontWeight: 800,
                      color: active ? "#D99B00" : done ? "#16684A" : "#56645E",
                    }}
                  >
                    {done ? "✓ DONE" : `STEP ${ph.id}`}
                  </div>
                  <div style={{ fontSize: "12px", fontWeight: 800, color: "#0B4644", marginTop: "2px" }}>
                    {ph.title}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sacred Pre-Exam Report Card Banner (Locked until final 7 days — or previewable by Founder) */}
          <div
            style={{
              marginTop: "12px",
              paddingTop: "12px",
              borderTop: "1px solid #EEF2EE",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "9px", minWidth: 0 }}>
              <BrandShieldCheckIcon size={18} color="#0B4644" />
              <div style={{ fontSize: "12.5px", color: "#56645E", lineHeight: 1.35 }}>
                <strong style={{ color: "#0B4644" }}>Pre-Exam Report Card</strong> ·{" "}
                {daysLeft <= 7
                  ? "Unlocked for exam week!"
                  : `Unlocks 7 days before ${activeTrack}`}
              </div>
            </div>

            {canOpenReportCard && (
              <button
                type="button"
                onClick={() => setShowReportCard(true)}
                style={{
                  background: "#0B4644",
                  color: "#FAB008",
                  border: "none",
                  borderRadius: "999px",
                  padding: "6px 13px",
                  fontSize: "12px",
                  fontWeight: 800,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                {daysLeft <= 7 ? "Open →" : "Preview →"}
              </button>
            )}
          </div>
        </section>

        <PreExamReportCardModal
          open={showReportCard}
          onClose={() => setShowReportCard(false)}
          user={user}
          activeTrack={activeTrack}
          readinessSummary={readinessSummary}
          subjectBreakdown={subjectBreakdown}
          microSignals={microSignals}
          streakDays={streakDays}
        />

        {/* 4. UNIFIED SUBJECT BREAKDOWN + EMBEDDED TOPICS TO FIX */}
        <section
          data-tour="progress-breakdown"
          style={{
            background: "#FFFFFF",
            border: "1px solid rgba(11, 70, 68, 0.07)",
            borderRadius: "28px",
            padding: "22px 20px",
            marginBottom: "22px",
            boxShadow: "var(--cq-shadow-card)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "16px",
            }}
          >
            <h2 className="cq-section-title" style={{ fontSize: "20px", marginBottom: 0 }}>
              Subject breakdown
            </h2>
            {examHistory.length > 0 && onReviewMistakes && (
              <button
                type="button"
                onClick={onReviewMistakes}
                style={{
                  background: "#FDF3D7",
                  border: "1px solid #F2D794",
                  borderRadius: "999px",
                  padding: "5px 12px",
                  color: "#0B4644",
                  fontSize: "12.5px",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                Mistakes →
              </button>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {subjectBreakdown.map((item) => {
              const isEnglish = item.subject === "Use of English";
              const pct = item.accuracy ?? 0;
              const isOpen = expandedSubjects[item.subject] !== false;

              return (
                <div
                  key={item.subject}
                  style={{
                    background: "#F7F9F7",
                    border: "1px solid rgba(11, 70, 68, 0.05)",
                    borderRadius: "20px",
                    padding: "16px",
                  }}
                >
                  <div
                    onClick={() => toggleSubjectExpand(item.subject)}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "10px",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <SubjectIconBadge subject={item.subject} />
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span
                            style={{
                              fontSize: "17px",
                              fontWeight: 800,
                              color: "#0B4644",
                            }}
                          >
                            {item.subject}
                          </span>
                          {item.delta > 0 && (
                            <span
                              style={{
                                fontSize: "11.5px",
                                fontWeight: 800,
                                color: "#16684A",
                                background: "#E6F4EC",
                                padding: "2px 7px",
                                borderRadius: "999px",
                              }}
                            >
                              +{item.delta}%
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: "12.5px", color: "#56645E" }}>
                          {item.sessions > 0
                            ? `${item.sessions} session${item.sessions === 1 ? "" : "s"} · ${item.questionsAnswered} Qs`
                            : "No sessions yet"}
                        </div>
                      </div>
                    </div>

                    <div style={{ textAlign: "right" }}>
                      {item.accuracy !== null ? (
                        <>
                          <div style={{ fontSize: "19px", fontWeight: 800, color: "#0B4644" }}>
                            {item.accuracy}%
                          </div>
                          {activeTrack === "JUPEB" && item.gradeInfo ? (
                            <div style={{ fontSize: "12px", fontWeight: 700, color: "#16684A" }}>
                              Grade {item.gradeInfo.grade} · {item.gradeInfo.points} pts
                            </div>
                          ) : (
                            <div style={{ fontSize: "12px", fontWeight: 700, color: "#16684A" }}>
                              ~{Math.round(item.accuracy)} / 100
                            </div>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onPracticeSubject) onPracticeSubject(item.subject);
                          }}
                          style={{
                            background: "#0B4644",
                            border: "none",
                            borderRadius: "999px",
                            padding: "6px 14px",
                            fontSize: "12.5px",
                            fontWeight: 700,
                            color: "#FFFFFF",
                            cursor: "pointer",
                          }}
                        >
                          Start →
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Subject Progress Bar */}
                  <div
                    style={{
                      width: "100%",
                      height: "8px",
                      borderRadius: "99px",
                      background: "#E3EAE5",
                      overflow: "hidden",
                      marginBottom: "12px",
                    }}
                  >
                    <div
                      style={{
                        width: `${item.accuracy !== null ? Math.max(6, pct) : 0}%`,
                        height: "100%",
                        borderRadius: "99px",
                        background:
                          item.accuracy === null
                            ? "transparent"
                            : isEnglish
                            ? "#FAB008"
                            : "#16684A",
                        transition: "width 300ms ease",
                      }}
                    />
                  </div>

                  {/* Embedded Weak Topics / Next Topic Row */}
                  {isOpen && (
                    <div
                      style={{
                        paddingTop: "10px",
                        borderTop: "1px solid #ECEEEB",
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                      }}
                    >
                      {item.weakTopics.length > 0 ? (
                        item.weakTopics.map((wt) => (
                          <div
                            key={wt.topic}
                            onClick={() =>
                              onOpenStudyTopic &&
                              onOpenStudyTopic(item.subject, wt.topic)
                            }
                            style={{
                              background: "#FFFDF6",
                              border: "1.5px solid #F2D794",
                              borderRadius: "13px",
                              padding: "10px 12px",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: "10px",
                              cursor: "pointer",
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  color: "#8C5800",
                                  textTransform: "uppercase",
                                  letterSpacing: "0.04em",
                                }}
                              >
                                Needs revision · {wt.accuracy}%
                              </div>
                              <div
                                style={{
                                  fontSize: "14.5px",
                                  fontWeight: 700,
                                  color: "#0B4644",
                                  lineHeight: 1.25,
                                }}
                              >
                                {wt.topic}
                              </div>
                            </div>
                            <span
                              style={{
                                background: "#FAB008",
                                color: "#0B4644",
                                borderRadius: "999px",
                                padding: "5px 13px",
                                fontSize: "12px",
                                fontWeight: 800,
                                flexShrink: 0,
                              }}
                            >
                              Fix →
                            </span>
                          </div>
                        ))
                      ) : item.sessions === 0 ? (
                        <div
                          onClick={() =>
                            onOpenStudyTopic &&
                            onOpenStudyTopic(item.subject, item.starterTopic)
                          }
                          style={{
                            background: "#FFFFFF",
                            border: "1px solid #E4E8E3",
                            borderRadius: "13px",
                            padding: "10px 12px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "10px",
                            cursor: "pointer",
                          }}
                        >
                          <div>
                            <div
                              style={{
                                fontSize: "11px",
                                fontWeight: 700,
                                color: "#16684A",
                                letterSpacing: "0.04em",
                                textTransform: "uppercase",
                              }}
                            >
                              Suggested start
                            </div>
                            <div
                              style={{
                                fontSize: "14.5px",
                                fontWeight: 700,
                                color: "#0B4644",
                              }}
                            >
                              {item.starterTopic}
                            </div>
                          </div>
                          <span
                            style={{
                              background: "#E6F4EC",
                              color: "#16684A",
                              borderRadius: "999px",
                              padding: "5px 12px",
                              fontSize: "12px",
                              fontWeight: 800,
                              flexShrink: 0,
                            }}
                          >
                            Study →
                          </span>
                        </div>
                      ) : (
                        <div
                          style={{
                            fontSize: "13px",
                            color: "#16684A",
                            fontWeight: 700,
                          }}
                        >
                          ✓ Strong standing in {item.subject}
                        </div>
                      )}

                      {item.masteredTopics.length > 0 && (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: "6px",
                            marginTop: "2px",
                          }}
                        >
                          {item.masteredTopics.map((mt) => (
                            <span
                              key={mt.topic}
                              style={{
                                background: "#E6F4EC",
                                color: "#16684A",
                                borderRadius: "999px",
                                padding: "2px 9px",
                                fontSize: "11.5px",
                                fontWeight: 700,
                              }}
                            >
                              ✓ {mt.topic}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 4b. Unfinished Lessons — cleanly tucked below Subject Breakdown, zero horizontal overflow */}
        {unfinishedLessons.length > 0 && (
          <section
            style={{
              background: "var(--cq-surface, #FFFFFF)",
              border: "1.5px solid var(--cq-border, #E4E8E3)",
              borderRadius: "22px",
              padding: "18px 16px",
              marginBottom: "22px",
              width: "100%",
              boxSizing: "border-box",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
                marginBottom: "12px",
              }}
            >
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "var(--cq-emerald, #16684A)",
                  minWidth: 0,
                }}
              >
                Pick Up Where You Paused
              </span>
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "var(--cq-muted, #56645E)",
                  flexShrink: 0,
                  whiteSpace: "nowrap",
                }}
              >
                {unfinishedLessons.length} saved
              </span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", width: "100%" }}>
              {unfinishedLessons.slice(0, 4).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onOpenStudyTopic && onOpenStudyTopic(item.subject, item.topicTitle || item.topicId)}
                  style={{
                    width: "100%",
                    maxWidth: "100%",
                    boxSizing: "border-box",
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr) auto",
                    alignItems: "center",
                    gap: "10px",
                    padding: "11px 12px",
                    borderRadius: "14px",
                    border: "1px solid var(--cq-border, #E4E8E3)",
                    background: "var(--cq-surface-soft, #FBF8ED)",
                    cursor: "pointer",
                    textAlign: "left",
                    overflow: "hidden",
                    fontFamily: "var(--cq-font, 'Onest', sans-serif)",
                  }}
                >
                  <div style={{ minWidth: 0, overflow: "hidden" }}>
                    <div
                      style={{
                        fontSize: "14px",
                        fontWeight: 800,
                        color: "var(--cq-ink, #0B4644)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {item.topicTitle || item.subject}
                    </div>
                    <div
                      style={{
                        fontSize: "12px",
                        color: "var(--cq-muted, #56645E)",
                        marginTop: "2px",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {item.subject} · {typeof item.slideIdx === "number" && item.slideIdx > 0 ? `Slide ${item.slideIdx + 1}` : "Started"}
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: "12px",
                      fontWeight: 800,
                      color: "#0B4644",
                      background: "#FAB008",
                      padding: "6px 11px",
                      borderRadius: "999px",
                      whiteSpace: "nowrap",
                      flexShrink: 0,
                    }}
                  >
                    Resume →
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 5. Recent Sessions History */}
        {examHistory.length > 0 && (
          <section
            style={{
              background: "#FFFFFF",
              border: "1px solid #E4E8E3",
              borderRadius: "22px",
              padding: "20px",
            }}
          >
            <h2 className="cq-section-title" style={{ fontSize: "20px", marginBottom: "14px" }}>
              Recent sessions
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {[...examHistory]
                .reverse()
                .slice(0, 8)
                .map((sess, idx) => (
                  <div
                    key={sess.id || idx}
                    style={{
                      background: "#F4F6F3",
                      borderRadius: "14px",
                      padding: "13px 16px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "15.5px", fontWeight: 700, color: "#0B4644" }}>
                        {sess.subject}
                      </div>
                      <div style={{ fontSize: "12.5px", color: "#56645E" }}>
                        {sess.correct ?? sess.score ?? 0}/{sess.total || 0} correct ·{" "}
                        {sess.date
                          ? new Date(sess.date).toLocaleDateString("en-NG", {
                              day: "numeric",
                              month: "short",
                            })
                          : "Recent"}
                      </div>
                    </div>
                    <div
                      style={{
                        fontSize: "17px",
                        fontWeight: 800,
                        color: (sess.pct || 0) >= 60 ? "#16684A" : "#8C5800",
                      }}
                    >
                      {sess.pct || 0}%
                    </div>
                  </div>
                ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
