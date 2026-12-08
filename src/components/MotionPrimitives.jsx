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
 * 1. PERSONAL STUDY BRIEF (CrediQ 85/12/3 Editorial Dossier)
 * - Makes the student feel genuinely understood around their exact exam life:
 *   Days to Exam · Recommended Mins / Day · JUPEB 16-Point Direct Entry (001–004 units + Theory/MCQ)
 *   or JAMB /400 Speed Blueprint + Weeks-early mock revision buffer.
 * - User-paced exit: never yanks the screen away before they finish reading.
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
  const [progress, setProgress] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [visibleSubCount, setVisibleSubCount] = useState(0);

  const firstName = (learnerName || "Scholar").trim().split(/\s+/)[0];
  const isJupebOnly = prepMode === "JUPEB" || (!prepMode && examLabel === "JUPEB");
  const isBoth = prepMode === "BOTH" || examLabel.includes("+");
  const hasJupeb = isJupebOnly || isBoth;

  const activeDays = isJupebOnly ? (jupebDaysLeft || daysLeft) : (jambDaysLeft || daysLeft);

  // Personalized daily study prescription (mins / day) based on exam load & remaining days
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

  // Revision buffer before exam week when following dailyMins
  const bufferWeeks = activeDays > 160 ? 4 : activeDays > 90 ? 3 : 2;

  // Shared subjects when preparing for both JAMB + JUPEB
  const normalizedJamb = jambSubjects.map((s) =>
    s === "Literature-in-English"
      ? "Literature in English"
      : s === "Principles of Accounts"
      ? "Accounting"
      : s
  );
  const sharedOverlap = jupebSubjects.filter((s) => {
    const clean = s === "CRS" ? "Christian Religious Studies" : s;
    return normalizedJamb.includes(clean) || normalizedJamb.includes(s);
  });

  const displayJupebSubs =
    jupebSubjects.length > 0 ? jupebSubjects.slice(0, 3) : subjects.slice(0, 3);

  useEffect(() => {
    const totalMs = 2150;
    const start = performance.now();
    let raf = 0;

    const step = (now) => {
      const t = Math.min(1, (now - start) / totalMs);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const pct = Math.round(eased * 100);
      setProgress(pct);

      const targetSubs = Math.min(
        subjects.length,
        Math.floor((t / 0.78) * (subjects.length + 0.4))
      );
      setVisibleSubCount((prev) => {
        if (targetSubs > prev) {
          safeVibrate(8);
          return targetSubs;
        }
        return prev;
      });

      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        setProgress(100);
        setTimeout(() => {
          safeVibrate([14, 38, 18]);
          setUnlocked(true);
        }, 200);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [subjects.length]);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress / 100);

  const calibrationLine = hasJupeb
    ? progress < 48
      ? "Mapping your 12 JUPEB course units (001–004)…"
      : "Balancing MCQ accuracy + Written Theory steps…"
    : progress < 48
    ? "Mapping past questions across your 4 UTME subjects…"
    : "Pacing your daily study minutes before exam day…";

  return (
    <div
      style={{
        minHeight: "100dvh",
        width: "100%",
        background: "#FAF7F0",
        color: "#083A38",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 18px 34px",
        fontFamily: "'Onest', sans-serif",
        boxSizing: "border-box",
      }}
    >
      <div style={{ width: "100%", maxWidth: "430px" }}>
        <AnimatePresence mode="wait">
          {!unlocked ? (
            <motion.div
              key="calibrating"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.28, ease: CQ_EASE }}
              style={{
                background: "#FFFFFF",
                border: "1px solid #ECE7DB",
                borderRadius: "24px",
                padding: "32px 22px 28px",
                textAlign: "center",
                boxShadow: "0 18px 40px rgba(8, 58, 56, 0.06)",
              }}
            >
              <div
                style={{
                  fontSize: "10.5px",
                  fontWeight: 800,
                  letterSpacing: "0.12em",
                  color: "#5C5A54",
                  textTransform: "uppercase",
                  marginBottom: "18px",
                }}
              >
                {examLabel} · BUILDING PERSONAL BRIEF
              </div>

              <div
                style={{
                  position: "relative",
                  width: "126px",
                  height: "126px",
                  margin: "0 auto 20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg width="126" height="126" viewBox="0 0 126 126" style={{ transform: "rotate(-90deg)" }}>
                  <circle
                    cx="63"
                    cy="63"
                    r={radius}
                    fill="none"
                    stroke="#ECE7DB"
                    strokeWidth="7"
                  />
                  <circle
                    cx="63"
                    cy="63"
                    r={radius}
                    fill="none"
                    stroke="#083A38"
                    strokeWidth="7"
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
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <span
                    style={{
                      fontSize: "28px",
                      fontWeight: 800,
                      color: "#083A38",
                      letterSpacing: "-0.03em",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {progress}
                    <span style={{ color: "#FAB008", fontSize: "20px" }}>%</span>
                  </span>
                </div>
              </div>

              <div style={{ minHeight: "48px", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "16px" }}>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={calibrationLine}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22 }}
                    style={{
                      fontSize: "16.5px",
                      fontWeight: 800,
                      color: "#083A38",
                      lineHeight: 1.32,
                      maxWidth: "310px",
                    }}
                  >
                    {calibrationLine}
                  </motion.div>
                </AnimatePresence>
              </div>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "center",
                  gap: "6px",
                  minHeight: "34px",
                }}
              >
                {subjects.slice(0, visibleSubCount).map((sub) => (
                  <motion.span
                    key={sub}
                    initial={{ opacity: 0, scale: 0.86, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={CQ_SPRING.snappy}
                    style={{
                      background: "#FAF7F0",
                      border: "1px solid #ECE7DB",
                      color: "#083A38",
                      borderRadius: "999px",
                      padding: "5px 12px",
                      fontSize: "12px",
                      fontWeight: 700,
                    }}
                  >
                    {sub}
                  </motion.span>
                ))}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="plan-ready"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, ease: CQ_EASE }}
            >
              {/* Top Kicker Row */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "10px",
                }}
              >
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 800,
                    letterSpacing: "0.11em",
                    color: "#5C5A54",
                    textTransform: "uppercase",
                  }}
                >
                  PERSONAL STUDY BRIEF · {examLabel}
                </span>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                    fontSize: "11px",
                    fontWeight: 800,
                    color: "#083A38",
                  }}
                >
                  <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#FAB008" }} />
                  Tailored for {firstName}
                </span>
              </div>

              {/* Personal Headline + Empathetic Insight */}
              <div style={{ display: "flex", alignItems: "flex-start", gap: "12px", marginBottom: "16px" }}>
                <div style={{ flex: 1 }}>
                  <h1
                    style={{
                      fontSize: "27px",
                      fontWeight: 800,
                      color: "#083A38",
                      lineHeight: 1.14,
                      letterSpacing: "-0.025em",
                      margin: "0 0 7px",
                    }}
                  >
                    Here’s your real game plan, {firstName}
                    <span style={{ color: "#FAB008" }}>.</span>
                  </h1>
                  <p
                    style={{
                      fontSize: "13.5px",
                      color: "#5C5A54",
                      lineHeight: 1.46,
                      margin: 0,
                    }}
                  >
                    {isJupebOnly
                      ? "200-Level Direct Entry is won across 12 course units (001–004) and Written Theory steps — not cramming the night before."
                      : isBoth
                      ? `Writing both UTME and JUPEB doesn’t mean reading twice — Q links your ${
                          sharedOverlap.length || 2
                        } overlapping subject${sharedOverlap.length === 1 ? "" : "s"} so one session lifts both.`
                      : "Hitting 300+ in UTME isn’t about 8-hour marathons — it’s steady daily practice and locking a 40s-per-question rhythm."}
                  </p>
                </div>
                {mascotReady && (
                  <div style={{ width: "58px", height: "58px", flexShrink: 0, marginTop: "2px" }}>
                    {mascotReady}
                  </div>
                )}
              </div>

              {/* 3 Hero Personal Metrics: Days to Exam · Mins / Day · Goal Target */}
              <div
                style={{
                  background: "#062B29",
                  color: "#FAF7F0",
                  borderRadius: "20px",
                  padding: "16px 16px",
                  marginBottom: "14px",
                  boxShadow: "0 14px 30px rgba(6, 43, 41, 0.14)",
                }}
              >
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr 1.1fr",
                    alignItems: "center",
                  }}
                >
                  <div style={{ borderRight: "1px solid rgba(250,247,240,0.14)", paddingRight: "10px" }}>
                    <div
                      style={{
                        fontSize: "22px",
                        fontWeight: 800,
                        color: "#FAF7F0",
                        lineHeight: 1.1,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {activeDays}d
                    </div>
                    <div
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        letterSpacing: "0.07em",
                        color: "rgba(250,247,240,0.62)",
                        marginTop: "4px",
                        textTransform: "uppercase",
                      }}
                    >
                      {isBoth ? `TO UTME (${jupebDaysLeft}d JUPEB)` : `DAYS TO ${isJupebOnly ? "JUPEB" : "UTME"}`}
                    </div>
                  </div>

                  <div
                    style={{
                      borderRight: "1px solid rgba(250,247,240,0.14)",
                      padding: "0 10px",
                      textAlign: "center",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "22px",
                        fontWeight: 800,
                        color: "#FAB008",
                        lineHeight: 1.1,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {dailyMins}m
                    </div>
                    <div
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        letterSpacing: "0.07em",
                        color: "rgba(250,247,240,0.62)",
                        marginTop: "4px",
                        textTransform: "uppercase",
                      }}
                    >
                      MINS / DAY
                    </div>
                  </div>

                  <div style={{ paddingLeft: "10px", textAlign: "right" }}>
                    <div
                      style={{
                        fontSize: "20px",
                        fontWeight: 800,
                        color: "#FAF7F0",
                        lineHeight: 1.1,
                      }}
                    >
                      {isJupebOnly ? "13–16 pts" : isBoth ? "300+ & 13+" : "300+ / 400"}
                    </div>
                    <div
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        letterSpacing: "0.07em",
                        color: "rgba(250,247,240,0.62)",
                        marginTop: "4px",
                        textTransform: "uppercase",
                      }}
                    >
                      {isJupebOnly ? "200L DIRECT ENTRY" : isBoth ? "UTME + 200L DE" : "COMPETITIVE TARGET"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Personal Syllabus & Daily Breakdown Dossier */}
              <div
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #ECE7DB",
                  borderRadius: "20px",
                  padding: "16px 16px 14px",
                  marginBottom: "18px",
                  boxShadow: "0 8px 24px rgba(8, 58, 56, 0.04)",
                }}
              >
                {hasJupeb ? (
                  <>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        marginBottom: "10px",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "10.5px",
                          fontWeight: 800,
                          letterSpacing: "0.08em",
                          color: "#5C5A54",
                          textTransform: "uppercase",
                        }}
                      >
                        YOUR 16-POINT JUPEB BREAKDOWN
                      </span>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 800,
                          color: "#083A38",
                          background: "#FAF7F0",
                          border: "1px solid #ECE7DB",
                          borderRadius: "999px",
                          padding: "2px 9px",
                        }}
                      >
                        12 Course Units
                      </span>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "12px" }}>
                      {displayJupebSubs.map((sub) => (
                        <div
                          key={sub}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            paddingBottom: "8px",
                            borderBottom: "1px solid #F2EFE6",
                          }}
                        >
                          <div>
                            <div style={{ fontSize: "14.5px", fontWeight: 800, color: "#083A38" }}>
                              {sub}
                            </div>
                            <div style={{ fontSize: "11.5px", fontWeight: 600, color: "#5C5A54" }}>
                              Units 001 · 002 · 003 · 004 · MCQ + Theory
                            </div>
                          </div>
                          <div style={{ textAlign: "right" }}>
                            <div style={{ fontSize: "14px", fontWeight: 800, color: "#083A38" }}>
                              5 pts
                            </div>
                            <div style={{ fontSize: "10.5px", fontWeight: 700, color: "#5C5A54" }}>
                              Grade A
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div
                      style={{
                        fontSize: "12px",
                        color: "#5C5A54",
                        fontWeight: 600,
                        marginBottom: "12px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>+1 No-Fail Bonus Point (no F grade)</span>
                      <strong style={{ color: "#083A38", fontWeight: 800 }}>16 pts max</strong>
                    </div>

                    {isBoth && sharedOverlap.length > 0 && (
                      <div
                        style={{
                          background: "#FFFDF7",
                          border: "1px solid #EFE0B9",
                          borderRadius: "12px",
                          padding: "9px 11px",
                          fontSize: "12px",
                          color: "#083A38",
                          fontWeight: 600,
                          marginBottom: "10px",
                          lineHeight: 1.4,
                        }}
                      >
                        <strong style={{ color: "#9E6A00", fontWeight: 800 }}>Smart Overlap:</strong>{" "}
                        {sharedOverlap.join(", ")} count toward both your UTME 400 &amp; JUPEB 16 points.
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        marginBottom: "10px",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "10.5px",
                          fontWeight: 800,
                          letterSpacing: "0.08em",
                          color: "#5C5A54",
                          textTransform: "uppercase",
                        }}
                      >
                        YOUR 400-MARK UTME BREAKDOWN
                      </span>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 800,
                          color: "#083A38",
                          background: "#FAF7F0",
                          border: "1px solid #ECE7DB",
                          borderRadius: "999px",
                          padding: "2px 9px",
                        }}
                      >
                        180 Qs · 120 Mins
                      </span>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginBottom: "12px" }}>
                      {subjects.slice(0, 4).map((sub) => (
                        <div
                          key={sub}
                          style={{
                            background: "#FAF7F0",
                            border: "1px solid #ECE7DB",
                            borderRadius: "12px",
                            padding: "9px 11px",
                          }}
                        >
                          <div style={{ fontSize: "13px", fontWeight: 800, color: "#083A38" }}>{sub}</div>
                          <div style={{ fontSize: "11px", fontWeight: 600, color: "#5C5A54", marginTop: "2px" }}>
                            {sub === "Use of English" ? "60 Qs · 100 marks" : "40 Qs · 100 marks"}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {/* How Your Daily Minutes Work + Early Finish Peace of Mind */}
                <div
                  style={{
                    background: "#FAF7F0",
                    border: "1px solid #ECE7DB",
                    borderRadius: "13px",
                    padding: "11px 12px",
                  }}
                >
                  <div
                    style={{
                      fontSize: "11px",
                      fontWeight: 800,
                      color: "#083A38",
                      letterSpacing: "0.04em",
                      marginBottom: "4px",
                    }}
                  >
                    HOW YOUR {dailyMins} MINS / DAY WORKS
                  </div>
                  <div style={{ fontSize: "12.5px", color: "#5C5A54", lineHeight: 1.44, fontWeight: 500 }}>
                    {hasJupeb
                      ? `${Math.round(dailyMins * 0.45)}m Concept Room + ${Math.round(
                          dailyMins * 0.3
                        )}m Past MCQs + ${
                          dailyMins - Math.round(dailyMins * 0.45) - Math.round(dailyMins * 0.3)
                        }m Written Theory steps — finishes your syllabus ${bufferWeeks} weeks early for full mocks.`
                      : `${Math.round(dailyMins * 0.5)}m Concept Room + ${
                          dailyMins - Math.round(dailyMins * 0.5)
                        }m Timed Past Questions — finishes your syllabus ${bufferWeeks} weeks early for full mocks.`}
                  </div>
                </div>
              </div>

              {/* Signature CrediQ Deep Forest Architectural CTA */}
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
                  background: "#083A38",
                  color: "#FAF7F0",
                  fontSize: "16px",
                  fontWeight: 800,
                  letterSpacing: "0.01em",
                  cursor: saving ? "wait" : "pointer",
                  fontFamily: "'Onest', sans-serif",
                  boxShadow: "0 12px 26px rgba(8, 58, 56, 0.18)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "10px",
                }}
              >
                <span>
                  {saving
                    ? "Opening Your Study Room…"
                    : `Start Today’s ${dailyMins}-Min Plan`}
                </span>
                <span style={{ color: "#FAB008" }}>→</span>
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

const SUBJECT_PERSONAL_COACH_NOTE = {
  Physics: "Examiners place the unconverted cm/g answer as Option A — convert to SI units before calculating.",
  Chemistry: "Check mole ratios and oxidation states carefully — balancing signs saves 2–3 easy marks per paper.",
  Biology: "Watch contrasting terms (mitosis vs meiosis, xylem vs phloem) — read every word in the stem.",
  Mathematics: "Verify negative signs and domain restrictions before locking your final expression.",
  Economics: "Distinguish movement along a curve from a shift of the entire curve — a classic JUPEB & UTME trap.",
  Accounting: "Keep debit/credit entries balanced and label workings clearly — method marks protect your grade.",
  "Principles of Accounts": "Check opening vs closing balances twice before picking the trial balance figure.",
  Government: "Anchor every constitutional or organ-of-government answer to the exact date and function asked.",
  "Use of English": "In nearest-in-meaning & comprehension, read the full sentence context — familiar words carry secondary meanings.",
  "Literature in English": "Spot the dominant literary device in context first before eliminating close distractors.",
  CRS: "Connect the quote or parable directly to its speaker, audience, and immediate lesson.",
  "Christian Religious Studies": "Connect the quote or parable directly to its speaker, audience, and immediate lesson.",
  Geography: "Check map scale ratios and contour intervals first before estimating gradient or distance.",
  "Agricultural Science": "Link soil, crop, and livestock answers to their specific Nigerian ecological zone or causal organism.",
  "Business Studies": "Tie management and commerce definitions directly to the real business scenario in the prompt.",
  Commerce: "Watch trade documents and credit instruments — match each document to who issues it and when.",
};

/**
 * 3. PRE-TEST PERSONAL BRIEF (Warm Ivory 85/12/3 Editorial Dossier)
 * Connects today's paper directly to the student's personal countdown, daily minutes habit,
 * and JUPEB 16-point Direct Entry / UTME 400 stake — with instant tap-to-start + comfortable read time.
 */
export function ExamDeskBriefLoader({
  learnerName = "",
  examTrack = "JUPEB",
  paperFormat = "objective",
  daysLeft = 180,
  dailyMins = 35,
  subject = "Physics",
  modeTitle = "Standard Test",
  questionCountLabel = "30",
  timeLabel = "25m",
  paceLabel = "40s / Q",
  onStartNow = null,
  mascot = null,
}) {
  useEffect(() => {
    const t1 = setTimeout(() => safeVibrate(8), 240);
    const t2 = setTimeout(() => safeVibrate(10), 620);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const cleanFirst =
    learnerName &&
    learnerName.trim() &&
    !["scholar", "student", "learner", "guest"].includes(learnerName.trim().toLowerCase())
      ? learnerName.trim().split(/\s+/)[0]
      : "";

  const isJupeb = examTrack === "JUPEB";
  const isFullUtme = subject.includes("UTME");

  const stakeLine = isJupeb
    ? paperFormat === "theory"
      ? "Units 001–004 · Carries 5 of your 16 Direct Entry pts · Written Theory Rubric"
      : "Units 001–004 · Carries 5 of your 16 Direct Entry pts · Objective Paper"
    : isFullUtme
    ? "4 Subjects Combined · Full 400-Mark UTME Simulation"
    : "Carries 100 of your 400 UTME marks";

  const coachTip =
    paperFormat === "theory"
      ? "State formulas/definitions first and show each step clearly — JUPEB awards method marks even before the final line."
      : SUBJECT_PERSONAL_COACH_NOTE[subject] ||
        "Read the full stem before looking at options — keep a calm, steady rhythm on the first 5 questions.";

  const personalMetrics = [
    { label: `TO ${examTrack}`, value: `${daysLeft}d` },
    { label: "DAILY GOAL", value: `${dailyMins}m/day` },
    { label: "THIS PAPER", value: `${questionCountLabel} · ${timeLabel}` },
  ];

  return (
    <div
      style={{
        minHeight: "88dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "22px 18px",
        background: "#FAF7F0",
        fontFamily: "'Onest', sans-serif",
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: CQ_EASE }}
        style={{
          width: "100%",
          maxWidth: "418px",
        }}
      >
        {/* Top Personal Context Kicker */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "10px",
            padding: "0 2px",
          }}
        >
          <span
            style={{
              fontSize: "10.5px",
              fontWeight: 800,
              letterSpacing: "0.11em",
              color: "#5C5A54",
              textTransform: "uppercase",
            }}
          >
            {cleanFirst ? `${cleanFirst.toUpperCase()}’S SESSION BRIEF` : `${examTrack} SESSION BRIEF`}
          </span>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "11px",
              fontWeight: 800,
              color: "#083A38",
            }}
          >
            <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#FAB008" }} />
            Pace: {paceLabel}
          </span>
        </div>

        {/* Clean Warm Ivory & White Editorial Dossier */}
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #ECE7DB",
            borderRadius: "24px",
            padding: "22px 20px 20px",
            boxShadow: "0 18px 40px rgba(8, 58, 56, 0.06)",
            marginBottom: "14px",
          }}
        >
          <div style={{ fontSize: "12px", fontWeight: 700, color: "#5C5A54", marginBottom: "4px" }}>
            {modeTitle}
          </div>
          <h2
            style={{
              fontSize: "27px",
              fontWeight: 800,
              color: "#083A38",
              letterSpacing: "-0.025em",
              lineHeight: 1.14,
              margin: "0 0 6px",
            }}
          >
            {subject}
            <span style={{ color: "#FAB008" }}>.</span>
          </h2>
          <div
            style={{
              fontSize: "12.5px",
              fontWeight: 700,
              color: "#083A38",
              background: "#FAF7F0",
              border: "1px solid #ECE7DB",
              borderRadius: "10px",
              padding: "7px 11px",
              marginBottom: "16px",
            }}
          >
            {stakeLine}
          </div>

          {/* Personal Countdown + Daily Habit + Paper Scope Strip */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1.15fr",
              background: "#062B29",
              borderRadius: "16px",
              padding: "13px 14px",
              marginBottom: "16px",
              color: "#FAF7F0",
            }}
          >
            {personalMetrics.map((m, idx) => (
              <div
                key={m.label}
                style={{
                  textAlign: idx === 0 ? "left" : idx === 1 ? "center" : "right",
                  borderRight: idx < 2 ? "1px solid rgba(250,247,240,0.14)" : "none",
                  paddingRight: idx === 0 ? "8px" : idx === 1 ? "6px" : 0,
                  paddingLeft: idx === 2 ? "8px" : idx === 1 ? "6px" : 0,
                }}
              >
                <div
                  style={{
                    fontSize: "16px",
                    fontWeight: 800,
                    color: idx === 1 ? "#FAB008" : "#FAF7F0",
                    lineHeight: 1.15,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {m.value}
                </div>
                <div
                  style={{
                    fontSize: "9.5px",
                    fontWeight: 700,
                    letterSpacing: "0.07em",
                    color: "rgba(250,247,240,0.62)",
                    marginTop: "3px",
                  }}
                >
                  {m.label}
                </div>
              </div>
            ))}
          </div>

          {/* Personal Subject Note from Q */}
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: "11px",
              background: "#FFFDF7",
              border: "1px solid #EFE0B9",
              borderRadius: "15px",
              padding: "12px 13px",
              marginBottom: onStartNow ? "16px" : "4px",
            }}
          >
            {mascot && (
              <div style={{ width: "42px", height: "42px", flexShrink: 0, marginTop: "1px" }}>
                {mascot}
              </div>
            )}
            <div>
              <div
                style={{
                  fontSize: "10px",
                  fontWeight: 800,
                  letterSpacing: "0.07em",
                  color: "#9E6A00",
                  textTransform: "uppercase",
                  marginBottom: "2px",
                }}
              >
                WHAT TO WATCH IN {subject.toUpperCase()}
              </div>
              <div style={{ fontSize: "13px", lineHeight: 1.44, color: "#083A38", fontWeight: 600 }}>
                {coachTip}
              </div>
            </div>
          </div>

          {onStartNow && (
            <button
              type="button"
              onClick={() => {
                safeVibrate(12);
                onStartNow();
              }}
              className="btn-press"
              style={{
                width: "100%",
                height: "52px",
                borderRadius: "14px",
                border: "none",
                background: "#083A38",
                color: "#FAF7F0",
                fontSize: "15.5px",
                fontWeight: 800,
                cursor: "pointer",
                fontFamily: "'Onest', sans-serif",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
              }}
            >
              <span>Begin Paper Now</span>
              <span style={{ color: "#FAB008" }}>→</span>
            </button>
          )}
        </div>

        {/* Calm 5.2s Auto-Open Hairline Rule */}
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
            transition={{ duration: 5.1, ease: "linear" }}
            style={{ height: "100%", borderRadius: "999px", background: "#083A38" }}
          />
        </div>
      </motion.div>
    </div>
  );
}
