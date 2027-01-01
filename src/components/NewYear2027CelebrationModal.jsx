import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X, Users, HeartHandshake, ArrowRight, Sparkles } from "lucide-react";

const COLORS = ["#FAB008", "#0B4644", "#22C55E", "#FDE047", "#FFFCF3", "#14B8A6"];

function getFirstName(user) {
  const raw = String(user?.name || user?.display_name || user?.fullName || "").trim();
  if (!raw || raw.includes("@") || raw.toLowerCase() === "guest") return "Scholar";
  const word = raw.split(/\s+/)[0].replace(/[^A-Za-z'-]/g, "");
  if (!word || word.length < 2) return "Scholar";
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function getExamLabel(user) {
  const tracks = Array.isArray(user?.examTracks) ? user.examTracks : [];
  const hasJamb = tracks.includes("JAMB") || user?.exam === "JAMB" || (Array.isArray(user?.subjects?.JAMB) && user.subjects.JAMB.length > 0);
  const hasJupeb = tracks.includes("JUPEB") || user?.exam === "JUPEB" || (Array.isArray(user?.subjects?.JUPEB) && user.subjects.JUPEB.length > 0);
  if (hasJamb && hasJupeb) return "JAMB & JUPEB";
  if (hasJupeb) return "JUPEB";
  return "JAMB";
}

export default function NewYear2027CelebrationModal({
  user,
  onClose,
  onOpenChallenges,
  onOpenParentPay,
}) {
  const canvasRef = useRef(null);

  // Lightweight 60fps confetti burst (~3.4s, auto-stops to save battery)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    const particles = Array.from({ length: 56 }, (_, i) => {
      const fromLeft = i % 2 === 0;
      const startX = fromLeft ? w * (0.15 + Math.random() * 0.25) : w * (0.6 + Math.random() * 0.25);
      const startY = h * (0.18 + Math.random() * 0.14);
      const angle = (fromLeft ? -0.9 : -2.2) + (Math.random() - 0.5) * 1.1;
      const speed = 5 + Math.random() * 7.5;
      return {
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.5,
        size: 5 + Math.random() * 6,
        color: COLORS[i % COLORS.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.22,
        isRect: i % 3 !== 0,
      };
    });

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now) => {
      const elapsed = now - startTime;
      if (elapsed > 3400) {
        ctx.clearRect(0, 0, w, h);
        return;
      }
      ctx.clearRect(0, 0, w, h);
      const fade = elapsed > 2400 ? Math.max(0, 1 - (elapsed - 2400) / 1000) : 1;

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.22; // gentle gravity
        p.vx *= 0.992;
        p.rot += p.vrot;

        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.isRect) {
          ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Lock background scroll while open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const firstName = getFirstName(user);
  const examLabel = getExamLabel(user);

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1200,
        background: "rgba(6, 30, 29, 0.72)",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "18px 16px",
        fontFamily: "'Onest', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      <style>{`
        @keyframes cqNyPopIn {
          0% { opacity: 0; transform: translateY(22px) scale(0.94); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes cqNyFloatQ {
          0%, 100% { transform: translateY(0px) rotate(-1.5deg); }
          50% { transform: translateY(-6px) rotate(1.5deg); }
        }
      `}</style>

      {/* Confetti Canvas */}
      <canvas
        ref={canvasRef}
        style={{
          position: "fixed",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          zIndex: 1202,
        }}
      />

      {/* Celebration Card */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "relative",
          zIndex: 1201,
          width: "100%",
          maxWidth: 400,
          borderRadius: 28,
          overflow: "hidden",
          background: "#FFFCF3",
          boxShadow: "0 28px 64px rgba(0, 0, 0, 0.42)",
          animation: "cqNyPopIn 0.36s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        }}
      >
        {/* Top Deep Forest Hero */}
        <div
          style={{
            position: "relative",
            background: "linear-gradient(155deg, #0D5250 0%, #0B4644 60%, #073331 100%)",
            padding: "22px 22px 20px",
            color: "#FFFCF3",
            overflow: "hidden",
          }}
        >
          {/* Subtle 2027 Watermark */}
          <div
            style={{
              position: "absolute",
              right: -12,
              top: -14,
              fontSize: 112,
              fontWeight: 900,
              letterSpacing: "-0.05em",
              color: "rgba(250, 176, 8, 0.09)",
              lineHeight: 1,
              pointerEvents: "none",
              userSelect: "none",
            }}
          >
            2027
          </div>

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close New Year greeting"
            style={{
              position: "absolute",
              top: 14,
              right: 14,
              width: 34,
              height: 34,
              borderRadius: "50%",
              border: "1px solid rgba(255,252,243,0.22)",
              background: "rgba(255,252,243,0.1)",
              color: "#FFFCF3",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              zIndex: 3,
            }}
          >
            <X size={17} />
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: 14, position: "relative", zIndex: 2 }}>
            <img
              src="/images/q/256/q-celebration.webp"
              alt="Q celebrating 2027"
              width={78}
              height={78}
              style={{
                width: 78,
                height: 78,
                objectFit: "contain",
                flexShrink: 0,
                filter: "drop-shadow(0 10px 18px rgba(0,0,0,0.3))",
                animation: "cqNyFloatQ 2.8s ease-in-out infinite",
              }}
            />
            <div style={{ paddingRight: 24 }}>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  background: "rgba(250, 176, 8, 0.18)",
                  border: "1px solid rgba(250, 176, 8, 0.5)",
                  color: "#FAB008",
                  fontSize: 10.5,
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  padding: "4px 10px",
                  borderRadius: 999,
                  marginBottom: 7,
                }}
              >
                <Sparkles size={11} />
                Happy New Year · 2027
              </div>
              <div style={{ fontSize: 23, fontWeight: 900, lineHeight: 1.15, letterSpacing: "-0.02em" }}>
                Happy New Year, {firstName}!
              </div>
            </div>
          </div>

          <p
            style={{
              margin: "12px 0 0",
              fontSize: 13.5,
              lineHeight: 1.5,
              color: "rgba(255, 252, 243, 0.86)",
              position: "relative",
              zIndex: 2,
            }}
          >
            2027 is your year to clear <strong style={{ color: "#FAB008" }}>{examLabel}</strong> in one sitting. Q just unlocked two new upgrades for you today:
          </p>
        </div>

        {/* Lower Ivory Body with 2 Interactive Upgrade Tiles */}
        <div style={{ padding: "18px 18px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
          <button
            type="button"
            onClick={() => {
              onClose();
              if (onOpenChallenges) onOpenChallenges();
            }}
            style={{
              width: "100%",
              textAlign: "left",
              background: "#FFFFFF",
              border: "1.5px solid #D9E8E3",
              borderRadius: 18,
              padding: "13px 14px",
              display: "flex",
              alignItems: "center",
              gap: 12,
              cursor: "pointer",
            }}
          >
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 13,
                background: "#E8F5F0",
                color: "#0B4644",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Users size={20} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                <span style={{ fontSize: 14.5, fontWeight: 800, color: "#0B4644" }}>Group Challenges</span>
                <span
                  style={{
                    fontSize: 9.5,
                    fontWeight: 900,
                    background: "#FAB008",
                    color: "#0B4644",
                    padding: "2px 7px",
                    borderRadius: 999,
                    letterSpacing: "0.05em",
                  }}
                >
                  NEW
                </span>
              </div>
              <div style={{ fontSize: 12.5, color: "#526965", lineHeight: 1.35 }}>
                Dare your study group on 5 real questions — no signup needed for friends.
              </div>
            </div>
            <ArrowRight size={17} color="#0B4644" style={{ flexShrink: 0 }} />
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              if (onOpenParentPay) onOpenParentPay();
            }}
            style={{
              width: "100%",
              textAlign: "left",
              background: "#FFFFFF",
              border: "1.5px solid #F1E3BC",
              borderRadius: 18,
              padding: "13px 14px",
              display: "flex",
              alignItems: "center",
              gap: 12,
              cursor: "pointer",
            }}
          >
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 13,
                background: "#FEF6DF",
                color: "#9A6700",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <HeartHandshake size={20} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                <span style={{ fontSize: 14.5, fontWeight: 800, color: "#0B4644" }}>Ask a Parent to Pay</span>
                <span
                  style={{
                    fontSize: 9.5,
                    fontWeight: 900,
                    background: "#0B4644",
                    color: "#FAB008",
                    padding: "2px 7px",
                    borderRadius: 999,
                    letterSpacing: "0.05em",
                  }}
                >
                  NEW
                </span>
              </div>
              <div style={{ fontSize: 12.5, color: "#526965", lineHeight: 1.35 }}>
                Send Mum, Dad, or a sponsor a 1-tap link — unlocks automatically.
              </div>
            </div>
            <ArrowRight size={17} color="#0B4644" style={{ flexShrink: 0 }} />
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{
              marginTop: 4,
              width: "100%",
              padding: "14px 18px",
              borderRadius: 16,
              border: "none",
              background: "#FAB008",
              color: "#0B4644",
              fontSize: 15,
              fontWeight: 900,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              boxShadow: "0 8px 20px rgba(250, 176, 8, 0.28)",
            }}
          >
            Let’s Make 2027 Count
            <ArrowRight size={17} />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
