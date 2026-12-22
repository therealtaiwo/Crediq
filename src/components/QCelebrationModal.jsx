import React, { useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { QMascotImage } from "./CrediQIcons";

const EASE_OUT = [0.22, 1, 0.36, 1];
const CONFETTI_COLORS = ["#FAB008", "#18A974", "#FFFDF6", "#F59E0B", "#34D399"];

const CELEBRATION_COPY = {
  pro_upgrade: {
    eyebrow: "CREDIQ PASS UNLOCKED",
    title: "You're on CrediQ Pass.",
    body: "Unlimited Q explanations, full study chapters, timed mocks, and theory marking are all open for the next 30 days.",
    cta: "Start studying",
    pose: "celebration",
    accent: "#FAB008",
  },
  pro_renewal: {
    eyebrow: "PASS RENEWED",
    title: "Another 30 days locked in.",
    body: "Glad you're staying consistent. Your CrediQ Pass has been extended and Q is ready for your next stretch.",
    cta: "Keep going",
    pose: "proud",
    accent: "#18A974",
  },
  streak_milestone: {
    eyebrow: "CONSISTENCY MILESTONE",
    title: "You kept the streak alive.",
    body: "Showing up day after day is how strong JAMB and JUPEB scores are built. Q is right here with you.",
    cta: "Keep the momentum",
    pose: "celebration",
    accent: "#FAB008",
  },
  first_win: {
    eyebrow: "FIRST SESSION DONE",
    title: "First session in the bag.",
    body: "Now Q can see how you performed and point you to the exact topic that will lift your score next.",
    cta: "See my next move",
    pose: "proud",
    accent: "#18A974",
  },
};

function fmtExpiry(iso) {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString("en-NG", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return null;
  }
}

export default function QCelebrationModal({ celebration, onClose }) {
  const particles = useMemo(
    () =>
      Array.from({ length: 24 }).map((_, i) => {
        const angle = (Math.PI * 2 * i) / 24 + (i % 3) * 0.14;
        const dist = 95 + (i % 4) * 32;
        return {
          id: i,
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist - 28,
          rotate: (i % 2 === 0 ? 1 : -1) * (120 + (i % 5) * 45),
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          w: i % 3 === 0 ? 10 : 7,
          h: i % 3 === 0 ? 5 : 7,
          delay: (i % 6) * 0.03,
        };
      }),
    []
  );

  const preset = celebration ? CELEBRATION_COPY[celebration.type] || CELEBRATION_COPY.pro_upgrade : null;
  const title = celebration?.title || preset?.title;
  const body = celebration?.body || preset?.body;
  const eyebrow = celebration?.eyebrow || preset?.eyebrow;
  const cta = celebration?.cta || preset?.cta || "Continue";
  const expiryText = fmtExpiry(celebration?.expiryIso);

  return (
    <AnimatePresence>
      {celebration && preset && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9995,
            background: "rgba(6, 33, 27, 0.72)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 18,
          }}
        >
          <motion.div
            initial={{ scale: 0.86, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.92, y: 18, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 400,
              background: "linear-gradient(165deg, #062E22 0%, #0B4644 62%, #073329 100%)",
              borderRadius: 28,
              border: "2px solid rgba(250, 176, 8, 0.55)",
              padding: "28px 22px 24px",
              textAlign: "center",
              color: "#FFFFFF",
              position: "relative",
              overflow: "hidden",
              boxShadow: "0 28px 70px rgba(0, 0, 0, 0.42)",
              fontFamily: "'Onest', system-ui, -apple-system, sans-serif",
            }}
          >
            {/* Soft golden radial halo behind Q */}
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                top: -36,
                left: "50%",
                transform: "translateX(-50%)",
                width: 240,
                height: 240,
                borderRadius: "50%",
                background:
                  "radial-gradient(circle, rgba(250,176,8,0.34) 0%, rgba(24,169,116,0.12) 48%, transparent 72%)",
                pointerEvents: "none",
              }}
            />

            {/* Confetti burst */}
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                top: 96,
                left: "50%",
                width: 0,
                height: 0,
                pointerEvents: "none",
              }}
            >
              {particles.map((p) => (
                <motion.span
                  key={p.id}
                  initial={{ x: 0, y: 0, scale: 0.2, opacity: 1, rotate: 0 }}
                  animate={{
                    x: p.x,
                    y: p.y + 42,
                    scale: [0.3, 1.15, 0.9],
                    opacity: [1, 1, 0],
                    rotate: p.rotate,
                  }}
                  transition={{ duration: 1.05, delay: p.delay, ease: EASE_OUT }}
                  style={{
                    position: "absolute",
                    width: p.w,
                    height: p.h,
                    borderRadius: 2.5,
                    background: p.color,
                  }}
                />
              ))}
            </div>

            {/* Animated Q Mascot */}
            <motion.div
              initial={{ scale: 0.45, y: 20, rotate: -6 }}
              animate={{ scale: 1, y: [0, -7, 0], rotate: 0 }}
              transition={{
                scale: { type: "spring", stiffness: 340, damping: 18 },
                y: { repeat: Infinity, duration: 2.6, ease: "easeInOut", delay: 0.35 },
              }}
              style={{
                width: 136,
                height: 136,
                margin: "0 auto 10px",
                position: "relative",
                zIndex: 2,
              }}
            >
              <QMascotImage
                pose={preset.pose}
                size={256}
                alt="Q celebrating"
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </motion.div>

            <div
              style={{
                display: "inline-block",
                padding: "4px 11px",
                borderRadius: 99,
                background: "rgba(250, 176, 8, 0.16)",
                border: "1px solid rgba(250, 176, 8, 0.35)",
                color: "#FAB008",
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                marginBottom: 10,
                position: "relative",
                zIndex: 2,
              }}
            >
              {eyebrow}
            </div>

            <h2
              style={{
                fontSize: 25,
                fontWeight: 900,
                lineHeight: 1.14,
                margin: "0 0 8px",
                letterSpacing: "-0.02em",
                color: "#FFFFFF",
                position: "relative",
                zIndex: 2,
              }}
            >
              {title}
            </h2>

            <p
              style={{
                fontSize: 14,
                color: "rgba(255, 252, 243, 0.86)",
                lineHeight: 1.5,
                margin: "0 0 16px",
                position: "relative",
                zIndex: 2,
              }}
            >
              {body}
            </p>

            {(expiryText || celebration?.badgeText) && (
              <div
                style={{
                  background: "rgba(255, 255, 255, 0.08)",
                  border: "1px solid rgba(255, 255, 255, 0.14)",
                  borderRadius: 14,
                  padding: "10px 14px",
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: "#E8F7F0",
                  marginBottom: 18,
                  position: "relative",
                  zIndex: 2,
                }}
              >
                {celebration?.badgeText || `Active through ${expiryText} · No auto-debit`}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="btn-press"
              style={{
                width: "100%",
                height: 52,
                borderRadius: 16,
                border: "none",
                background: "#FAB008",
                color: "#062E22",
                fontSize: 15.5,
                fontWeight: 800,
                cursor: "pointer",
                fontFamily: "inherit",
                boxShadow: "0 10px 24px rgba(250, 176, 8, 0.3)",
                position: "relative",
                zIndex: 2,
              }}
            >
              {cta} →
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
