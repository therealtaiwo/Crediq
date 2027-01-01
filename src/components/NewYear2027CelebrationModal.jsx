import React, { useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { X, Users, HeartHandshake, ArrowRight, Sparkles } from "lucide-react";

const FIREWORK_PALETTE = [
  "#FAB008",
  "#FDE047",
  "#FFF7D6",
  "#34D399",
  "#FFFCF3",
  "#F59E0B",
];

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
  const spawnBurstRef = useRef(null);

  // Full-screen 60fps golden fireworks + floating stardust + interactive tap-to-burst
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let w = window.innerWidth;
    let h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const sparks = [];
    const stars = Array.from({ length: 34 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.9 + Math.random() * 1.9,
      phase: Math.random() * Math.PI * 2,
      speed: 0.015 + Math.random() * 0.025,
    }));

    const spawnBurst = (cx, cy, count = 42, power = 1) => {
      const baseColor = FIREWORK_PALETTE[Math.floor(Math.random() * FIREWORK_PALETTE.length)];
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = (2.2 + Math.random() * 5.2) * power;
        sparks.push({
          x: cx,
          y: cy,
          px: cx,
          py: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.7,
          life: 1,
          decay: 0.013 + Math.random() * 0.012,
          size: 1.8 + Math.random() * 2.6,
          color: i % 3 === 0 ? "#FFFCF3" : i % 2 === 0 ? "#FAB008" : baseColor,
        });
      }
    };
    spawnBurstRef.current = spawnBurst;

    // Choreographed opening fireworks sequence
    const timers = [
      setTimeout(() => spawnBurst(w * 0.22, h * 0.2, 44, 1.05), 140),
      setTimeout(() => spawnBurst(w * 0.78, h * 0.18, 44, 1.05), 420),
      setTimeout(() => spawnBurst(w * 0.5, h * 0.14, 52, 1.2), 780),
      setTimeout(() => spawnBurst(w * 0.16, h * 0.34, 34, 0.9), 1550),
      setTimeout(() => spawnBurst(w * 0.84, h * 0.32, 34, 0.9), 1950),
    ];

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, w, h);

      // Gentle breathing golden stardust
      for (const s of stars) {
        s.phase += s.speed;
        const alpha = 0.16 + 0.34 * (0.5 + 0.5 * Math.sin(s.phase));
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(250, 210, 90, ${alpha.toFixed(3)})`;
        ctx.fill();
      }

      // Luminous firework trails
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const p = sparks[i];
        p.px = p.x;
        p.py = p.y;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.968;
        p.vy = p.vy * 0.968 + 0.085;
        p.life -= p.decay;

        if (p.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      timers.forEach(clearTimeout);
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  // Lock background scroll
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const handleSkyTap = useCallback((e) => {
    if (spawnBurstRef.current) {
      spawnBurstRef.current(e.clientX, e.clientY, 36, 0.95);
    }
  }, []);

  const firstName = getFirstName(user);
  const examLabel = getExamLabel(user);

  return createPortal(
    <div
      onClick={handleSkyTap}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1200,
        background:
          "radial-gradient(900px 620px at 50% 18%, rgba(250, 176, 8, 0.22) 0%, rgba(250, 176, 8, 0) 58%), radial-gradient(700px 600px at 18% 85%, rgba(20, 184, 166, 0.16) 0%, rgba(5, 34, 33, 0) 60%), linear-gradient(165deg, #0B4644 0%, #062E2C 52%, #041D1C 100%)",
        color: "#FFFCF3",
        fontFamily: "'Onest', -apple-system, BlinkMacSystemFont, sans-serif",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        overflowY: "auto",
        WebkitOverflowScrolling: "touch",
        padding: "max(20px, env(safe-area-inset-top)) 20px max(24px, env(safe-area-inset-bottom))",
      }}
    >
      <style>{`
        @keyframes cqNyFadeUp {
          0% { opacity: 0; transform: translateY(22px) scale(0.97); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes cqNyQEntrance {
          0% { opacity: 0; transform: scale(0.72) translateY(24px); }
          65% { opacity: 1; transform: scale(1.05) translateY(-4px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes cqNyQFloat {
          0%, 100% { transform: translateY(0px) rotate(-1.5deg); }
          50% { transform: translateY(-8px) rotate(1.5deg); }
        }
        @keyframes cqNyAuraPulse {
          0%, 100% { transform: scale(0.96); opacity: 0.65; }
          50% { transform: scale(1.08); opacity: 1; }
        }
        @keyframes cqNy2027Reveal {
          0% { opacity: 0; transform: scale(0.86); letter-spacing: 0.08em; }
          100% { opacity: 1; transform: scale(1); letter-spacing: -0.06em; }
        }
        @keyframes cqNyShimmer {
          0% { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }
        .cq-ny-stagger-1 { opacity: 0; animation: cqNyFadeUp 0.55s cubic-bezier(0.22,1,0.36,1) 0.12s forwards; }
        .cq-ny-stagger-2 { opacity: 0; animation: cqNyFadeUp 0.6s cubic-bezier(0.22,1,0.36,1) 0.28s forwards; }
        .cq-ny-stagger-3 { opacity: 0; animation: cqNyFadeUp 0.6s cubic-bezier(0.22,1,0.36,1) 0.44s forwards; }
        .cq-ny-stagger-4 { opacity: 0; animation: cqNyFadeUp 0.6s cubic-bezier(0.22,1,0.36,1) 0.58s forwards; }
        .cq-ny-card {
          transition: transform 0.18s ease, background 0.18s ease, border-color 0.18s ease;
        }
        .cq-ny-card:active {
          transform: scale(0.98);
        }
      `}</style>

      {/* Subtle Architectural Grid */}
      <div
        style={{
          position: "fixed",
          inset: 0,
          backgroundImage:
            "linear-gradient(rgba(255,252,243,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,252,243,0.035) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          pointerEvents: "none",
          zIndex: 1,
        }}
      />

      {/* Full-Screen Golden Fireworks Canvas */}
      <canvas
        ref={canvasRef}
        style={{
          position: "fixed",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          zIndex: 2,
        }}
      />

      {/* Top Brand + Close Bar */}
      <div
        style={{
          position: "relative",
          zIndex: 4,
          width: "100%",
          maxWidth: 420,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: 4,
        }}
      >
        <div style={{ fontSize: 22, fontWeight: 900, letterSpacing: "-0.03em", color: "#FFFCF3" }}>
          CrediQ<span style={{ color: "#FAB008" }}>.</span>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          aria-label="Close New Year celebration"
          style={{
            width: 38,
            height: 38,
            borderRadius: "50%",
            border: "1px solid rgba(255,252,243,0.2)",
            background: "rgba(255,252,243,0.08)",
            backdropFilter: "blur(8px)",
            color: "#FFFCF3",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <X size={18} />
        </button>
      </div>

      {/* Center Stage: Monumental 2027 + Hero Q + Personalized Headline */}
      <div
        style={{
          position: "relative",
          zIndex: 4,
          width: "100%",
          maxWidth: 420,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          margin: "auto 0",
          padding: "10px 0 14px",
        }}
      >
        {/* Q + Monumental 2027 Halo */}
        <div
          style={{
            position: "relative",
            width: "100%",
            height: 178,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 8,
          }}
        >
          {/* Giant Translucent 2027 Behind Q */}
          <div
            style={{
              position: "absolute",
              fontSize: "clamp(108px, 30vw, 138px)",
              fontWeight: 900,
              lineHeight: 0.9,
              color: "rgba(250, 176, 8, 0.13)",
              userSelect: "none",
              pointerEvents: "none",
              animation: "cqNy2027Reveal 0.8s cubic-bezier(0.22,1,0.36,1) forwards",
            }}
          >
            2027
          </div>

          {/* Golden Radial Aura */}
          <div
            style={{
              position: "absolute",
              width: 170,
              height: 170,
              borderRadius: "50%",
              background: "radial-gradient(circle, rgba(250,176,8,0.34) 0%, rgba(250,176,8,0) 70%)",
              animation: "cqNyAuraPulse 3s ease-in-out infinite",
              pointerEvents: "none",
            }}
          />

          {/* Hero Q Celebration */}
          <div style={{ animation: "cqNyQEntrance 0.65s cubic-bezier(0.22,1,0.36,1) forwards" }}>
            <img
              src="/images/q/512/q-celebration.webp"
              alt="Q celebrating 2027"
              width={142}
              height={142}
              style={{
                width: 142,
                height: 142,
                objectFit: "contain",
                filter: "drop-shadow(0 18px 30px rgba(0, 0, 0, 0.45))",
                animation: "cqNyQFloat 3.2s ease-in-out 0.65s infinite",
              }}
            />
          </div>
        </div>

        {/* Shimmer Pill */}
        <div
          className="cq-ny-stagger-1"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "6px 14px",
            borderRadius: 999,
            background: "rgba(250, 176, 8, 0.14)",
            border: "1px solid rgba(250, 176, 8, 0.48)",
            color: "#FAB008",
            fontSize: 11.5,
            fontWeight: 800,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            marginBottom: 14,
          }}
        >
          <Sparkles size={13} />
          Happy New Year · 2027
        </div>

        {/* Big Personalized Editorial Headline */}
        <h1
          className="cq-ny-stagger-2"
          style={{
            margin: 0,
            fontSize: "clamp(32px, 9vw, 40px)",
            fontWeight: 900,
            lineHeight: 1.06,
            letterSpacing: "-0.035em",
            color: "#FFFCF3",
          }}
        >
          {firstName},<br />
          <span
            style={{
              background: "linear-gradient(90deg, #FAB008 0%, #FFF1B8 50%, #FAB008 100%)",
              backgroundSize: "200% auto",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              animation: "cqNyShimmer 4s linear infinite",
            }}
          >
            this is your year.
          </span>
        </h1>

        <p
          className="cq-ny-stagger-2"
          style={{
            margin: "12px 0 22px",
            fontSize: 14.5,
            lineHeight: 1.5,
            color: "rgba(255, 252, 243, 0.78)",
            maxWidth: 340,
          }}
        >
          One sitting for <strong style={{ color: "#FFFCF3" }}>{examLabel}</strong>. No guesswork. Two new CrediQ upgrades just went live for you today:
        </p>

        {/* Two Frosted Glass Interactive Upgrade Cards */}
        <div
          className="cq-ny-stagger-3"
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: 10,
            textAlign: "left",
          }}
        >
          <button
            type="button"
            className="cq-ny-card"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              if (onOpenChallenges) onOpenChallenges();
            }}
            style={{
              width: "100%",
              textAlign: "left",
              background: "rgba(255, 252, 243, 0.08)",
              backdropFilter: "blur(12px)",
              WebkitBackdropFilter: "blur(12px)",
              border: "1px solid rgba(250, 176, 8, 0.34)",
              borderRadius: 20,
              padding: "14px 16px",
              display: "flex",
              alignItems: "center",
              gap: 13,
              cursor: "pointer",
              color: "#FFFCF3",
            }}
          >
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                background: "rgba(250, 176, 8, 0.16)",
                border: "1px solid rgba(250, 176, 8, 0.4)",
                color: "#FAB008",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Users size={21} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 2 }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: "#FFFCF3" }}>Group Challenges</span>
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
                  LIVE
                </span>
              </div>
              <div style={{ fontSize: 12.5, color: "rgba(255,252,243,0.74)", lineHeight: 1.35 }}>
                Dare your study group on 5 real questions — no signup for friends.
              </div>
            </div>
            <ArrowRight size={18} color="#FAB008" style={{ flexShrink: 0 }} />
          </button>

          <button
            type="button"
            className="cq-ny-card"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              if (onOpenParentPay) onOpenParentPay();
            }}
            style={{
              width: "100%",
              textAlign: "left",
              background: "rgba(255, 252, 243, 0.06)",
              backdropFilter: "blur(12px)",
              WebkitBackdropFilter: "blur(12px)",
              border: "1px solid rgba(255, 252, 243, 0.16)",
              borderRadius: 20,
              padding: "14px 16px",
              display: "flex",
              alignItems: "center",
              gap: 13,
              cursor: "pointer",
              color: "#FFFCF3",
            }}
          >
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                background: "rgba(52, 211, 153, 0.14)",
                border: "1px solid rgba(52, 211, 153, 0.35)",
                color: "#34D399",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <HeartHandshake size={21} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 2 }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: "#FFFCF3" }}>Ask a Parent to Pay</span>
                <span
                  style={{
                    fontSize: 9.5,
                    fontWeight: 900,
                    background: "rgba(255,252,243,0.16)",
                    color: "#FFFCF3",
                    padding: "2px 7px",
                    borderRadius: 999,
                    letterSpacing: "0.05em",
                  }}
                >
                  NEW
                </span>
              </div>
              <div style={{ fontSize: 12.5, color: "rgba(255,252,243,0.74)", lineHeight: 1.35 }}>
                Send Mum, Dad, or a sponsor a 1-tap link — unlocks automatically.
              </div>
            </div>
            <ArrowRight size={18} color="rgba(255,252,243,0.75)" style={{ flexShrink: 0 }} />
          </button>
        </div>
      </div>

      {/* Bottom Primary Gold CTA + Tap Hint */}
      <div
        className="cq-ny-stagger-4"
        style={{
          position: "relative",
          zIndex: 4,
          width: "100%",
          maxWidth: 420,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 10,
        }}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          style={{
            width: "100%",
            padding: "16px 20px",
            borderRadius: 18,
            border: "none",
            background: "linear-gradient(135deg, #FBC02D 0%, #FAB008 100%)",
            color: "#062E2C",
            fontSize: 16,
            fontWeight: 900,
            letterSpacing: "-0.01em",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            boxShadow: "0 14px 34px rgba(250, 176, 8, 0.34)",
          }}
        >
          Let’s Make 2027 Count
          <ArrowRight size={18} />
        </button>

        <div style={{ fontSize: 11.5, color: "rgba(255, 252, 243, 0.48)", fontWeight: 600 }}>
          Tap anywhere on the sky for fireworks ✨
        </div>
      </div>
    </div>,
    document.body
  );
}
