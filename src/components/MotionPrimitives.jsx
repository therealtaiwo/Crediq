import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

// Shared CrediQ editorial motion physics
export const CQ_EASE = [0.22, 1, 0.36, 1];

export const CQ_SPRING = {
  snappy: { type: "spring", stiffness: 460, damping: 32, mass: 0.8 },
  bouncy: { type: "spring", stiffness: 420, damping: 20, mass: 0.75 },
  gentle: { type: "spring", stiffness: 280, damping: 28, mass: 0.9 },
  tactile: { type: "spring", stiffness: 520, damping: 24, mass: 0.65 },
};

function safeVibrate(pattern) {
  try {
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(pattern);
    }
  } catch {}
}

/**
 * Smoothly animates a numeric value using requestAnimationFrame with ease-out quartic curve.
 */
export function AnimatedNumber({
  value = 0,
  duration = 900,
  delay = 0,
  prefix = "",
  suffix = "",
  decimals = 0,
  hapticTicks = false,
  className = "",
  style = {},
}) {
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [display, setDisplay] = useState(0);
  const fromRef = useRef(0);

  useEffect(() => {
    const startVal = fromRef.current;
    const diff = target - startVal;
    if (diff === 0) {
      setDisplay(target);
      return;
    }

    if (
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      fromRef.current = target;
      setDisplay(target);
      return;
    }

    let rafId = 0;
    let delayTimer = 0;
    let lastTickMilestone = 0;

    const startAnim = () => {
      const startTime = performance.now();
      const tick = (now) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / duration);
        const eased = 1 - Math.pow(1 - t, 4);
        const current = startVal + diff * eased;
        setDisplay(current);

        if (hapticTicks) {
          const milestone = Math.floor(t * 5);
          if (milestone > lastTickMilestone) {
            lastTickMilestone = milestone;
            safeVibrate(8);
          }
        }

        if (t < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          fromRef.current = target;
          setDisplay(target);
        }
      };
      rafId = requestAnimationFrame(tick);
    };

    if (delay > 0) {
      delayTimer = window.setTimeout(startAnim, delay);
    } else {
      startAnim();
    }

    return () => {
      if (delayTimer) clearTimeout(delayTimer);
      cancelAnimationFrame(rafId);
    };
  }, [target, duration, delay, hapticTicks]);

  const formatted =
    decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString();

  return (
    <span
      className={className}
      style={{ fontVariantNumeric: "tabular-nums", ...style }}
    >
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

export function StaggerContainer({ children, className = "", style = {}, delay = 0.02 }) {
  return (
    <motion.div
      className={className}
      style={style}
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.045,
            delayChildren: delay,
          },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className = "", style = {} }) {
  return (
    <motion.div
      className={className}
      style={style}
      variants={{
        hidden: { opacity: 0, y: 12, scale: 0.985 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.32, ease: CQ_EASE },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

/**
 * 1. CINEMATIC 3-BEAT SCHOLAR WALKOUT (Onboarding Personal Brief)
 * Paced like a movie trailer — zero clutter, one emotional truth per beat:
 *   Beat 0 (0.0s - 2.1s): Giant Days-to-Exam lock-in
 *   Beat 1 (2.1s - 4.3s): Personal relief — "No 6-hour nights. Just 35 mins a day."
 *   Beat 2 (4.3s+):       3D metallic-shimmer CrediQ Scholar Pass walkout + "Begin Day 1 →"
 * User can tap anywhere during Beats 0–1 to jump ahead, and Beat 2 waits for their tap.
 */
export function PlanRevealCinema({
  learnerName = "Scholar",
  prepMode = "JUPEB",
  examLabel = "JUPEB",
  daysLeft = 180,
  jambDaysLeft = 129,
  jupebDaysLeft = 237,
  jambSubjects = [],
  jupebSubjects = [],
  subjects = [],
  saving = false,
  onComplete,
  mascotReady = null,
}) {
  const [beat, setBeat] = useState(0); // 0 -> 1 -> 2

  const firstName = (learnerName || "Scholar").trim().split(/\s+/)[0];
  const isJupebOnly = prepMode === "JUPEB" || (!prepMode && examLabel === "JUPEB");
  const isBoth = prepMode === "BOTH" || examLabel.includes("+");
  const activeDays = isJupebOnly ? jupebDaysLeft || daysLeft : jambDaysLeft || daysLeft;

  const dailyMins = isBoth
    ? activeDays < 100
      ? 55
      : 45
    : isJupebOnly
    ? activeDays < 110
      ? 50
      : activeDays < 180
      ? 40
      : 35
    : activeDays < 90
    ? 45
    : 30;

  const targetMetric = isJupebOnly
    ? "16 pts"
    : isBoth
    ? "400 + 16"
    : "300+";
  const targetLabel = isJupebOnly
    ? "200L DIRECT ENTRY"
    : isBoth
    ? "UTME + JUPEB"
    : "UTME TARGET";

  const displaySubjects =
    isJupebOnly && jupebSubjects.length > 0
      ? jupebSubjects.slice(0, 3)
      : subjects.slice(0, 4);

  useEffect(() => {
    if (beat >= 2) return;
    const ms = beat === 0 ? 2150 : 2250;
    const t = setTimeout(() => {
      safeVibrate(beat === 0 ? 12 : [14, 35, 22]);
      setBeat((b) => Math.min(2, b + 1));
    }, ms);
    return () => clearTimeout(t);
  }, [beat]);

  const handleStageTap = () => {
    if (beat < 2) {
      safeVibrate(10);
      setBeat((b) => Math.min(2, b + 1));
    }
  };

  return (
    <div
      onClick={handleStageTap}
      style={{
        minHeight: "100dvh",
        width: "100%",
        background: beat < 2 ? "#062B29" : "#FAF7F0",
        color: beat < 2 ? "#FAF7F0" : "#083A38",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "24px 22px 34px",
        fontFamily: "'Onest', sans-serif",
        boxSizing: "border-box",
        transition: "background 0.55s cubic-bezier(0.22, 1, 0.36, 1), color 0.45s ease",
        position: "relative",
        overflow: "hidden",
        cursor: beat < 2 ? "pointer" : "default",
      }}
    >
      {/* Subtle Ambient Gold Cinema Glow during Beats 0 & 1 */}
      {beat < 2 && (
        <motion.div
          animate={{ opacity: [0.16, 0.28, 0.16], scale: [0.96, 1.04, 0.96] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
          style={{
            position: "absolute",
            top: "26%",
            left: "50%",
            width: "340px",
            height: "340px",
            marginLeft: "-170px",
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(250,176,8,0.28) 0%, rgba(6,43,41,0) 70%)",
            pointerEvents: "none",
          }}
        />
      )}

      {/* Minimal 3-Bar Story Progress Indicator */}
      <div
        style={{
          width: "100%",
          maxWidth: "390px",
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: "7px",
          position: "relative",
          zIndex: 2,
        }}
      >
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            style={{
              height: "3px",
              borderRadius: "999px",
              background:
                beat < 2 ? "rgba(250, 247, 240, 0.16)" : "rgba(8, 58, 56, 0.12)",
              overflow: "hidden",
            }}
          >
            <motion.div
              initial={false}
              animate={{ width: beat > idx ? "100%" : beat === idx ? "100%" : "0%" }}
              transition={{
                duration: beat === idx && idx < 2 ? 2.1 : 0.35,
                ease: "linear",
              }}
              style={{
                height: "100%",
                background: idx === 2 ? "#083A38" : "#FAB008",
              }}
            />
          </div>
        ))}
      </div>

      {/* Center Cinema Stage */}
      <div
        style={{
          width: "100%",
          maxWidth: "396px",
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          zIndex: 2,
          perspective: "1100px",
        }}
      >
        <AnimatePresence mode="wait">
          {/* BEAT 0: THE COUNTDOWN HORIZON (4 words total) */}
          {beat === 0 && (
            <motion.div
              key="beat-days"
              initial={{ opacity: 0, scale: 0.9, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 1.06, y: -16 }}
              transition={{ duration: 0.42, ease: CQ_EASE }}
              style={{ textAlign: "center", width: "100%" }}
            >
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 800,
                  letterSpacing: "0.2em",
                  color: "#FAB008",
                  textTransform: "uppercase",
                  marginBottom: "14px",
                }}
              >
                {examLabel}
              </div>
              <div
                style={{
                  fontSize: "88px",
                  fontWeight: 800,
                  lineHeight: 0.94,
                  letterSpacing: "-0.045em",
                  color: "#FAF7F0",
                  marginBottom: "14px",
                }}
              >
                <AnimatedNumber value={activeDays} duration={950} hapticTicks={true} />
                <span style={{ color: "#FAB008" }}>.</span>
              </div>
              <div
                style={{
                  fontSize: "21px",
                  fontWeight: 600,
                  color: "rgba(250, 247, 240, 0.82)",
                  letterSpacing: "-0.015em",
                }}
              >
                {isBoth
                  ? `days to UTME · ${jupebDaysLeft} to JUPEB`
                  : `days until ${isJupebOnly ? "JUPEB" : "UTME"}`}
              </div>
            </motion.div>
          )}

          {/* BEAT 1: THE RELIEF — PERSONAL & HUMAN (9 words total) */}
          {beat === 1 && (
            <motion.div
              key="beat-mins"
              initial={{ opacity: 0, scale: 0.92, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 1.05, y: -18 }}
              transition={{ duration: 0.44, ease: CQ_EASE }}
              style={{ textAlign: "center", width: "100%" }}
            >
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08, duration: 0.35 }}
                style={{
                  fontSize: "16.5px",
                  fontWeight: 600,
                  color: "rgba(250, 247, 240, 0.72)",
                  marginBottom: "18px",
                }}
              >
                No 6-hour nights, {firstName}.
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scale: 0.82 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.16, ...CQ_SPRING.bouncy }}
                style={{
                  fontSize: "76px",
                  fontWeight: 800,
                  lineHeight: 0.95,
                  letterSpacing: "-0.04em",
                  color: "#FAB008",
                  marginBottom: "14px",
                }}
              >
                {dailyMins}
                <span style={{ fontSize: "34px", fontWeight: 700, marginLeft: "6px", color: "#FAF7F0" }}>
                  mins
                </span>
              </motion.div>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.34, duration: 0.35 }}
                style={{
                  fontSize: "21px",
                  fontWeight: 600,
                  color: "#FAF7F0",
                  letterSpacing: "-0.015em",
                }}
              >
                a day is all it takes.
              </motion.div>
            </motion.div>
          )}

          {/* BEAT 2: THE WALKOUT SCHOLAR CARD (Iconic 3D Tilt + Gold Shimmer Sweep) */}
          {beat === 2 && (
            <motion.div
              key="beat-card"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.35 }}
              style={{ width: "100%" }}
            >
              {/* 3D Walkout Card */}
              <motion.div
                initial={{ opacity: 0, rotateX: 24, rotateY: -10, scale: 0.86, y: 38 }}
                animate={{ opacity: 1, rotateX: 0, rotateY: 0, scale: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 210, damping: 20 }}
                style={{
                  position: "relative",
                  overflow: "hidden",
                  background: "linear-gradient(155deg, #09423F 0%, #062B29 62%, #041F1E 100%)",
                  borderRadius: "28px",
                  padding: "26px 24px 24px",
                  color: "#FAF7F0",
                  border: "1px solid rgba(250, 176, 8, 0.38)",
                  boxShadow: "0 28px 56px rgba(6, 43, 41, 0.28), 0 0 0 1px rgba(250,247,240,0.06) inset",
                  marginBottom: "24px",
                }}
              >
                {/* Metallic Gold Shimmer Sweep across Card */}
                <motion.div
                  initial={{ x: "-140%" }}
                  animate={{ x: "240%" }}
                  transition={{ duration: 1.25, delay: 0.32, ease: "easeInOut" }}
                  style={{
                    position: "absolute",
                    top: 0,
                    bottom: 0,
                    width: "46%",
                    background:
                      "linear-gradient(105deg, rgba(250,176,8,0) 0%, rgba(250,176,8,0.22) 50%, rgba(250,176,8,0) 100%)",
                    transform: "skewX(-20deg)",
                    pointerEvents: "none",
                  }}
                />

                {/* Top Card Header */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: "22px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "10.5px",
                      fontWeight: 800,
                      letterSpacing: "0.18em",
                      color: "#FAB008",
                    }}
                  >
                    CREDIQ SCHOLAR PASS
                  </span>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 700,
                      color: "rgba(250,247,240,0.62)",
                      letterSpacing: "0.06em",
                    }}
                  >
                    {examLabel}
                  </span>
                </div>

                {/* Scholar Name + Mascot */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                    marginBottom: "26px",
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: "34px",
                        fontWeight: 800,
                        letterSpacing: "-0.03em",
                        lineHeight: 1.06,
                        color: "#FAF7F0",
                      }}
                    >
                      {firstName}
                      <span style={{ color: "#FAB008" }}>.</span>
                    </div>
                    <div
                      style={{
                        fontSize: "13px",
                        fontWeight: 600,
                        color: "rgba(250, 247, 240, 0.68)",
                        marginTop: "5px",
                      }}
                    >
                      {isJupebOnly
                        ? "12 Course Units · MCQ & Theory"
                        : isBoth
                        ? "Unified UTME & Direct Entry"
                        : "4 Subjects · 180 Questions"}
                    </div>
                  </div>
                  {mascotReady && (
                    <motion.div
                      initial={{ scale: 0.75, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.25, ...CQ_SPRING.snappy }}
                      style={{ width: "68px", height: "68px", flexShrink: 0 }}
                    >
                      {mascotReady}
                    </motion.div>
                  )}
                </div>

                {/* 3 Iconic Card Stats (Clean Hairline Row) */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr 1fr",
                    borderTop: "1px solid rgba(250,247,240,0.14)",
                    borderBottom: "1px solid rgba(250,247,240,0.14)",
                    padding: "16px 0",
                    marginBottom: "18px",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "22px", fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
                      {activeDays}d
                    </div>
                    <div style={{ fontSize: "9.5px", fontWeight: 700, letterSpacing: "0.09em", color: "rgba(250,247,240,0.55)", marginTop: "3px" }}>
                      COUNTDOWN
                    </div>
                  </div>
                  <div style={{ textAlign: "center", borderLeft: "1px solid rgba(250,247,240,0.12)", borderRight: "1px solid rgba(250,247,240,0.12)" }}>
                    <div style={{ fontSize: "22px", fontWeight: 800, color: "#FAB008", fontVariantNumeric: "tabular-nums" }}>
                      {dailyMins}m
                    </div>
                    <div style={{ fontSize: "9.5px", fontWeight: 700, letterSpacing: "0.09em", color: "rgba(250,247,240,0.55)", marginTop: "3px" }}>
                      PER DAY
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "20px", fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
                      {targetMetric}
                    </div>
                    <div style={{ fontSize: "9.5px", fontWeight: 700, letterSpacing: "0.08em", color: "rgba(250,247,240,0.55)", marginTop: "3px" }}>
                      {targetLabel}
                    </div>
                  </div>
                </div>

                {/* Clean Subject Line (Zero Pill Soup) */}
                <div
                  style={{
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "rgba(250, 247, 240, 0.86)",
                    lineHeight: 1.5,
                  }}
                >
                  {displaySubjects.map((s, idx) => (
                    <span key={s}>
                      {s}
                      {idx < displaySubjects.length - 1 && (
                        <span style={{ color: "#FAB008", margin: "0 7px" }}>·</span>
                      )}
                    </span>
                  ))}
                </div>
              </motion.div>

              {/* One Crisp Architectural Action Button */}
              <motion.button
                type="button"
                disabled={saving}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.28, duration: 0.35, ease: CQ_EASE }}
                onClick={(e) => {
                  e.stopPropagation();
                  safeVibrate(14);
                  onComplete && onComplete();
                }}
                className="btn-press"
                style={{
                  width: "100%",
                  height: "56px",
                  borderRadius: "16px",
                  border: "none",
                  background: "#083A38",
                  color: "#FAF7F0",
                  fontSize: "16.5px",
                  fontWeight: 800,
                  cursor: saving ? "wait" : "pointer",
                  fontFamily: "'Onest', sans-serif",
                  boxShadow: "0 14px 28px rgba(8, 58, 56, 0.18)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "10px",
                }}
              >
                <span>{saving ? "Opening Classroom…" : "Begin Day 1"}</span>
                <span style={{ color: "#FAB008" }}>→</span>
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Subtle Tap Cue on Beats 0 & 1 */}
      <div
        style={{
          height: "20px",
          fontSize: "12px",
          fontWeight: 600,
          color: beat < 2 ? "rgba(250, 247, 240, 0.38)" : "transparent",
          letterSpacing: "0.04em",
          position: "relative",
          zIndex: 2,
        }}
      >
        Tap to continue
      </div>
    </div>
  );
}

