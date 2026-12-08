import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

// Shared Apple-HIG / Duolingo-inspired motion language for CrediQ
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
 * Smoothly animates a numeric value (scores, readiness %, streaks, speeds)
 * using requestAnimationFrame with ease-out quartic curve and tabular-nums.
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
 * 1. DARK-STAGE ONBOARDING PLAN REVEAL (Duolingo / Cal AI Cinema)
 * - Shifts to Deep Forest (#0B4644) cinema stage
 * - 3.8s animated Gold dial (0% -> 100%) while chosen subjects pop in with spring physics
 * - Settles into the student's Personal Study Pass and WAITS for their tap (never auto-skips!)
 */
export function PlanRevealCinema({
  learnerName = "Scholar",
  examLabel = "JAMB UTME",
  daysLeft = 130,
  subjects = [],
  saving = false,
  onComplete,
  mascotReady = null,
}) {
  const [progress, setProgress] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [visibleSubCount, setVisibleSubCount] = useState(0);

  const firstName = (learnerName || "Scholar").trim().split(/\s+/)[0];

  useEffect(() => {
    const totalMs = 3700;
    const start = performance.now();
    let raf = 0;

    const step = (now) => {
      const t = Math.min(1, (now - start) / totalMs);
      // Smooth cubic ease-in-out so the middle reads calmly and the end locks crisply
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const pct = Math.round(eased * 100);
      setProgress(pct);

      const targetSubs = Math.min(
        subjects.length,
        Math.floor((t / 0.78) * (subjects.length + 0.4))
      );
      setVisibleSubCount((prev) => {
        if (targetSubs > prev) {
          safeVibrate(10);
          return targetSubs;
        }
        return prev;
      });

      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        setProgress(100);
        setTimeout(() => {
          safeVibrate([16, 45, 22]);
          setUnlocked(true);
        }, 260);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [subjects.length]);

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress / 100);

  const headline =
    progress < 52
      ? "Mapping past questions to your subjects…"
      : "Calibrating your daily exam pace…";

  return (
    <div
      style={{
        minHeight: "100dvh",
        width: "100%",
        background: "radial-gradient(circle at 50% 14%, rgba(250,176,8,0.14) 0%, rgba(11,70,68,0) 48%), linear-gradient(165deg, #062B29 0%, #0B4644 56%, #0E5651 100%)",
        color: "#FFFCF3",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "28px 20px 36px",
        fontFamily: "'Onest', sans-serif",
        boxSizing: "border-box",
      }}
    >
      <div style={{ width: "100%", maxWidth: "420px" }}>
        <AnimatePresence mode="wait">
          {!unlocked ? (
            <motion.div
              key="calibrating"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95, y: -12 }}
              transition={{ duration: 0.35, ease: CQ_EASE }}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  fontSize: "11.5px",
                  fontWeight: 800,
                  letterSpacing: "0.1em",
                  color: "#FAB008",
                  textTransform: "uppercase",
                  marginBottom: "22px",
                }}
              >
                {examLabel} · PERSONALIZING
              </div>

              {/* Giant Gold Circular Dial */}
              <div
                style={{
                  position: "relative",
                  width: "160px",
                  height: "160px",
                  marginBottom: "26px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg width="160" height="160" viewBox="0 0 160 160" style={{ transform: "rotate(-90deg)" }}>
                  <circle
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke="rgba(255, 252, 243, 0.12)"
                    strokeWidth="10"
                  />
                  <circle
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke="#FAB008"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    style={{ transition: "stroke-dashoffset 60ms linear" }}
                  />
                </svg>
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <span
                    style={{
                      fontSize: "38px",
                      fontWeight: 800,
                      color: "#FFFCF3",
                      letterSpacing: "-0.03em",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {progress}%
                  </span>
                </div>
              </div>

              {/* Single Clean Cross-Fading Headline (Zero 1-2-3 Checklist!) */}
              <div style={{ minHeight: "64px", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "20px" }}>
                <AnimatePresence mode="wait">
                  <motion.h2
                    key={headline}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.28, ease: CQ_EASE }}
                    style={{
                      fontSize: "22px",
                      fontWeight: 800,
                      color: "#FFFCF3",
                      lineHeight: 1.26,
                      margin: 0,
                      maxWidth: "320px",
                    }}
                  >
                    {headline}
                  </motion.h2>
                </AnimatePresence>
              </div>

              {/* Chosen Subject Pills Popping In One-by-One */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "center",
                  gap: "8px",
                  minHeight: "44px",
                }}
              >
                {subjects.slice(0, visibleSubCount).map((sub) => (
                  <motion.span
                    key={sub}
                    initial={{ opacity: 0, scale: 0.72, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={CQ_SPRING.bouncy}
                    style={{
                      background: "rgba(255, 252, 243, 0.12)",
                      border: "1px solid rgba(250, 176, 8, 0.48)",
                      color: "#FFFCF3",
                      borderRadius: "999px",
                      padding: "7px 14px",
                      fontSize: "13px",
                      fontWeight: 700,
                    }}
                  >
                    ✓ {sub}
                  </motion.span>
                ))}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="plan-ready"
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={CQ_SPRING.bouncy}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
              }}
            >
              {mascotReady && (
                <motion.div
                  initial={{ scale: 0.7, rotate: -6 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={CQ_SPRING.bouncy}
                  style={{ width: "126px", height: "126px", marginBottom: "10px" }}
                >
                  {mascotReady}
                </motion.div>
              )}

              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "rgba(250, 176, 8, 0.18)",
                  border: "1px solid rgba(250, 176, 8, 0.5)",
                  borderRadius: "999px",
                  padding: "5px 14px",
                  fontSize: "11.5px",
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                  color: "#FAB008",
                  marginBottom: "12px",
                }}
              >
                ★ STUDY PLAN READY
              </div>

              <h1
                style={{
                  fontSize: "30px",
                  fontWeight: 800,
                  color: "#FFFCF3",
                  lineHeight: 1.14,
                  letterSpacing: "-0.025em",
                  margin: "0 0 8px",
                }}
              >
                You’re locked in, {firstName}
                <span style={{ color: "#FAB008" }}>.</span>
              </h1>

              <p
                style={{
                  fontSize: "14.5px",
                  color: "rgba(255, 252, 243, 0.82)",
                  lineHeight: 1.48,
                  margin: "0 0 20px",
                  maxWidth: "340px",
                }}
              >
                Q has organized your lessons, weak-topic drills, and timed mocks around your exact exam combination.
              </p>

              {/* Personal Study Pass Card */}
              <div
                style={{
                  width: "100%",
                  background: "rgba(255, 252, 243, 0.08)",
                  border: "1.5px solid rgba(255, 252, 243, 0.18)",
                  borderRadius: "22px",
                  padding: "18px",
                  marginBottom: "24px",
                  textAlign: "left",
                }}
              >
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "12px",
                    paddingBottom: "14px",
                    marginBottom: "14px",
                    borderBottom: "1px solid rgba(255, 252, 243, 0.14)",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "rgba(255,252,243,0.64)", marginBottom: "2px" }}>
                      EXAM TRACK
                    </div>
                    <div style={{ fontSize: "17px", fontWeight: 800, color: "#FAB008" }}>
                      {examLabel}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "rgba(255,252,243,0.64)", marginBottom: "2px" }}>
                      COUNTDOWN
                    </div>
                    <div style={{ fontSize: "17px", fontWeight: 800, color: "#FFFCF3" }}>
                      {daysLeft} days left
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: "11px", fontWeight: 700, color: "rgba(255,252,243,0.64)", marginBottom: "8px" }}>
                  YOUR SUBJECTS ({subjects.length})
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                  {subjects.map((sub) => (
                    <span
                      key={sub}
                      style={{
                        background: "rgba(255, 252, 243, 0.12)",
                        color: "#FFFCF3",
                        borderRadius: "10px",
                        padding: "5px 11px",
                        fontSize: "12.5px",
                        fontWeight: 700,
                      }}
                    >
                      {sub}
                    </span>
                  ))}
                </div>
              </div>

              {/* Signature CrediQ Architectural CTA (Flat elevation — zero plastic Duolingo lip) */}
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  safeVibrate(14);
                  onComplete && onComplete();
                }}
                className="btn-press"
                style={{
                  width: "100%",
                  height: "56px",
                  borderRadius: "16px",
                  border: "none",
                  background: "#FAB008",
                  color: "#062B29",
                  fontSize: "16px",
                  fontWeight: 800,
                  letterSpacing: "0.01em",
                  cursor: saving ? "wait" : "pointer",
                  fontFamily: "'Onest', sans-serif",
                  boxShadow: "0 12px 28px rgba(0, 0, 0, 0.24)",
                }}
              >
                {saving ? "Opening Classroom…" : "Step Into Classroom →"}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/**
 * 2. STUDY LOADER: THE FOCUS DESK (~2.6s Editorial Pace)
 * Signature CrediQ ivory notebook sheet where an animated compass & concept arc traces smoothly
 * as Q sets up the classroom board.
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
        {/* Editorial Kicker */}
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

        {/* Clean Ivory Folio Sheet (85% Ivory/White, 12% Forest, 3% Gold) */}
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
          {/* Minimalist Ruled Drafting Canvas */}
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
              {/* Subtle Architectural Hairline Axes */}
              <line x1="28" y1="18" x2="28" y2="112" stroke="rgba(250,247,240,0.22)" strokeWidth="1.25" />
              <line x1="28" y1="112" x2="312" y2="112" stroke="rgba(250,247,240,0.22)" strokeWidth="1.25" />
              <line x1="28" y1="64" x2="312" y2="64" stroke="rgba(250,247,240,0.08)" strokeWidth="1" strokeDasharray="3 4" />

              {/* Signature Gold Parabolic Insight Curve */}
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

              {/* Crisp Ivory Tangent Reference */}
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

              {/* Precision Milestone Nodes */}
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

              <motion.text
                x="196"
                y="98"
                fill="rgba(250,247,240,0.72)"
                fontSize="11"
                fontWeight="700"
                letterSpacing="0.04em"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.85, duration: 0.35 }}
              >
                CONCEPT → STEPS
              </motion.text>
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
              Q is laying out the core rules and worked steps so this clicks cleanly.
            </div>
          </div>
        </div>

        {/* Hairline Progress Rule */}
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
 * 3. TEST LOADER: THE CANDIDATE SEAL (~2.6s Pre-Exam Brief)
 * Signature CrediQ authoritative Candidate Slip on Warm Ivory, with a gold Q seal stamping in
 * and hairline-divided exam parameters — calm, sharp, unmistakably CrediQ.
 */
