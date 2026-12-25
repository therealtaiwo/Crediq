import React, { useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { QMascotImage, GoldStarIcon, ArrowRightBoldIcon } from "./CrediQIcons";

const EASE_OUT = [0.22, 1, 0.36, 1];
const CONFETTI_COLORS = ["#FAB008", "#16A36E", "#FFFDF6", "#FFE082", "#34D399"];

const CELEBRATION_COPY = {
  pro_upgrade: {
    eyebrow: "CREDIQ PASS UNLOCKED",
    speech: "Welcome to\nCrediQ Pass!",
    title: "Full access unlocked.",
    body: "Unlimited Q explanations, study chapters, timed mocks, and theory marking are all open for the next 30 days.",
    cta: "Start studying",
    pose: "celebration",
  },
  pro_renewal: {
    eyebrow: "PASS RENEWED",
    speech: "30 more days\nlocked in!",
    title: "Consistency wins.",
    body: "Your CrediQ Pass has been extended for another 30 days. Let's keep watching your projected score climb.",
    cta: "Keep going",
    pose: "proud",
  },
  streak_milestone: {
    eyebrow: "STREAK MILESTONE",
    speech: "Momentum looks\ngood on you!",
    title: "You kept the streak alive.",
    body: "Showing up day after day is how top JAMB and JUPEB scores are built. Q is right here with you.",
    cta: "Keep the momentum",
    pose: "celebration",
  },
  first_win: {
    eyebrow: "FIRST SESSION COMPLETE",
    speech: "Session one\nin the bag!",
    title: "Your score tracker is live.",
    body: "Now Q can spot weak topics early and point you to the single move that lifts your projected score fastest.",
    cta: "See my next move",
    pose: "proud",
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
      Array.from({ length: 22 }).map((_, i) => {
        const angle = (Math.PI * 2 * i) / 22 + (i % 3) * 0.14;
        const dist = 85 + (i % 4) * 30;
        return {
          id: i,
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist - 22,
          rotate: (i % 2 === 0 ? 1 : -1) * (110 + (i % 5) * 40),
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          w: i % 3 === 0 ? 9 : 6,
          h: i % 3 === 0 ? 5 : 6,
          delay: (i % 6) * 0.03,
        };
      }),
    []
  );

  const preset = celebration
    ? CELEBRATION_COPY[celebration.type] || CELEBRATION_COPY.pro_upgrade
    : null;
  const title = celebration?.title || preset?.title;
  const body = celebration?.body || preset?.body;
  const eyebrow = celebration?.eyebrow || preset?.eyebrow;
  const cta = celebration?.cta || preset?.cta || "Continue";
  const speechLines = String(celebration?.speech || preset?.speech || "Nice work!").split("\n");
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
            background: "rgba(6, 26, 24, 0.64)",
            backdropFilter: "blur(7px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px 18px",
            fontFamily: "var(--cq-font, 'Onest', sans-serif)",
          }}
        >
          <motion.div
            initial={{ scale: 0.9, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 340, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "412px",
              position: "relative",
            }}
          >
            {/* Subtle Confetti Burst Behind Perched Q */}
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                top: "68px",
                right: "72px",
                width: 0,
                height: 0,
                pointerEvents: "none",
                zIndex: 1,
              }}
            >
              {particles.map((p) => (
                <motion.span
                  key={p.id}
                  initial={{ x: 0, y: 0, scale: 0.2, opacity: 1, rotate: 0 }}
                  animate={{
                    x: p.x,
                    y: p.y,
                    scale: [0.3, 1.1, 0.85],
                    opacity: [1, 1, 0],
                    rotate: p.rotate,
                  }}
                  transition={{ duration: 1.05, delay: p.delay, ease: EASE_OUT }}
                  style={{
                    position: "absolute",
                    width: p.w,
                    height: p.h,
                    borderRadius: 3,
                    background: p.color,
                  }}
                />
              ))}
            </div>

            {/* Signature CrediQ Perched-Q + Speech Bubble Stage (Matches Home, Study & Progress!) */}
            <div className="cq-mascot-perch" style={{ paddingRight: "10px", marginBottom: "-14px" }}>
              <motion.div
                initial={{ opacity: 0, scale: 0.86, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ delay: 0.16, type: "spring", stiffness: 380, damping: 24 }}
                className="cq-speech-bubble"
                style={{ maxWidth: "190px", fontSize: "14.5px" }}
              >
                {speechLines.map((ln, idx) => (
                  <div key={idx} style={{ fontWeight: idx === speechLines.length - 1 ? 800 : 600 }}>
                    {ln}
                  </div>
                ))}
              </motion.div>

              <motion.div
                initial={{ scale: 0.65, y: 18 }}
                animate={{ scale: 1, y: [0, -6, 0] }}
                transition={{
                  scale: { type: "spring", stiffness: 340, damping: 18 },
                  y: { repeat: Infinity, duration: 2.8, ease: "easeInOut", delay: 0.35 },
                }}
                className="cq-mascot-crop"
              >
                <QMascotImage
                  pose={preset.pose}
                  size={384}
                  alt="Q celebrating with you"
                />
              </motion.div>
            </div>

            {/* Signature Deep-Forest Hero Card (.cq-nbs-card DNA) */}
            <div className="cq-nbs-card" style={{ textAlign: "left", padding: "25px 23px 23px" }}>
              <div
                aria-hidden="true"
                style={{
                  position: "absolute",
                  top: "-60px",
                  right: "-60px",
                  width: "210px",
                  height: "210px",
                  borderRadius: "50%",
                  background: "radial-gradient(circle, rgba(250,176,8,0.2) 0%, rgba(250,176,8,0) 70%)",
                  pointerEvents: "none",
                }}
              />
              <div className="cq-nbs-sheen" aria-hidden="true" />

              <div className="cq-nbs-eyebrow">
                <GoldStarIcon size={15} />
                <span>{eyebrow}</span>
              </div>

              <h2 className="cq-nbs-title" style={{ fontSize: "28px", marginBottom: "10px" }}>
                {title}
              </h2>

              <p className="cq-nbs-desc" style={{ marginBottom: expiryText || celebration?.badgeText ? "16px" : "22px" }}>
                {body}
              </p>

              {(expiryText || celebration?.badgeText) && (
                <div
                  style={{
                    background: "rgba(255, 252, 243, 0.09)",
                    borderRadius: "14px",
                    padding: "10px 14px",
                    fontSize: "13px",
                    fontWeight: 700,
                    color: "#FFFCF3",
                    marginBottom: "20px",
                    position: "relative",
                    zIndex: 1,
                  }}
                >
                  {celebration?.badgeText || `Active through ${expiryText} · No auto-debit`}
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="cq-nbs-cta"
              >
                <span>{cta}</span>
                <ArrowRightBoldIcon size={19} />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
