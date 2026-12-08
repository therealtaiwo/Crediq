import React, { useEffect, useRef, useState } from "react";
import {
  motion,
  AnimatePresence,
  LayoutGroup,
  useMotionValue,
  useSpring,
  useTransform,
  useMotionTemplate,
  useReducedMotion,
} from "framer-motion";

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
 * 1. THE SCHOLAR PASS — CrediQ's signature onboarding reveal (85 / 12 / 3 editorial system)
 * Scene 1 · Horizon — the exact days to their exam, drawn as a line from Today to Exam Day.
 * Scene 2 · Relief  — a 24-hour dial where their whole study plan is one gold sliver.
 * Scene 3 · Pass    — a Deep Forest Scholar Pass rises in 3D, the Q seal stamps, the gold dot lands.
 * Warm Ivory stage throughout. Deep Forest only on the pass. Gold only for the sliver, seal and dot.
 * The day count physically travels from Scene 1 into Scene 2 (shared layout) so it plays like one shot.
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
  const reduce = useReducedMotion();
  const [scene, setScene] = useState(0);

  const INK = "#083A38";
  const SLATE = "#5C5A54";
  const STONE = "#ECE7DB";
  const IVORY = "#FAF7F0";
  const GOLD = "#FAB008";

  const firstName = (learnerName || "Scholar").trim().split(/\s+/)[0] || "Scholar";
  const isBoth = prepMode === "BOTH" || String(examLabel).includes("+");
  const isJupebOnly = !isBoth && (prepMode === "JUPEB" || examLabel === "JUPEB");
  const activeDays = Math.max(
    1,
    isJupebOnly ? jupebDaysLeft || daysLeft : jambDaysLeft || daysLeft
  );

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

  const examShort = isJupebOnly ? "JUPEB" : "UTME";
  const examDateLabel = new Date(Date.now() + activeDays * 86400000).toLocaleDateString(
    "en-GB",
    { day: "numeric", month: "short" }
  );
  const passLine = isJupebOnly
    ? "JUPEB · 200-Level Direct Entry"
    : isBoth
    ? "UTME + JUPEB · Dual Track"
    : "JAMB UTME · 400 Marks";
  const goal = isJupebOnly
    ? { value: "16", label: "POINT GOAL" }
    : { value: "300+", label: "UTME GOAL" };
  const passSubjects = (isJupebOnly && jupebSubjects.length ? jupebSubjects : subjects).slice(0, 4);

  const SCENE_MS = [2700, 3000];

  useEffect(() => {
    if (scene >= 2) return;
    const t = setTimeout(() => {
      safeVibrate(12);
      setScene((s) => Math.min(2, s + 1));
    }, SCENE_MS[scene]);
    return () => clearTimeout(t);
  }, [scene]);

  // Seal stamp haptic on the pass
  useEffect(() => {
    if (scene !== 2) return;
    const t = setTimeout(() => safeVibrate([18, 40, 24]), 820);
    return () => clearTimeout(t);
  }, [scene]);

  const advance = () => {
    if (scene < 2) {
      safeVibrate(10);
      setScene((s) => Math.min(2, s + 1));
    }
  };

  // Pass tilt + light that follows the finger
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-8, 8]), { stiffness: 160, damping: 16 });
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [7, -7]), { stiffness: 160, damping: 16 });
  const glareX = useTransform(mx, [-0.5, 0.5], ["15%", "85%"]);
  const glareY = useTransform(my, [-0.5, 0.5], ["10%", "90%"]);
  const glare = useMotionTemplate`radial-gradient(circle at ${glareX} ${glareY}, rgba(250,247,240,0.14) 0%, rgba(250,247,240,0) 55%)`;

  const handleTilt = (e) => {
    if (reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  };
  const resetTilt = () => {
    mx.set(0);
    my.set(0);
  };

  // 24-hour dial geometry
  const R = 92;
  const sliver = Math.max(dailyMins / 1440, 0.014);
  const ticks = Array.from({ length: 24 }).map((_, i) => {
    const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
    const major = i % 6 === 0;
    const r1 = major ? 70 : 74;
    const r2 = 80;
    return (
      <line
        key={i}
        x1={110 + r1 * Math.cos(a)}
        y1={110 + r1 * Math.sin(a)}
        x2={110 + r2 * Math.cos(a)}
        y2={110 + r2 * Math.sin(a)}
        stroke={major ? INK : "#D6D0C2"}
        strokeWidth={major ? 2 : 1.2}
        strokeLinecap="round"
      />
    );
  });

  const shared = { layout: { type: "spring", stiffness: 170, damping: 22 } };

  return (
    <div
      onClick={advance}
      style={{
        minHeight: "100dvh",
        width: "100%",
        background: IVORY,
        color: INK,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "22px 22px 30px",
        boxSizing: "border-box",
        fontFamily: "'Onest', sans-serif",
        cursor: scene < 2 ? "pointer" : "default",
        overflow: "hidden",
      }}
    >
      {/* Story progress — Deep Forest hairlines */}
      <div
        style={{
          width: "100%",
          maxWidth: "400px",
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: "6px",
        }}
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            style={{ height: "3px", borderRadius: "999px", background: STONE, overflow: "hidden" }}
          >
            <motion.div
              key={`${i}-${scene > i ? "done" : scene === i ? "run" : "wait"}`}
              initial={scene > i ? false : { width: "0%" }}
              animate={{ width: scene >= i ? "100%" : "0%" }}
              transition={{
                duration: scene === i && i < 2 ? SCENE_MS[i] / 1000 : 0.3,
                ease: "linear",
              }}
              style={{ height: "100%", background: INK }}
            />
          </div>
        ))}
      </div>

      <LayoutGroup>
        <div
          style={{
            flex: 1,
            width: "100%",
            maxWidth: "400px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            perspective: "1200px",
          }}
        >
          {/* ── SCENE 1 · HORIZON ───────────────────────────────── */}
          {scene === 0 && (
            <div style={{ textAlign: "center", width: "100%" }}>
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: CQ_EASE }}
                style={{
                  fontSize: "11px",
                  fontWeight: 800,
                  letterSpacing: "0.18em",
                  color: SLATE,
                  textTransform: "uppercase",
                  marginBottom: "14px",
                }}
              >
                {examLabel} · {examDateLabel}
              </motion.div>

              <motion.div
                layoutId="cq-pass-days"
                transition={shared}
                style={{
                  display: "inline-block",
                  fontSize: "clamp(88px, 28vw, 112px)",
                  fontWeight: 800,
                  lineHeight: 0.92,
                  letterSpacing: "-0.05em",
                  color: INK,
                }}
              >
                <AnimatedNumber value={activeDays} duration={1100} hapticTicks={true} />
                <span style={{ color: GOLD }}>.</span>
              </motion.div>

              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5, duration: 0.4 }}
                style={{
                  fontSize: "19px",
                  fontWeight: 600,
                  color: SLATE,
                  margin: "14px 0 28px",
                  letterSpacing: "-0.01em",
                }}
              >
                days until your {examShort}, {firstName}.
              </motion.p>

              {/* Today ──────── Exam Day */}
              <div style={{ width: "100%", maxWidth: "280px", margin: "0 auto" }}>
                <svg viewBox="0 0 280 24" width="100%" height="24" style={{ display: "block" }}>
                  <line x1="12" y1="12" x2="266" y2="12" stroke={STONE} strokeWidth="1.5" />
                  <circle cx="6" cy="12" r="4" fill={INK} />
                  <motion.line
                    x1="12"
                    y1="12"
                    x2="266"
                    y2="12"
                    stroke={INK}
                    strokeWidth="1.5"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ delay: 0.7, duration: 1.2, ease: "easeInOut" }}
                  />
                  <motion.circle
                    cx="272"
                    cy="12"
                    r="6"
                    fill={GOLD}
                    initial={{ opacity: 0, r: 0 }}
                    animate={{ opacity: 1, r: 6 }}
                    transition={{ delay: 1.85, duration: 0.35, ease: CQ_EASE }}
                  />
                </svg>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "11px",
                    fontWeight: 700,
                    color: SLATE,
                    letterSpacing: "0.08em",
                    marginTop: "6px",
                  }}
                >
                  <span>TODAY</span>
                  <span>{examShort} DAY</span>
                </div>
              </div>
            </div>
          )}

          {/* ── SCENE 2 · RELIEF ────────────────────────────────── */}
          {scene === 1 && (
            <div
              style={{
                textAlign: "center",
                width: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "baseline",
                  gap: "6px",
                  background: "#FFFFFF",
                  border: `1px solid ${STONE}`,
                  borderRadius: "999px",
                  padding: "6px 14px",
                  marginBottom: "22px",
                }}
              >
                <motion.span
                  layoutId="cq-pass-days"
                  transition={shared}
                  style={{
                    display: "inline-block",
                    fontSize: "15px",
                    fontWeight: 800,
                    color: INK,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {activeDays}
                </motion.span>
                <span style={{ fontSize: "13px", fontWeight: 600, color: SLATE }}>
                  days to {examShort}
                </span>
              </div>

              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15, duration: 0.35 }}
                style={{ fontSize: "16px", fontWeight: 600, color: SLATE, marginBottom: "14px" }}
              >
                No 6-hour nights, {firstName}.
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2, duration: 0.5, ease: CQ_EASE }}
                style={{ position: "relative", width: "220px", height: "220px", marginBottom: "18px" }}
              >
                <svg viewBox="0 0 220 220" width="220" height="220" style={{ display: "block" }}>
                  <circle cx="110" cy="110" r={R} fill="#FFFFFF" stroke={STONE} strokeWidth="10" />
                  {ticks}
                  <motion.circle
                    cx="110"
                    cy="110"
                    r={R}
                    fill="none"
                    stroke={GOLD}
                    strokeWidth="10"
                    strokeLinecap="round"
                    transform="rotate(-90 110 110)"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: sliver }}
                    transition={{ delay: 0.75, duration: 0.9, ease: CQ_EASE }}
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
                  <div
                    style={{
                      fontSize: "56px",
                      fontWeight: 800,
                      letterSpacing: "-0.04em",
                      lineHeight: 1,
                      color: INK,
                    }}
                  >
                    <AnimatedNumber value={dailyMins} duration={900} delay={450} />
                  </div>
                  <div
                    style={{
                      fontSize: "11px",
                      fontWeight: 800,
                      letterSpacing: "0.16em",
                      color: SLATE,
                      marginTop: "6px",
                    }}
                  >
                    MIN / DAY
                  </div>
                </div>
              </motion.div>

              <motion.h2
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 1.2, duration: 0.4, ease: CQ_EASE }}
                style={{
                  fontSize: "24px",
                  fontWeight: 800,
                  letterSpacing: "-0.025em",
                  color: INK,
                  margin: 0,
                }}
              >
                One sliver of your day<span style={{ color: GOLD }}>.</span>
              </motion.h2>
            </div>
          )}

          {/* ── SCENE 3 · THE SCHOLAR PASS ─────────────────────── */}
          {scene === 2 && (
            <div style={{ width: "100%" }}>
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                style={{
                  fontSize: "11px",
                  fontWeight: 800,
                  letterSpacing: "0.18em",
                  color: SLATE,
                  textAlign: "center",
                  marginBottom: "16px",
                }}
              >
                YOUR PASS IS READY
              </motion.div>

              <motion.div
                onPointerMove={handleTilt}
                onPointerLeave={resetTilt}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 64, rotateX: 30, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 140, damping: 18 }}
                style={{ transformStyle: "preserve-3d" }}
              >
                <motion.div
                  style={{
                    rotateX,
                    rotateY,
                    position: "relative",
                    overflow: "hidden",
                    borderRadius: "26px",
                    background: INK,
                    color: IVORY,
                    padding: "24px 22px 20px",
                    border: "1px solid rgba(250,247,240,0.08)",
                    boxShadow: "0 30px 60px rgba(8, 58, 56, 0.28)",
                  }}
                >
                  {/* Certificate guilloche — CrediQ's academic texture */}
                  <svg
                    viewBox="0 0 400 280"
                    preserveAspectRatio="xMaxYMin slice"
                    style={{
                      position: "absolute",
                      inset: 0,
                      width: "100%",
                      height: "100%",
                      pointerEvents: "none",
                    }}
                  >
                    {Array.from({ length: 14 }).map((_, i) => (
                      <ellipse
                        key={i}
                        cx="360"
                        cy="30"
                        rx={30 + i * 16}
                        ry={18 + i * 10}
                        fill="none"
                        stroke="rgba(250,247,240,0.06)"
                        strokeWidth="1"
                      />
                    ))}
                  </svg>

                  {/* Light that follows the finger */}
                  <motion.div
                    style={{
                      position: "absolute",
                      inset: 0,
                      background: glare,
                      pointerEvents: "none",
                    }}
                  />

                  {/* One-time ivory sheen as the pass arrives */}
                  <motion.div
                    initial={{ x: "-160%" }}
                    animate={{ x: "330%" }}
                    transition={{ delay: 0.55, duration: 1.1, ease: "easeInOut" }}
                    style={{
                      position: "absolute",
                      top: 0,
                      bottom: 0,
                      width: "38%",
                      background:
                        "linear-gradient(105deg, rgba(250,247,240,0) 0%, rgba(250,247,240,0.14) 50%, rgba(250,247,240,0) 100%)",
                      transform: "skewX(-18deg)",
                      pointerEvents: "none",
                    }}
                  />

                  {/* Q seal stamps in */}
                  <div style={{ position: "absolute", top: "18px", right: "18px", zIndex: 2 }}>
                    <motion.div
                      initial={{ opacity: 0, scale: 0 }}
                      animate={{ opacity: [0, 0.7, 0], scale: [1, 1, 1.7] }}
                      transition={{ delay: 0.95, duration: 0.7, ease: "easeOut" }}
                      style={{
                        position: "absolute",
                        inset: 0,
                        borderRadius: "50%",
                        border: `1.5px solid ${GOLD}`,
                      }}
                    />
                    <motion.div
                      initial={{ opacity: 0, scale: 2.2, rotate: -30 }}
                      animate={{ opacity: 1, scale: 1, rotate: -8 }}
                      transition={{ delay: 0.8, type: "spring", stiffness: 380, damping: 16 }}
                      style={{
                        width: "50px",
                        height: "50px",
                        borderRadius: "50%",
                        border: `1.5px solid ${GOLD}`,
                        color: GOLD,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "21px",
                        fontWeight: 800,
                      }}
                    >
                      Q
                    </motion.div>
                  </div>

                  <div style={{ position: "relative", zIndex: 1 }}>
                    <div
                      style={{
                        fontSize: "10px",
                        fontWeight: 800,
                        letterSpacing: "0.2em",
                        color: "rgba(250,247,240,0.6)",
                      }}
                    >
                      CREDIQ SCHOLAR PASS
                    </div>

                    <div
                      style={{
                        marginTop: "22px",
                        fontSize: "38px",
                        fontWeight: 800,
                        letterSpacing: "-0.035em",
                        lineHeight: 1.02,
                        paddingRight: "60px",
                        wordBreak: "break-word",
                      }}
                    >
                      {firstName}
                      <motion.span
                        initial={{ opacity: 0, y: -36 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 1.15, ...CQ_SPRING.bouncy }}
                        style={{ display: "inline-block", color: GOLD }}
                      >
                        .
                      </motion.span>
                    </div>
                    <div
                      style={{
                        fontSize: "13px",
                        fontWeight: 600,
                        color: "rgba(250,247,240,0.7)",
                        marginTop: "6px",
                      }}
                    >
                      {passLine}
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr 1fr",
                        marginTop: "22px",
                        padding: "14px 0",
                        borderTop: "1px solid rgba(250,247,240,0.12)",
                        borderBottom: "1px solid rgba(250,247,240,0.12)",
                      }}
                    >
                      <div>
                        <div style={{ fontSize: "22px", fontWeight: 800 }}>
                          <AnimatedNumber value={activeDays} duration={800} delay={400} />
                        </div>
                        <div style={{ fontSize: "9.5px", fontWeight: 700, letterSpacing: "0.1em", color: "rgba(250,247,240,0.55)", marginTop: "3px" }}>
                          DAYS LEFT
                        </div>
                      </div>
                      <div
                        style={{
                          textAlign: "center",
                          borderLeft: "1px solid rgba(250,247,240,0.12)",
                          borderRight: "1px solid rgba(250,247,240,0.12)",
                        }}
                      >
                        <div style={{ fontSize: "22px", fontWeight: 800 }}>
                          <AnimatedNumber value={dailyMins} duration={800} delay={520} />
                          <span style={{ fontSize: "14px", fontWeight: 700, marginLeft: "2px" }}>m</span>
                        </div>
                        <div style={{ fontSize: "9.5px", fontWeight: 700, letterSpacing: "0.1em", color: "rgba(250,247,240,0.55)", marginTop: "3px" }}>
                          PER DAY
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: "22px", fontWeight: 800 }}>{goal.value}</div>
                        <div style={{ fontSize: "9.5px", fontWeight: 700, letterSpacing: "0.1em", color: "rgba(250,247,240,0.55)", marginTop: "3px" }}>
                          {goal.label}
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        marginTop: "14px",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          color: "rgba(250,247,240,0.78)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          minWidth: 0,
                        }}
                      >
                        {passSubjects.join(" · ")}
                      </span>
                      <span
                        style={{
                          fontSize: "9.5px",
                          fontWeight: 700,
                          letterSpacing: "0.12em",
                          color: "rgba(250,247,240,0.5)",
                          flexShrink: 0,
                        }}
                      >
                        VALID TO {examDateLabel.toUpperCase()}
                      </span>
                    </div>
                  </div>
                </motion.div>
              </motion.div>

              <motion.button
                type="button"
                disabled={saving}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 1.3, duration: 0.4, ease: CQ_EASE }}
                onClick={(e) => {
                  e.stopPropagation();
                  safeVibrate(14);
                  onComplete && onComplete();
                }}
                className="btn-press"
                style={{
                  width: "100%",
                  height: "56px",
                  marginTop: "22px",
                  borderRadius: "16px",
                  border: "none",
                  background: INK,
                  color: IVORY,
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
                <span>{saving ? "Opening your classroom…" : "Begin Day 1"}</span>
                <span style={{ color: GOLD }}>→</span>
              </motion.button>
            </div>
          )}
        </div>
      </LayoutGroup>

      <div
        style={{
          height: "18px",
          fontSize: "12px",
          fontWeight: 600,
          color: SLATE,
          opacity: scene < 2 ? 0.55 : 0,
          transition: "opacity 0.3s ease",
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