/**
 * 2. STUDY LOADER: THE FOCUS DESK (~2.6s Editorial Pace)
 */
export function ClassroomSketchLoader({
  courseLabel = "STUDY CLASSROOM",
  topicTitle = "Your Topic",
  mascot = null,
}) {
  return (
    <div
      style={{
        minHeight: "86dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 20px",
        background: "#FAF7F0",
        fontFamily: "'Onest', sans-serif",
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: CQ_EASE }}
        style={{ width: "100%", maxWidth: "400px" }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "12px",
            padding: "0 2px",
          }}
        >
          <span
            style={{
              fontSize: "11px",
              fontWeight: 800,
              letterSpacing: "0.1em",
              color: "#5C5A54",
              textTransform: "uppercase",
            }}
          >
            {courseLabel}
          </span>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "11px",
              fontWeight: 800,
              letterSpacing: "0.06em",
              color: "#083A38",
            }}
          >
            <span style={{ width: "6px", height: "6px", borderRadius: "999px", background: "#FAB008" }} />
            PREPARING LESSON
          </span>
        </div>

        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #ECE7DB",
            borderRadius: "24px",
            padding: "22px 20px 20px",
            boxShadow: "0 18px 40px rgba(8, 58, 56, 0.06)",
            marginBottom: "16px",
          }}
        >
          <div
            style={{
              background: "#062B29",
              borderRadius: "16px",
              padding: "16px 14px",
              marginBottom: "18px",
              position: "relative",
              overflow: "hidden",
            }}
          >
            <svg viewBox="0 0 340 132" width="100%" height="auto" style={{ display: "block" }}>
              <line x1="28" y1="18" x2="28" y2="112" stroke="rgba(250,247,240,0.22)" strokeWidth="1.25" />
              <line x1="28" y1="112" x2="312" y2="112" stroke="rgba(250,247,240,0.22)" strokeWidth="1.25" />
              <line x1="28" y1="64" x2="312" y2="64" stroke="rgba(250,247,240,0.08)" strokeWidth="1" strokeDasharray="3 4" />
              <motion.path
                d="M 34 104 C 98 20, 174 92, 232 48 S 292 26, 308 32"
                fill="none"
                stroke="#FAB008"
                strokeWidth="3.2"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0.45 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 1.9, ease: "easeInOut" }}
              />
              <motion.line
                x1="70"
                y1="96"
                x2="188"
                y2="34"
                stroke="rgba(250,247,240,0.45)"
                strokeWidth="1.4"
                strokeDasharray="4 4"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.65, duration: 0.45 }}
              />
              {[
                { cx: 112, cy: 56, delay: 0.55 },
                { cx: 214, cy: 60, delay: 1.05 },
                { cx: 306, cy: 32, delay: 1.55 },
              ].map((pt, idx) => (
                <motion.circle
                  key={idx}
                  cx={pt.cx}
                  cy={pt.cy}
                  r="5"
                  fill="#FAF7F0"
                  stroke="#062B29"
                  strokeWidth="2"
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: pt.delay, ...CQ_SPRING.snappy }}
                />
              ))}
            </svg>
          </div>

          <h2
            style={{
              fontSize: "21px",
              fontWeight: 800,
              color: "#083A38",
              letterSpacing: "-0.02em",
              lineHeight: 1.24,
              margin: "0 0 8px",
            }}
          >
            {topicTitle}
            <span style={{ color: "#FAB008" }}>.</span>
          </h2>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              paddingTop: "12px",
              borderTop: "1px solid #ECE7DB",
            }}
          >
            {mascot && (
              <div style={{ width: "44px", height: "44px", flexShrink: 0 }}>
                {mascot}
              </div>
            )}
            <div style={{ fontSize: "13.5px", lineHeight: 1.46, color: "#5C5A54", fontWeight: 500 }}>
              Q is laying out the core rules and worked steps.
            </div>
          </div>
        </div>

        <div
          style={{
            width: "100%",
            height: "3px",
            borderRadius: "999px",
            background: "#ECE7DB",
            overflow: "hidden",
          }}
        >
          <motion.div
            initial={{ width: "8%" }}
            animate={{ width: "100%" }}
            transition={{ duration: 2.5, ease: "easeInOut" }}
            style={{ height: "100%", borderRadius: "999px", background: "#083A38" }}
          />
        </div>
      </motion.div>
    </div>
  );
}

