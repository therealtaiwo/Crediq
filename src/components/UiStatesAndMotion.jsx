import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

const EASE_OUT = [0.22, 1, 0.36, 1];

/**
 * 1. Live Offline / Reconnected Banner (UI State 06: Offline)
 * Keeps what the student already loaded and clearly communicates offline mode.
 */
export function OfflineBanner() {
  const [offline, setOffline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine === false : false
  );
  const [justReconnected, setJustReconnected] = useState(false);

  useEffect(() => {
    const onOffline = () => {
      setOffline(true);
      setJustReconnected(false);
    };
    const onOnline = () => {
      setOffline(false);
      setJustReconnected(true);
      setTimeout(() => setJustReconnected(false), 2600);
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  return (
    <AnimatePresence>
      {(offline || justReconnected) && (
        <motion.div
          initial={{ y: -44, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -44, opacity: 0 }}
          transition={{ duration: 0.24, ease: EASE_OUT }}
          role="status"
          aria-live="polite"
          style={{
            position: "fixed",
            top: 10,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 9998,
            padding: "8px 16px",
            borderRadius: 99,
            fontSize: 12.5,
            fontWeight: 700,
            fontFamily: "Onest, system-ui, sans-serif",
            background: offline ? "#1F2937" : "#0B6E4F",
            color: "#FFFFFF",
            boxShadow: "0 10px 28px rgba(0,0,0,0.22)",
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            whiteSpace: "nowrap",
            maxWidth: "92vw",
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: offline ? "#F5A623" : "#4ADE80",
              flexShrink: 0,
            }}
          />
          {offline
            ? "You're offline · Showing saved questions & notes"
            : "Back online · Synced"}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * 2. Smooth Tabular-Nums Animated Counter (Video 2: Number Counter)
 */
export function AnimatedCounter({
  value = 0,
  prefix = "",
  suffix = "",
  duration = 380,
  className = "",
  style,
}) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(target);

  useEffect(() => {
    const startVal = prevRef.current;
    if (startVal === target) {
      setDisplay(target);
      return;
    }
    let rafId = 0;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      // Cubic ease-out (fast start, soft stop — never linear)
      const eased = 1 - Math.pow(1 - p, 3);
      const next = Math.round(startVal + (target - startVal) * eased);
      setDisplay(next);
      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = target;
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);

  return (
    <span className={`cq-num ${className}`} style={style}>
      {prefix}
      {display.toLocaleString()}
      {suffix}
    </span>
  );
}

/**
 * 3. Shimmering Skeleton Card (UI State 07: Skeleton Loading)
 */
export function SkeletonCard({ lines = 3, height = 16, style }) {
  return (
    <div className="cq-skeleton-card" style={style} aria-hidden="true">
      <div className="cq-skeleton" style={{ height: 14, width: "36%", marginBottom: 12 }} />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="cq-skeleton"
          style={{
            height,
            width: idx === lines - 1 ? "64%" : "100%",
            marginBottom: idx === lines - 1 ? 0 : 10,
          }}
        />
      ))}
    </div>
  );
}

/**
 * 4. Micro-Particle Celebration Burst (Video 3: Particle Feedback, 360ms)
 */
const PARTICLES = [
  { dx: "-34px", dy: "-28px", color: "#F5A623" },
  { dx: "34px", dy: "-26px", color: "#18A974" },
  { dx: "-42px", dy: "6px", color: "#18A974" },
  { dx: "42px", dy: "8px", color: "#F5A623" },
  { dx: "-22px", dy: "32px", color: "#F5A623" },
  { dx: "24px", dy: "30px", color: "#18A974" },
  { dx: "0px", dy: "-40px", color: "#FBBF24" },
  { dx: "0px", dy: "38px", color: "#34D399" },
];

export function MicroCelebrationBurst({ triggerKey }) {
  if (!triggerKey) return null;
  return (
    <span
      key={triggerKey}
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "visible",
        zIndex: 20,
      }}
    >
      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className="cq-particle-dot"
          style={{
            background: p.color,
            "--dx": p.dx,
            "--dy": p.dy,
          }}
        />
      ))}
    </span>
  );
}

/**
 * 5. Circular Theme-Switch Reveal (Video 3: Theme Switching from exact tap point)
 */
export function runWithThemeCircleReveal(applyThemeChange, clientX, clientY) {
  if (
    typeof document === "undefined" ||
    typeof document.startViewTransition !== "function" ||
    (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  ) {
    applyThemeChange();
    return;
  }

  const x = Number.isFinite(clientX) ? clientX : window.innerWidth - 48;
  const y = Number.isFinite(clientY) ? clientY : 36;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  try {
    const transition = document.startViewTransition(() => {
      applyThemeChange();
    });
    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 420,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        }
      );
    }).catch(() => {});
  } catch {
    applyThemeChange();
  }
}
