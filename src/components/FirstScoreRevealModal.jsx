import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { QMascotImage } from "./CrediQIcons";

/**
 * FirstScoreRevealModal
 * The "WOW" payoff right after a new student finishes their first 5-question Guided Practice.
 * Animates their real projected JAMB (/400) or JUPEB (/16) score, pinpoints their #1 weak topic,
 * and prompts guests to save their score free (Value Before Identity) or takes logged-in users
 * straight to fixing their weak topic / viewing Progress.
 */
export default function FirstScoreRevealModal({
  result,
  examTrack = "JAMB",
  isGuest = false,
  onSaveScore,
  onFixWeakTopic,
  onViewProgress,
}) {
  const isJupeb = String(examTrack || "JAMB").toUpperCase() === "JUPEB";
  const pct = Math.max(0, Math.min(100, Number(result?.pct ?? 0)));
  const correct = Number(result?.correct ?? 0);
  const total = Math.max(1, Number(result?.total ?? 5));
  const subject = result?.subject || (isJupeb ? "Physics" : "Use of English");
  const topWeak = Array.isArray(result?.wrongTopics) && result.wrongTopics.length > 0
    ? result.wrongTopics[0]
    : null;

  // Projected starting score from first 5-question diagnostic
  const targetScore = isJupeb
    ? Math.max(4, Math.min(16, Math.round((pct / 100) * 15) + (pct >= 40 ? 1 : 0)))
    : Math.max(140, Math.min(380, Math.round(140 + (pct / 100) * 220)));

  const [displayScore, setDisplayScore] = useState(0);

  useEffect(() => {
    let frame = 0;
    const totalFrames = 56;
    const startDelay = setTimeout(() => {
      const timer = setInterval(() => {
        frame += 1;
        const ease = 1 - Math.pow(1 - Math.min(1, frame / totalFrames), 3);
        setDisplayScore(Math.round(targetScore * ease));
        if (frame >= totalFrames) clearInterval(timer);
      }, 24);
      return () => clearInterval(timer);
    }, 220);
    return () => clearTimeout(startDelay);
  }, [targetScore]);

  const scoreText = isJupeb ? `${displayScore} / 16` : `${displayScore} / 400`;
  const finalScoreLabel = isJupeb ? `${targetScore}/16` : `${targetScore}/400`;

  const handleShareWhatsApp = () => {
    const shareMsg = isJupeb
      ? `Just checked my real JUPEB readiness score on CrediQ — starting at ${finalScoreLabel} pts (${correct}/${total} in ${subject}). Check yours free in Chrome: https://crediq.com.ng/?ref=WA_SCORE_SHARE`
      : `Just checked my real JAMB 2027 readiness score on CrediQ — starting at ${finalScoreLabel} (${correct}/${total} in ${subject}). Check yours free in Chrome: https://crediq.com.ng/?ref=WA_SCORE_SHARE`;
    window.open(`https://wa.me/?text=${encodeURIComponent(shareMsg)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 280,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background:
          "radial-gradient(circle at 80% 18%, rgba(250,176,8,0.20) 0%, rgba(12,78,66,0.45) 45%, #031F1E 100%)",
        padding: "20px 16px",
        overflowY: "auto",
        fontFamily: "'Onest', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      <motion.div
        initial={{ y: 40, scale: 0.94, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 280, damping: 24 }}
        style={{
          width: "100%",
          maxWidth: 430,
          borderRadius: 30,
          padding: "26px 22px 22px",
          background: "rgba(6, 36, 34, 0.92)",
          border: "2px solid rgba(250, 176, 8, 0.55)",
          boxShadow: "0 30px 80px rgba(0,0,0,0.58)",
          color: "#FFFDF8",
          textAlign: "center",
        }}
      >
        <motion.div
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          style={{
            width: 108,
            height: 108,
            margin: "0 auto 8px",
            filter: "drop-shadow(0 14px 24px rgba(0,0,0,0.45))",
          }}
        >
          <QMascotImage
            pose={pct >= 60 ? "celebration" : "proud"}
            size={256}
            alt="Q revealing your first readiness score"
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        </motion.div>

        <div
          style={{
            display: "inline-block",
            padding: "5px 13px",
            borderRadius: 999,
            background: "rgba(250,176,8,0.16)",
            border: "1px solid rgba(250,176,8,0.45)",
            color: "#FAB008",
            fontSize: 11.5,
            fontWeight: 800,
            letterSpacing: "0.09em",
            textTransform: "uppercase",
            marginBottom: 10,
          }}
        >
          YOUR STARTING {isJupeb ? "JUPEB" : "JAMB"} SCORE
        </div>

        <div
          style={{
            fontSize: 56,
            fontWeight: 900,
            lineHeight: 1.0,
            color: "#FAB008",
            letterSpacing: "-0.04em",
            marginBottom: 6,
            textShadow: "0 10px 28px rgba(250,176,8,0.28)",
          }}
        >
          {scoreText}
        </div>

        <div
          style={{
            fontSize: 13.5,
            fontWeight: 700,
            color: "rgba(255,253,248,0.78)",
            marginBottom: 18,
          }}
        >
          {correct} of {total} right in {subject} · Now you know where you actually stand.
        </div>

        {/* Exact Weak-Topic Diagnosis Card (Reveals cleanly after score finishes rolling!) */}
        {topWeak ? (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.1, duration: 0.45, ease: "easeOut" }}
            style={{
              background: "rgba(239, 68, 68, 0.14)",
              border: "1.5px solid rgba(248, 113, 113, 0.55)",
              borderRadius: 18,
              padding: "14px 16px",
              textAlign: "left",
              marginBottom: 20,
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 900,
                letterSpacing: "0.08em",
                color: "#FCA5A5",
                textTransform: "uppercase",
                marginBottom: 4,
              }}
            >
              ⚠ #1 SCORE BLOCKER FOUND
            </div>
            <div style={{ fontSize: 16, fontWeight: 800, color: "#FFFDF8", marginBottom: 4 }}>
              {topWeak}
            </div>
            <div style={{ fontSize: 13, color: "rgba(255,253,248,0.80)", lineHeight: 1.4 }}>
              This is the exact topic pulling your {subject} score down. Fix it first and watch your score jump.
            </div>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.1, duration: 0.45, ease: "easeOut" }}
            style={{
              background: "rgba(16, 185, 129, 0.15)",
              border: "1.5px solid rgba(52, 211, 153, 0.5)",
              borderRadius: 18,
              padding: "14px 16px",
              textAlign: "left",
              marginBottom: 20,
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 900,
                letterSpacing: "0.08em",
                color: "#6EE7B7",
                textTransform: "uppercase",
                marginBottom: 4,
              }}
            >
              🔥 SHARP START IN {subject.toUpperCase()}
            </div>
            <div style={{ fontSize: 13.5, color: "rgba(255,253,248,0.86)", lineHeight: 1.45 }}>
              You nailed all {total} questions! Save this score and test your remaining subjects so CrediQ can lock in your full {isJupeb ? "/16" : "/400"} readiness.
            </div>
          </motion.div>
        )}

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.55, duration: 0.4, ease: "easeOut" }}
        >

        {isGuest ? (
          <>
            <button
              type="button"
              onClick={() => onSaveScore && onSaveScore(finalScoreLabel)}
              style={{
                width: "100%",
                height: 54,
                borderRadius: 16,
                border: "none",
                background: "#FAB008",
                color: "#042F2E",
                fontFamily: "'Onest', sans-serif",
                fontSize: 16,
                fontWeight: 900,
                cursor: "pointer",
                boxShadow: "0 14px 30px rgba(250,176,8,0.34)",
                marginBottom: 10,
              }}
            >
              Save My {finalScoreLabel} Score Free →
            </button>
            <button
              type="button"
              onClick={() => onViewProgress && onViewProgress()}
              style={{
                background: "none",
                border: "none",
                color: "rgba(255,253,248,0.70)",
                fontFamily: "'Onest', sans-serif",
                fontSize: 13.5,
                fontWeight: 600,
                cursor: "pointer",
                padding: "6px 12px",
              }}
            >
              Continue to my Readiness dashboard
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() =>
                topWeak && onFixWeakTopic
                  ? onFixWeakTopic(subject, topWeak)
                  : onViewProgress && onViewProgress()
              }
              style={{
                width: "100%",
                height: 54,
                borderRadius: 16,
                border: "none",
                background: "#FAB008",
                color: "#042F2E",
                fontFamily: "'Onest', sans-serif",
                fontSize: 16,
                fontWeight: 900,
                cursor: "pointer",
                boxShadow: "0 14px 30px rgba(250,176,8,0.34)",
                marginBottom: 10,
              }}
            >
              {topWeak ? `Fix "${topWeak}" Now →` : "See Full Readiness Dashboard →"}
            </button>
            <button
              type="button"
              onClick={() => onViewProgress && onViewProgress()}
              style={{
                background: "none",
                border: "none",
                color: "rgba(255,253,248,0.72)",
                fontFamily: "'Onest', sans-serif",
                fontSize: 13.5,
                fontWeight: 600,
                cursor: "pointer",
                padding: "6px 12px",
              }}
            >
              See Full Readiness Breakdown
            </button>
          </>
        )}
        <button
          type="button"
          onClick={handleShareWhatsApp}
          style={{
            width: "100%",
            height: 44,
            borderRadius: 14,
            border: "1px solid rgba(255,253,248,0.22)",
            background: "rgba(255,253,248,0.08)",
            color: "#FFFDF8",
            fontFamily: "'Onest', sans-serif",
            fontSize: 13.5,
            fontWeight: 700,
            cursor: "pointer",
            marginTop: 8,
          }}
        >
          Share My {finalScoreLabel} Score on WhatsApp ↗
        </button>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