/**
 * 3. MINIMALIST CINEMATIC PRE-TEST FOCUS ROOM (Zero Clutter)
 * Pure open space, giant editorial subject title, one calm focus line, and instant tap-to-begin.
 */
export function ExamDeskBriefLoader({
  learnerName = "",
  examTrack = "JUPEB",
  paperFormat = "objective",
  daysLeft = 180,
  subject = "Physics",
  questionCountLabel = "30",
  timeLabel = "25m",
  onStartNow = null,
  mascot = null,
}) {
  useEffect(() => {
    const t = setTimeout(() => safeVibrate(10), 220);
    return () => clearTimeout(t);
  }, []);

  const cleanFirst =
    learnerName &&
    learnerName.trim() &&
    !["scholar", "student", "learner", "guest"].includes(learnerName.trim().toLowerCase())
      ? learnerName.trim().split(/\s+/)[0]
      : "";

  return (
    <div
      style={{
        minHeight: "88dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "28px 24px",
        background: "#FAF7F0",
        fontFamily: "'Onest', sans-serif",
        textAlign: "center",
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.38, ease: CQ_EASE }}
        style={{ width: "100%", maxWidth: "360px", display: "flex", flexDirection: "column", alignItems: "center" }}
      >
        {/* Minimal Mascot with Calm Gold Pulse Ring */}
        {mascot && (
          <div
            style={{
              position: "relative",
              width: "84px",
              height: "84px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: "22px",
            }}
          >
            <motion.div
              animate={{ scale: [1, 1.12, 1], opacity: [0.35, 0.7, 0.35] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
              style={{
                position: "absolute",
                inset: "-6px",
                borderRadius: "50%",
                border: "1.5px solid #FAB008",
              }}
            />
            <div style={{ width: "68px", height: "68px" }}>{mascot}</div>
          </div>
        )}

        {/* Quiet Single-Line Spec */}
        <div
          style={{
            fontSize: "11px",
            fontWeight: 800,
            letterSpacing: "0.14em",
            color: "#5C5A54",
            textTransform: "uppercase",
            marginBottom: "10px",
          }}
        >
          {examTrack} · {questionCountLabel} · {timeLabel}
        </div>

        {/* Giant Editorial Subject */}
        <h2
          style={{
            fontSize: "40px",
            fontWeight: 800,
            color: "#083A38",
            letterSpacing: "-0.035em",
            lineHeight: 1.06,
            margin: "0 0 12px",
          }}
        >
          {subject}
          <span style={{ color: "#FAB008" }}>.</span>
        </h2>

        {/* Single Human Focus Whisper */}
        <p
          style={{
            fontSize: "16px",
            fontWeight: 500,
            color: "#5C5A54",
            lineHeight: 1.4,
            margin: "0 0 28px",
          }}
        >
          {paperFormat === "theory"
            ? cleanFirst
              ? `Show every step clearly, ${cleanFirst}.`
              : "Show every step clearly."
            : cleanFirst
            ? `Lock in, ${cleanFirst}. ${daysLeft} days count.`
            : "Breathe. Read twice, pick once."}
        </p>

        {onStartNow && (
          <button
            type="button"
            onClick={() => {
              safeVibrate(12);
              onStartNow();
            }}
            className="btn-press"
            style={{
              minWidth: "200px",
              height: "52px",
              padding: "0 28px",
              borderRadius: "999px",
              border: "none",
              background: "#083A38",
              color: "#FAF7F0",
              fontSize: "15.5px",
              fontWeight: 800,
              cursor: "pointer",
              fontFamily: "'Onest', sans-serif",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              boxShadow: "0 12px 24px rgba(8, 58, 56, 0.16)",
              marginBottom: "22px",
            }}
          >
            <span>Begin</span>
            <span style={{ color: "#FAB008" }}>→</span>
          </button>
        )}

        {/* Hairline 2.8s Auto-Enter Progress */}
        <div
          style={{
            width: "140px",
            height: "3px",
            borderRadius: "999px",
            background: "#ECE7DB",
            overflow: "hidden",
          }}
        >
          <motion.div
            initial={{ width: "8%" }}
            animate={{ width: "100%" }}
            transition={{ duration: 2.8, ease: "linear" }}
            style={{ height: "100%", borderRadius: "999px", background: "#FAB008" }}
          />
        </div>
      </motion.div>
    </div>
  );
}