export function ExamDeskBriefLoader({
  examTrack = "JAMB",
  subject = "Physics",
  modeTitle = "Standard Test",
  questionCountLabel = "30",
  timeLabel = "25m",
  paceLabel = "40s / Q",
  mascot = null,
}) {
  useEffect(() => {
    const t1 = setTimeout(() => safeVibrate(8), 260);
    const t2 = setTimeout(() => safeVibrate(8), 620);
    const t3 = setTimeout(() => safeVibrate(12), 980);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  const stats = [
    { label: "QUESTIONS", value: questionCountLabel, delay: 0.2 },
    { label: "DURATION", value: timeLabel, delay: 0.54 },
    { label: "TARGET PACE", value: paceLabel, delay: 0.88 },
  ];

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
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: CQ_EASE }}
        style={{
          width: "100%",
          maxWidth: "406px",
        }}
      >
        {/* Candidate Slip Card */}
        <div
          style={{
            background: "#062B29",
            borderRadius: "24px",
            padding: "24px 22px 22px",
            color: "#FAF7F0",
            boxShadow: "0 22px 44px rgba(6, 43, 41, 0.2)",
            position: "relative",
            overflow: "hidden",
            marginBottom: "14px",
          }}
        >
          {/* Animated Signature Gold Candidate Seal */}
          <motion.div
            initial={{ scale: 1.5, opacity: 0, rotate: -18 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            transition={{ delay: 0.18, ...CQ_SPRING.snappy }}
            style={{
              position: "absolute",
              top: "18px",
              right: "18px",
              width: "44px",
              height: "44px",
              borderRadius: "999px",
              border: "1.5px solid rgba(250, 176, 8, 0.7)",
              background: "rgba(250, 176, 8, 0.12)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "17px",
              fontWeight: 900,
              color: "#FAB008",
            }}
          >
            Q
          </motion.div>

          <div
            style={{
              fontSize: "10.5px",
              fontWeight: 800,
              letterSpacing: "0.14em",
              color: "#FAB008",
              textTransform: "uppercase",
              marginBottom: "10px",
            }}
          >
            {examTrack} CANDIDATE BRIEF
          </div>

          <h2
            style={{
              fontSize: "27px",
              fontWeight: 800,
              color: "#FAF7F0",
              letterSpacing: "-0.025em",
              lineHeight: 1.14,
              margin: "0 0 4px",
              paddingRight: "52px",
            }}
          >
            {subject}
            <span style={{ color: "#FAB008" }}>.</span>
          </h2>
          <div
            style={{
              fontSize: "13.5px",
              fontWeight: 600,
              color: "rgba(250, 247, 240, 0.72)",
              marginBottom: "22px",
            }}
          >
            {modeTitle}
          </div>

          {/* Hairline-Divided Exam Metrics (Zero Card-Inside-Card Boxes) */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr",
              borderTop: "1px solid rgba(250, 247, 240, 0.14)",
              borderBottom: "1px solid rgba(250, 247, 240, 0.14)",
              padding: "14px 0",
              marginBottom: "18px",
            }}
          >
            {stats.map((st, idx) => (
              <motion.div
                key={st.label}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: st.delay, duration: 0.28, ease: CQ_EASE }}
                style={{
                  textAlign: idx === 0 ? "left" : idx === 1 ? "center" : "right",
                  borderRight: idx < 2 ? "1px solid rgba(250, 247, 240, 0.12)" : "none",
                  paddingRight: idx === 0 ? "8px" : idx === 1 ? "6px" : 0,
                  paddingLeft: idx === 2 ? "8px" : idx === 1 ? "6px" : 0,
                }}
              >
                <div
                  style={{
                    fontSize: "18px",
                    fontWeight: 800,
                    color: idx === 2 ? "#FAB008" : "#FAF7F0",
                    lineHeight: 1.15,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {st.value}
                </div>
                <div
                  style={{
                    fontSize: "10px",
                    fontWeight: 700,
                    color: "rgba(250, 247, 240, 0.56)",
                    letterSpacing: "0.08em",
                    marginTop: "4px",
                  }}
                >
                  {st.label}
                </div>
              </motion.div>
            ))}
          </div>

          {/* Calm Q Invigilator Cue */}
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            {mascot && (
              <div style={{ width: "42px", height: "42px", flexShrink: 0 }}>
                {mascot}
              </div>
            )}
            <div style={{ fontSize: "13px", lineHeight: 1.45, color: "rgba(250, 247, 240, 0.85)", fontWeight: 500 }}>
              Check signs and units before locking an option — keep steady momentum through the first 5.
            </div>
          </div>
        </div>

        {/* Minimalist Hairline Progress */}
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
            initial={{ width: "6%" }}
            animate={{ width: "100%" }}
            transition={{ duration: 2.5, ease: "linear" }}
            style={{ height: "100%", borderRadius: "999px", background: "#FAB008" }}
          />
        </div>
      </motion.div>
    </div>
  );
}
