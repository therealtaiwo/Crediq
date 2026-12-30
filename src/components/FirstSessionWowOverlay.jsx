import React, { useEffect, useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { QMascotImage } from "./CrediQIcons";

/**
 * FirstSessionWowOverlay
 * Appears smoothly ~1.8s after a brand-new student lands on HomeScreen for the first time.
 * Shows an animated 3 -> 2 -> 1 golden countdown ring with Q celebrating.
 * If the student takes no action, it auto-launches straight into their first 5-question Guided Practice.
 * If they tap "Explore Home first", it dismisses cleanly without trapping them.
 */
export default function FirstSessionWowOverlay({
  user,
  subject,
  examTrack = "JAMB",
  onLaunchNow,
  onExploreHome,
}) {
  const [visible, setVisible] = useState(false);
  const [countdownReady, setCountdownReady] = useState(false);
  const [count, setCount] = useState(3);
  const [launching, setLaunching] = useState(false);
  const launchedRef = useRef(false);

  const rawName = String(user?.name || "").trim();
  const firstName =
    rawName && !/^(guest|student|learner|scholar)$/i.test(rawName)
      ? rawName.split(/\s+/)[0]
      : "";

  const examLabel = String(examTrack || user?.examTrack || "JAMB").toUpperCase();
  const scoreScale = examLabel === "JUPEB" ? "/16" : "/400";
  const targetSub = subject || user?.subjects?.[0] || (examLabel === "JAMB" ? "Use of English" : "Physics");

  // Let the student actually breathe & admire HomeScreen for 3.5s first
  useEffect(() => {
    const showTimer = setTimeout(() => setVisible(true), 3500);
    return () => clearTimeout(showTimer);
  }, []);

  // Give 1.2s to read the headline cleanly before starting the 3 -> 2 -> 1 ticks
  useEffect(() => {
    if (!visible) return;
    const readyTimer = setTimeout(() => setCountdownReady(true), 1200);
    return () => clearTimeout(readyTimer);
  }, [visible]);

  // Drive a calm, unhurried 3 -> 2 -> 1 -> Go countdown (1.25s per beat)
  useEffect(() => {
    if (!visible || !countdownReady || launchedRef.current) return;
    if (count > 0) {
      const t = setTimeout(() => setCount((c) => c - 1), 1250);
      return () => clearTimeout(t);
    }
    // Reached 0 -> calm "Let's go!" beat then auto-launch
    launchedRef.current = true;
    setLaunching(true);
    const goTimer = setTimeout(() => {
      onLaunchNow && onLaunchNow(targetSub);
    }, 700);
    return () => clearTimeout(goTimer);
  }, [visible, countdownReady, count, onLaunchNow, targetSub]);

  const handleStartNow = () => {
    if (launchedRef.current) return;
    launchedRef.current = true;
    setLaunching(true);
    onLaunchNow && onLaunchNow(targetSub);
  };

  const handleDismiss = () => {
    launchedRef.current = true;
    onExploreHome && onExploreHome();
  };

  const ringRadius = 38;
  const ringCirc = 2 * Math.PI * ringRadius;
  const progress = count === 3 ? 0.08 : count === 2 ? 0.42 : count === 1 ? 0.76 : 1;
  const dashOffset = ringCirc * (1 - progress);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 260,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            background: "rgba(4, 24, 22, 0.62)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
            padding: "16px 14px 20px",
          }}
        >
          <motion.div
            initial={{ y: 90, scale: 0.94, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 80, scale: 0.95, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            style={{
              width: "100%",
              maxWidth: 440,
              borderRadius: 30,
              padding: "26px 22px 22px",
              background:
                "radial-gradient(circle at 82% 16%, rgba(250,176,8,0.22) 0%, rgba(16,96,76,0.34) 44%, #042F2E 100%)",
              border: "2px solid rgba(250, 176, 8, 0.52)",
              boxShadow: "0 28px 72px rgba(0, 0, 0, 0.52)",
              color: "#FFFDF8",
              textAlign: "center",
              position: "relative",
              overflow: "hidden",
              fontFamily: "'Onest', -apple-system, BlinkMacSystemFont, sans-serif",
            }}
          >
            {/* Subtle glowing celebration Q */}
            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
              style={{
                width: 112,
                height: 112,
                margin: "0 auto 8px",
                filter: "drop-shadow(0 16px 26px rgba(0,0,0,0.42))",
              }}
            >
              <QMascotImage
                pose="celebration"
                size={256}
                alt="Q starting your first session"
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </motion.div>

            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 13px",
                borderRadius: 999,
                background: "rgba(250, 176, 8, 0.16)",
                border: "1px solid rgba(250, 176, 8, 0.45)",
                color: "#FAB008",
                fontSize: 11.5,
                fontWeight: 800,
                letterSpacing: "0.09em",
                textTransform: "uppercase",
                marginBottom: 10,
              }}
            >
              FIRST SCORE CHECK · {examLabel} {scoreScale}
            </div>

            <h2
              style={{
                fontSize: 24,
                fontWeight: 900,
                lineHeight: 1.15,
                letterSpacing: "-0.025em",
                color: "#FFFDF8",
                margin: "0 0 8px",
              }}
            >
              {firstName
                ? `Let's find your real score, ${firstName}.`
                : "Let's find your real score."}
            </h2>

            <p
              style={{
                fontSize: 14,
                color: "rgba(255, 253, 248, 0.80)",
                lineHeight: 1.45,
                margin: "0 auto 18px",
                maxWidth: 320,
              }}
            >
              5 quick <strong style={{ color: "#FAB008" }}>{targetSub}</strong> questions — Q explains every mistake simply so you see where you stand right now.
            </p>

            {/* Animated 3 -> 2 -> 1 Golden Countdown Ring */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                marginBottom: 20,
              }}
            >
              <div style={{ position: "relative", width: 92, height: 92 }}>
                <svg width="92" height="92" style={{ transform: "rotate(-90deg)" }}>
                  <circle
                    cx="46"
                    cy="46"
                    r={ringRadius}
                    fill="rgba(255,253,248,0.06)"
                    stroke="rgba(255,253,248,0.16)"
                    strokeWidth="6"
                  />
                  <motion.circle
                    cx="46"
                    cy="46"
                    r={ringRadius}
                    fill="none"
                    stroke="#FAB008"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    animate={{ strokeDashoffset: dashOffset }}
                    transition={{ duration: 0.55, ease: "easeOut" }}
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
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={launching ? "go" : count}
                      initial={{ scale: 0.55, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 1.35, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 420, damping: 22 }}
                      style={{
                        fontSize: launching ? 20 : 36,
                        fontWeight: 900,
                        color: "#FAB008",
                        letterSpacing: "-0.03em",
                      }}
                    >
                      {launching ? "GO!" : count}
                    </motion.span>
                  </AnimatePresence>
                </div>
              </div>
              <div
                style={{
                  marginTop: 8,
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: "rgba(255, 253, 248, 0.74)",
                }}
              >
                {launching
                  ? `Launching ${targetSub}…`
                  : `First session starts in ${count}…`}
              </div>
            </div>

            <button
              type="button"
              onClick={handleStartNow}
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
                boxShadow: "0 12px 28px rgba(250, 176, 8, 0.34)",
                marginBottom: 10,
              }}
            >
              Start Now →
            </button>

            <button
              type="button"
              onClick={handleDismiss}
              style={{
                background: "none",
                border: "none",
                color: "rgba(255, 253, 248, 0.70)",
                fontFamily: "'Onest', sans-serif",
                fontSize: 13.5,
                fontWeight: 600,
                cursor: "pointer",
                padding: "6px 14px",
              }}
            >
              Explore Home first
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
