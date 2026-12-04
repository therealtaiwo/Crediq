import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";

// Shared Apple-HIG / Duolingo-inspired motion language for CrediQ
export const CQ_EASE = [0.22, 1, 0.36, 1];

export const CQ_SPRING = {
  snappy: { type: "spring", stiffness: 460, damping: 32, mass: 0.8 },
  gentle: { type: "spring", stiffness: 280, damping: 28, mass: 0.9 },
  tactile: { type: "spring", stiffness: 520, damping: 24, mass: 0.65 },
};

/**
 * Smoothly animates a numeric value (scores, readiness %, streaks, speeds)
 * using requestAnimationFrame with ease-out quartic curve and tabular-nums.
 */
export function AnimatedNumber({
  value = 0,
  duration = 720,
  prefix = "",
  suffix = "",
  decimals = 0,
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

    // Respect reduced motion preference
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
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Ease-out quartic for a snappy start and velvety settle
      const eased = 1 - Math.pow(1 - t, 4);
      const current = startVal + diff * eased;
      setDisplay(current);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        fromRef.current = target;
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);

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

/**
 * Staggered container for card grids and vertical stacks.
 */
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

/**
 * Individual staggered item gliding subtly upward into place.
 */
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
 * Psychologically alive, step-by-step preparation loader (Classroom / Exam Hall).
 * Cycles through active steps with a smooth Gold progress bar so students feel
 * Q actively preparing their lesson or exam paper — never a dead spinner.
 */
export function PurposefulPrepLoader({
  eyebrow = "PREPARING",
  title = "Setting up your classroom",
  subtitle = "",
  steps = [
    "Wiping the board…",
    "Drawing diagrams & formulas…",
    "Opening your materials…",
  ],
  mascot = null,
}) {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    setStepIdx(0);
    const id = setInterval(() => {
      setStepIdx((prev) => (prev < steps.length - 1 ? prev + 1 : prev));
    }, 620);
    return () => clearInterval(id);
  }, [steps.length, title]);

  const pct = Math.min(96, Math.round(((stepIdx + 1) / Math.max(1, steps.length)) * 88) + 8);

  return (
    <div
      style={{
        minHeight: "82dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 20px",
        background: "#FFFCF3",
        fontFamily: "'Onest', sans-serif",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "360px",
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        {mascot && (
          <motion.div
            animate={{ y: [0, -7, 0] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
            style={{ width: "136px", height: "136px", marginBottom: "14px" }}
          >
            {mascot}
          </motion.div>
        )}

        <div
          style={{
            fontSize: "11.5px",
            fontWeight: 800,
            color: "#16684A",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            marginBottom: "6px",
          }}
        >
          {eyebrow}
        </div>

        <h2
          style={{
            fontSize: "24px",
            fontWeight: 800,
            color: "#0B4644",
            lineHeight: 1.18,
            margin: "0 0 6px",
          }}
        >
          {title}
          <span className="cq-gold-dot">.</span>
        </h2>

        {subtitle && (
          <div
            style={{
              fontSize: "14px",
              fontWeight: 600,
              color: "#56645E",
              marginBottom: "18px",
            }}
          >
            {subtitle}
          </div>
        )}

        {/* Live Gold Progress Bar */}
        <div
          style={{
            width: "100%",
            height: "6px",
            borderRadius: "999px",
            background: "#E6ECE8",
            overflow: "hidden",
            marginBottom: "16px",
          }}
        >
          <motion.div
            initial={{ width: "12%" }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.55, ease: CQ_EASE }}
            style={{
              height: "100%",
              borderRadius: "999px",
              background: "#FAB008",
            }}
          />
        </div>

        {/* Active Step Checklist */}
        <div
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            textAlign: "left",
          }}
        >
          {steps.map((label, idx) => {
            const done = idx < stepIdx;
            const active = idx === stepIdx;
            return (
              <div
                key={idx}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  opacity: idx > stepIdx ? 0.42 : 1,
                  transition: "opacity 220ms ease",
                }}
              >
                <span
                  style={{
                    width: "20px",
                    height: "20px",
                    borderRadius: "50%",
                    background: done ? "#16684A" : active ? "#FAB008" : "#E4E8E3",
                    color: done ? "#FFFFFF" : "#0B4644",
                    fontSize: "11px",
                    fontWeight: 900,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {done ? "✓" : idx + 1}
                </span>
                <span
                  style={{
                    fontSize: "13.5px",
                    fontWeight: active ? 800 : 600,
                    color: active ? "#0B4644" : "#56645E",
                  }}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
