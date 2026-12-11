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

// Shared CrediQ motion physics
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

// ─── 0 kB PROCEDURAL WEB AUDIO ENGINE (Respects mute toggle & browser policy) ─
let _cqAudioCtx = null;
function getAudioCtx() {
  try {
    if (typeof window === "undefined") return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!_cqAudioCtx) _cqAudioCtx = new Ctx();
    if (_cqAudioCtx.state === "suspended") {
      _cqAudioCtx.resume().catch(() => {});
    }
    return _cqAudioCtx;
  } catch {
    return null;
  }
}

function playCrediQSound(kind, muted = false) {
  if (muted) return;
  const ctx = getAudioCtx();
  if (!ctx || ctx.state !== "running") return;
  const now = ctx.currentTime;

  // Shared warm felt-glass low-pass bus so tones feel organic, never harsh or beepy
  const makeBus = (cutoff = 2600) => {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, now);
    filter.Q.setValueAtTime(0.7, now);
    filter.connect(ctx.destination);
    return filter;
  };

  const playNote = (bus, freq, startOffset, duration, peakGain, type = "sine", pitchGlideTo = null) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t0 = now + startOffset;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (pitchGlideTo) {
      osc.frequency.exponentialRampToValueAtTime(pitchGlideTo, t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.018, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  };

  try {
    if (kind === "tick") {
      // Soft wooden marimba tap
      const bus = makeBus(1800);
      playNote(bus, 740, 0, 0.032, 0.024, "triangle", 340);
    } else if (kind === "horizon") {
      // Slide 0: Grounded, calm D4 + A4 warm lock-in when exam countdown lands
      const bus = makeBus(2100);
      playNote(bus, 293.66, 0, 0.55, 0.042, "triangle");
      playNote(bus, 440.0, 0.05, 0.52, 0.032, "sine");
      playNote(bus, 587.33, 0.1, 0.45, 0.018, "sine");
    } else if (kind === "insight") {
      // Slide 1: Curious, crisp rising interval (E4 -> A4) as exam reality appears
      const bus = makeBus(2400);
      playNote(bus, 329.63, 0, 0.34, 0.036, "triangle");
      playNote(bus, 440.0, 0.08, 0.48, 0.042, "sine");
    } else if (kind === "sweep") {
      // Slide 2: Gentle rising clock-sliver shimmer (A4 -> D5 -> F#5) synced to gold arc
      const bus = makeBus(2600);
      playNote(bus, 440.0, 0, 0.42, 0.026, "sine");
      playNote(bus, 587.33, 0.18, 0.48, 0.032, "sine");
      playNote(bus, 739.99, 0.52, 0.62, 0.036, "sine");
    } else if (kind === "chime") {
      // Slide 3: Warm ascending triad (D5 -> F#5 -> A5) synced to gold buffer bar filling
      const bus = makeBus(2800);
      playNote(bus, 587.33, 0, 0.36, 0.032, "triangle");
      playNote(bus, 739.99, 0.09, 0.42, 0.034, "sine");
      playNote(bus, 880.0, 0.19, 0.6, 0.038, "sine");
    } else if (kind === "cardLand") {
      // Slide 4a: Velvet low sub-thump right as the CrediQ Study Card lands
      const bus = makeBus(420);
      playNote(bus, 128, 0, 0.16, 0.095, "sine", 48);
    } else if (kind === "seal") {
      // Slide 4b: Triumphant CrediQ D-major-9th signature chord as the Gold period drops
      const bus = makeBus(3200);
      const chord = [
        [293.66, 0.0, 0.85, 0.034, "triangle"], // D4
        [369.99, 0.03, 0.82, 0.028, "sine"],    // F#4
        [440.0, 0.06, 0.82, 0.03, "sine"],      // A4
        [554.37, 0.1, 0.78, 0.022, "sine"],     // C#5
        [659.25, 0.14, 0.88, 0.024, "sine"],    // E5
        [1174.66, 0.18, 0.72, 0.014, "sine"],   // D6 soft gold sparkle
      ];
      chord.forEach(([f, d, dur, g, t]) => playNote(bus, f, d, dur, g, t));
    }
  } catch {}
}

function loadImageSafe(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// ─── UNMISTAKABLY CREDIQ 9:16 LOCK-IN PLEDGE CARD (1080×1920) — NOT A RECEIPT ─
async function renderCrediQStatusPng({
  firstName,
  passLine,
  activeDays,
  isBoth,
  dailyMins,
  goal,
  passSubjects,
  bufferWeeks,
}) {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const roundRect = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  // Sculpted Ticket / Pledge Badge silhouette with sleek side notches (NOT a receipt rectangle!)
  const drawTicketShape = (x, y, w, h, r, notchY, notchR) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, notchY - notchR);
    ctx.arc(x + w, notchY, notchR, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, notchY + notchR);
    ctx.arc(x, notchY, notchR, Math.PI / 2, -Math.PI / 2, true);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  // 1. CrediQ Warm Cream Canvas (#FFFCF3) + Signature Sage Clouds!
  ctx.fillStyle = "#FFFCF3";
  ctx.fillRect(0, 0, W, H);

  // Signature CrediQ Sage Clouds (right upper + left mid + soft bottom-right)
  ctx.fillStyle = "rgba(22, 104, 74, 0.055)";
  ctx.beginPath();
  ctx.arc(W - 60, 420, 340, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(22, 104, 74, 0.045)";
  ctx.beginPath();
  ctx.arc(60, 1080, 320, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(250, 176, 8, 0.05)";
  ctx.beginPath();
  ctx.arc(W - 120, 1620, 260, 0, Math.PI * 2);
  ctx.fill();

  // 2. Top Brand Wordmark
  ctx.textAlign = "center";
  ctx.fillStyle = "#0B4644";
  ctx.font = "800 56px Onest, system-ui, sans-serif";
  const brand = "CrediQ";
  const bw = ctx.measureText(brand).width;
  ctx.fillText(brand, W / 2 - 10, 168);
  ctx.fillStyle = "#FAB008";
  ctx.fillText(".", W / 2 + bw / 2 - 2, 168);

  // 3. Real Q Mascot Perched Right on Top + Crisp White Speech Bubble
  const cardX = 76;
  const cardY = 580;
  const cardW = W - 152;
  const cardH = 980;
  const notchY = cardY + 675;

  // Speech bubble
  const bx = 128;
  const by = 342;
  const bwBox = 435;
  const bhBox = 148;
  ctx.save();
  ctx.shadowColor = "rgba(11, 70, 68, 0.08)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  roundRect(bx, by, bwBox, bhBox, 36);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#DCE3DD";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(bx + bwBox - 92, by + bhBox - 2);
  ctx.lineTo(bx + bwBox - 56, by + bhBox + 34);
  ctx.lineTo(bx + bwBox - 46, by + bhBox - 2);
  ctx.closePath();
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.restore();

  ctx.textAlign = "center";
  ctx.fillStyle = "#0B4644";
  ctx.font = "700 34px Onest, system-ui, sans-serif";
  ctx.fillText("See you at the top,", bx + bwBox / 2, by + 64);
  ctx.font = "800 36px Onest, system-ui, sans-serif";
  ctx.fillText(`${firstName}.`, bx + bwBox / 2, by + 112);

  // Q mascot perched on card edge
  const qImg =
    (await loadImageSafe("/images/q/512/q-helpful.webp")) ||
    (await loadImageSafe("/icons/icon-512.png"));
  if (qImg) {
    const qSize = 380;
    ctx.drawImage(qImg, cardX + cardW - qSize - 6, cardY - qSize + 68, qSize, qSize);
  }

  // 4. Sculpted Deep Teal Lock-In Pledge Ticket (#0B4644 -> #073331)
  ctx.save();
  ctx.shadowColor = "rgba(11, 70, 68, 0.28)";
  ctx.shadowBlur = 64;
  ctx.shadowOffsetY = 26;
  drawTicketShape(cardX, cardY, cardW, cardH, 54, notchY, 34);
  const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  grad.addColorStop(0, "#0B4644");
  grad.addColorStop(1, "#073331");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Warm gold corner glow inside ticket
  ctx.save();
  drawTicketShape(cardX, cardY, cardW, cardH, 54, notchY, 34);
  ctx.clip();
  const glow = ctx.createRadialGradient(cardX + cardW - 60, cardY + 70, 10, cardX + cardW - 60, cardY + 70, 440);
  glow.addColorStop(0, "rgba(250, 176, 8, 0.16)");
  glow.addColorStop(1, "rgba(250, 176, 8, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cardX, cardY, cardW, cardH);
  ctx.restore();

  // Top Pledge Eyebrow
  ctx.textAlign = "left";
  ctx.fillStyle = "#FAB008";
  ctx.font = "800 28px Onest, system-ui, sans-serif";
  ctx.fillText("★  2027 LOCK-IN PLEDGE", cardX + 70, cardY + 110);

  // Giant Bold Pledge Statement (1 unforgettable visual focal point — NOT a receipt!)
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 68px Onest, system-ui, sans-serif";
  ctx.fillText(`${firstName} is locking in`, cardX + 70, cardY + 230);

  ctx.fillStyle = "#FAB008";
  ctx.font = "800 116px Onest, system-ui, sans-serif";
  ctx.fillText(`${dailyMins} mins`, cardX + 70, cardY + 365);
  const mw = ctx.measureText(`${dailyMins} mins`).width;
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 44px Onest, system-ui, sans-serif";
  ctx.fillText("/ day", cardX + 70 + mw + 16, cardY + 365);

  // Clean Goal Pill inside Ticket
  const goalText = `${goal.value}  ${goal.label}  ·  ${activeDays} DAYS TO GO`;
  ctx.font = "800 26px Onest, system-ui, sans-serif";
  const gw = Math.min(cardW - 140, ctx.measureText(goalText).width + 64);
  roundRect(cardX + 70, cardY + 422, gw, 64, 32);
  ctx.fillStyle = "rgba(255, 252, 243, 0.12)";
  ctx.fill();
  ctx.fillStyle = "#FFFCF3";
  ctx.fillText(goalText, cardX + 102, cardY + 463);

  // Clean subjects line
  ctx.fillStyle = "rgba(255, 252, 243, 0.86)";
  ctx.font = "600 30px Onest, system-ui, sans-serif";
  const subjText = passSubjects.join("  ·  ");
  const maxW = cardW - 140;
  const words = subjText.split(" ");
  let line = "";
  let yLine = cardY + 556;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, cardX + 70, yLine);
      line = words[i];
      yLine += 44;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, cardX + 70, yLine);

  // Subtle dashed ticket tear-line between the notches
  ctx.save();
  ctx.setLineDash([12, 12]);
  ctx.strokeStyle = "rgba(255, 252, 243, 0.22)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 62, notchY);
  ctx.lineTo(cardX + cardW - 62, notchY);
  ctx.stroke();
  ctx.restore();

  // Social Reason / Accountability Hook in Bottom Ticket Stub
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255, 252, 243, 0.78)";
  ctx.font = "600 28px Onest, system-ui, sans-serif";
  ctx.fillText(`Finishing ${bufferWeeks} weeks early · Zero panic cramming`, W / 2, notchY + 86);

  // Signature Gold CTA Badge inside stub
  const stubBtnY = notchY + 132;
  roundRect(cardX + 70, stubBtnY, cardW - 140, 102, 28);
  ctx.fillStyle = "#FAB008";
  ctx.fill();
  ctx.fillStyle = "#0B4644";
  ctx.font = "800 30px Onest, system-ui, sans-serif";
  ctx.fillText("HOLD ME TO IT · JOIN ME ON CREDIQ →", W / 2, stubBtnY + 62);

  // 5. Bottom Link
  ctx.fillStyle = "#0B4644";
  ctx.font = "800 32px Onest, system-ui, sans-serif";
  ctx.fillText("credi-q.vercel.app", W / 2, 1715);
  ctx.fillStyle = "#56645E";
  ctx.font = "600 24px Onest, system-ui, sans-serif";
  ctx.fillText("JAMB UTME & JUPEB Study Coach", W / 2, 1762);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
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
  soundMuted = false,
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
            playCrediQSound("tick", soundMuted);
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
  }, [target, duration, delay, hapticTicks, soundMuted]);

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
 * 1. THE 5-SLIDE CREDIQ STUDY PLAN MOVIE (Instagram-Style Story Controls + Mute Toggle)
 * Built strictly from CrediQ's official designSystem.css tokens (#FFFCF3 · #0B4644 · #FAB008 · Onest):
 *   Slide 0 · Horizon      — Countdown to exam + Today ── Exam Day line
 *   Slide 1 · Reality      — 12 JUPEB course units / 40s per UTME Q / Shared Dual-Track subjects
 *   Slide 2 · Relief       — 24-hour clock dial showing daily mins as one calm gold sliver
 *   Slide 3 · Promise      — Finish weeks early before exam month for pure mock revision
 *   Slide 4 · CrediQ Card  — Upgraded NBS Hero Card + Q perched with speech bubble + 9:16 WhatsApp Share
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
  const [scene, setScene] = useState(0); // 0..4
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [shareState, setShareState] = useState("idle");

  const holdTimerRef = useRef(null);
  const didHoldRef = useRef(false);

  // Official CrediQ designSystem.css tokens
  const PRIMARY = "#0B4644";
  const PRIMARY_DARK = "#073331";
  const SLATE = "#56645E";
  const BORDER = "#E4E8E3";
  const CREAM = "#FFFCF3";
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

  const bufferWeeks = activeDays > 160 ? 4 : activeDays > 90 ? 3 : 2;
  const examShort = isJupebOnly ? "JUPEB" : "UTME";

  const examDateLabel = new Date(Date.now() + activeDays * 86400000).toLocaleDateString(
    "en-GB",
    { day: "numeric", month: "short" }
  );

  // Shared subjects when taking both UTME + JUPEB
  const normJamb = jambSubjects.map((s) =>
    s === "Literature-in-English"
      ? "Literature in English"
      : s === "Principles of Accounts"
      ? "Accounting"
      : s
  );
  const sharedOverlap = jupebSubjects.filter((s) => {
    const clean = s === "CRS" ? "Christian Religious Studies" : s;
    return normJamb.includes(clean) || normJamb.includes(s);
  });

  const passLine = isJupebOnly
    ? "JUPEB · 200-Level Direct Entry"
    : isBoth
    ? `UTME + JUPEB · Dual Track (${jupebDaysLeft}d to JUPEB)`
    : "JAMB UTME · 400 Marks";

  const goal = isJupebOnly
    ? { value: "16 pts", label: "JUPEB GOAL" }
    : isBoth
    ? { value: "300+ · 16", label: "DUAL GOAL" }
    : { value: "300+", label: "UTME GOAL" };

  const passSubjects = (isJupebOnly && jupebSubjects.length ? jupebSubjects : subjects).slice(0, 5);

  const TOTAL_SCENES = 5;
  // Balanced cinematic pacing: enough time to comfortably read every word without feeling sluggish
  const SCENE_MS = [3800, 4400, 4300, 4400];

  // Auto-advance timer (pauses cleanly when user holds screen)
  useEffect(() => {
    if (scene >= TOTAL_SCENES - 1 || paused) return;
    const t = setTimeout(() => {
      safeVibrate(10);
      setScene((s) => Math.min(TOTAL_SCENES - 1, s + 1));
    }, SCENE_MS[scene]);
    return () => clearTimeout(t);
  }, [scene, paused]);

  // Choreographed CrediQ D-major soundscape synced to each slide's exact visual beat
  useEffect(() => {
    const timers = [];
    if (scene === 0) {
      // Warm lock-in bloom right as the exam day countdown finishes (1050ms)
      timers.push(setTimeout(() => playCrediQSound("horizon", muted), 1020));
    } else if (scene === 1) {
      // Crisp rising interval right as the big exam stat & headline land
      timers.push(setTimeout(() => playCrediQSound("insight", muted), 240));
    } else if (scene === 2) {
      // Gentle rising shimmer synced to the Gold 24h clock sliver sweep (450ms..1400ms)
      timers.push(setTimeout(() => playCrediQSound("sweep", muted), 460));
    } else if (scene === 3) {
      // Ascending warm triad synced right as the Gold "PURE MOCKS" bar fills (950ms)
      timers.push(setTimeout(() => playCrediQSound("chime", muted), 940));
    } else if (scene === 4) {
      // Velvet card landing impact (260ms) + signature Gold period chord (720ms)
      timers.push(setTimeout(() => playCrediQSound("cardLand", muted), 260));
      timers.push(
        setTimeout(() => {
          safeVibrate([16, 38, 22]);
          playCrediQSound("seal", muted);
        }, 720)
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [scene, muted]);

  // Instagram-style tap-left (back), tap-right (forward), press-and-hold (pause)
  const handlePointerDown = () => {
    getAudioCtx();
    if (scene >= TOTAL_SCENES - 1) return;
    didHoldRef.current = false;
    holdTimerRef.current = setTimeout(() => {
      didHoldRef.current = true;
      setPaused(true);
    }, 180);
  };

  const handlePointerUp = (e) => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (didHoldRef.current) {
      setPaused(false);
      didHoldRef.current = false;
      return;
    }
    if (scene >= TOTAL_SCENES - 1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    safeVibrate(9);
    playCrediQSound("tick", muted);
    if (relX < 0.32) {
      setScene((s) => Math.max(0, s - 1));
    } else {
      setScene((s) => Math.min(TOTAL_SCENES - 1, s + 1));
    }
  };

  const handlePointerCancel = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setPaused(false);
  };

  // Interactive 3D tilt + sheen light on the Finale CrediQ Card
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-7, 7]), { stiffness: 165, damping: 17 });
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [6, -6]), { stiffness: 165, damping: 17 });
  const glareX = useTransform(mx, [-0.5, 0.5], ["15%", "85%"]);
  const glareY = useTransform(my, [-0.5, 0.5], ["10%", "90%"]);
  const glare = useMotionTemplate`radial-gradient(circle at ${glareX} ${glareY}, rgba(255,252,243,0.14) 0%, rgba(255,252,243,0) 56%)`;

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

  const handleSharePass = async (e) => {
    e.stopPropagation();
    if (shareState === "saving") return;
    setShareState("saving");
    safeVibrate(10);
    try {
      const blob = await renderCrediQStatusPng({
        firstName,
        passLine,
        activeDays,
        isBoth,
        dailyMins,
        goal,
        passSubjects,
        bufferWeeks,
      });
      if (!blob) throw new Error("Canvas export failed");
      const filename = `CrediQ-${firstName}-Study-Plan.png`;
      const file = new File([blob], filename, { type: "image/png" });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `${firstName}'s CrediQ Study Plan`,
          text: `${activeDays} days left · ${dailyMins} mins/day on CrediQ.`,
        });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
      setShareState("saved");
      setTimeout(() => setShareState("idle"), 2600);
    } catch {
      setShareState("idle");
    }
  };

  // 24-hour clock dial geometry for Slide 2
  const R = 92;
  const sliver = Math.max(dailyMins / 1440, 0.018);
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
        stroke={major ? PRIMARY : "#CFD9D3"}
        strokeWidth={major ? 2 : 1.2}
        strokeLinecap="round"
      />
    );
  });

  const shared = { layout: { type: "spring", stiffness: 170, damping: 22 } };

  return (
    <div
      className="cq-cloud-bg"
      onPointerDown={scene < TOTAL_SCENES - 1 ? handlePointerDown : undefined}
      onPointerUp={scene < TOTAL_SCENES - 1 ? handlePointerUp : undefined}
      onPointerCancel={scene < TOTAL_SCENES - 1 ? handlePointerCancel : undefined}
      style={{
        minHeight: "100dvh",
        width: "100%",
        background: CREAM,
        color: PRIMARY,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "18px 20px 28px",
        boxSizing: "border-box",
        fontFamily: "var(--cq-font, 'Onest', sans-serif)",
        cursor: scene < TOTAL_SCENES - 1 ? "pointer" : "default",
        overflow: "hidden",
        userSelect: scene < TOTAL_SCENES - 1 ? "none" : "auto",
      }}
    >
      {/* Top 5-Segment Story Progress + Quiet Mute Toggle */}
      <div
        style={{
          width: "100%",
          maxWidth: "412px",
          display: "flex",
          alignItems: "center",
          gap: "10px",
          position: "relative",
          zIndex: 2,
        }}
      >
        <div
          style={{
            flex: 1,
            display: "grid",
            gridTemplateColumns: "repeat(5, 1fr)",
            gap: "5px",
          }}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              style={{ height: "3.5px", borderRadius: "999px", background: BORDER, overflow: "hidden" }}
            >
              <motion.div
                key={`${i}-${scene > i ? "done" : scene === i ? (paused ? "pause" : "run") : "wait"}`}
                initial={scene > i ? false : { width: "0%" }}
                animate={{ width: scene >= i ? "100%" : "0%" }}
                transition={{
                  duration: scene === i && i < TOTAL_SCENES - 1 && !paused ? SCENE_MS[i] / 1000 : 0.28,
                  ease: "linear",
                }}
                style={{ height: "100%", background: i === 4 && scene === 4 ? GOLD : PRIMARY }}
              />
            </div>
          ))}
        </div>

        {/* Quiet Library-Safe Mute / Unmute Toggle */}
        <button
          type="button"
          aria-label={muted ? "Unmute reveal sound" : "Mute reveal sound"}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setMuted((m) => !m);
          }}
          style={{
            width: "32px",
            height: "32px",
            borderRadius: "50%",
            border: `1px solid ${BORDER}`,
            background: "#FFFFFF",
            color: PRIMARY,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          {muted ? (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <path d="M11 5L6 9H2V15H6L11 19V5Z" stroke={SLATE} strokeWidth="2" strokeLinejoin="round" />
              <path d="M22 9L16 15M16 9L22 15" stroke={SLATE} strokeWidth="2" strokeLinecap="round" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <path d="M11 5L6 9H2V15H6L11 19V5Z" stroke={PRIMARY} strokeWidth="2" strokeLinejoin="round" />
              <path d="M15.5 8.5C16.8 9.8 16.8 14.2 15.5 15.5" stroke={PRIMARY} strokeWidth="2" strokeLinecap="round" />
              <path d="M18.8 5.8C21.3 8.8 21.3 15.2 18.8 18.2" stroke={GOLD} strokeWidth="2" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </div>

      <LayoutGroup>
        <div
          style={{
            flex: 1,
            width: "100%",
            maxWidth: "412px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            perspective: "1200px",
          }}
        >
          {/* ── SLIDE 0 · THE HORIZON (COUNTDOWN) ──────────────── */}
          {scene === 0 && (
            <div style={{ textAlign: "center", width: "100%" }}>
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.36, ease: CQ_EASE }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "#E9EFEA",
                  border: "1px solid #D5E0D7",
                  borderRadius: "999px",
                  padding: "6px 14px",
                  fontSize: "12px",
                  fontWeight: 700,
                  letterSpacing: "0.04em",
                  color: PRIMARY,
                  marginBottom: "20px",
                }}
              >
                <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: GOLD }} />
                <span>{examLabel} · {examDateLabel}</span>
              </motion.div>

              <div>
                <motion.div
                  layoutId="cq-pass-days"
                  transition={shared}
                  style={{
                    display: "inline-block",
                    fontSize: "clamp(84px, 26vw, 108px)",
                    fontWeight: 800,
                    lineHeight: 0.94,
                    letterSpacing: "-0.04em",
                    color: PRIMARY,
                  }}
                >
                  <AnimatedNumber value={activeDays} duration={1050} hapticTicks={true} soundMuted={muted} />
                  <span style={{ color: GOLD }}>.</span>
                </motion.div>
              </div>

              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.42, duration: 0.38 }}
                style={{
                  fontSize: "19px",
                  fontWeight: 600,
                  color: SLATE,
                  margin: "12px 0 28px",
                  letterSpacing: "-0.01em",
                  lineHeight: 1.35,
                }}
              >
                {isBoth
                  ? `days to UTME — then ${jupebDaysLeft} to JUPEB.`
                  : `days until your ${examShort}, ${firstName}.`}
              </motion.p>

              <div style={{ width: "100%", maxWidth: "288px", margin: "0 auto" }}>
                <svg viewBox="0 0 280 24" width="100%" height="24" style={{ display: "block", overflow: "visible" }}>
                  {/* Base track */}
                  <line x1="10" y1="12" x2="270" y2="12" stroke="var(--cq-border, #E4E8E3)" strokeWidth="2.5" strokeLinecap="round" />
                  {/* Start dot (TODAY) */}
                  <circle cx="10" cy="12" r="4.5" fill="var(--cq-text, #0B4644)" />
                  {/* Animated progress line traveling across */}
                  <motion.line
                    x1="10"
                    y1="12"
                    x2="270"
                    y2="12"
                    stroke="var(--cq-text, #0B4644)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray={260}
                    initial={{ strokeDashoffset: 260 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{ delay: 0.35, duration: 1.35, ease: CQ_EASE }}
                  />
                  {/* Gold dot physically gliding from TODAY (10) to EXAM DAY (270) */}
                  <motion.g
                    initial={{ x: 0 }}
                    animate={{ x: 260 }}
                    transition={{ delay: 0.35, duration: 1.35, ease: CQ_EASE }}
                  >
                    <circle cx="10" cy="12" r="6.5" fill={GOLD} />
                  </motion.g>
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

          {/* ── SLIDE 1 · CREDIQ GETS YOUR EXAM (EMPATHY) ──────── */}
          {scene === 1 && (
            <motion.div
              key="slide-reality"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: CQ_EASE }}
              style={{ textAlign: "center", width: "100%" }}
            >
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "#E9EFEA",
                  border: "1px solid #D5E0D7",
                  borderRadius: "999px",
                  padding: "6px 14px",
                  fontSize: "11.5px",
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  color: PRIMARY,
                  marginBottom: "22px",
                  textTransform: "uppercase",
                }}
              >
                <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: GOLD }} />
                <span>
                  {isJupebOnly
                    ? "WHAT JUPEB REALLY TAKES"
                    : isBoth
                    ? "YOUR DUAL-TRACK ADVANTAGE"
                    : "WHAT UTME REALLY TAKES"}
                </span>
              </div>

              <motion.div
                initial={{ opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.12, ...CQ_SPRING.bouncy }}
                style={{
                  fontSize: "clamp(78px, 24vw, 102px)",
                  fontWeight: 800,
                  lineHeight: 0.94,
                  letterSpacing: "-0.04em",
                  color: PRIMARY,
                  marginBottom: "10px",
                }}
              >
                {isJupebOnly ? (
                  <>
                    12<span style={{ color: GOLD }}>.</span>
                  </>
                ) : isBoth ? (
                  <>
                    {sharedOverlap.length || 3}
                    <span style={{ color: GOLD }}>.</span>
                  </>
                ) : (
                  <>
                    40<span style={{ fontSize: "42px", color: GOLD }}>s</span>
                  </>
                )}
              </motion.div>

              <motion.h2
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.26, duration: 0.36 }}
                style={{
                  fontSize: "23px",
                  fontWeight: 800,
                  color: PRIMARY,
                  letterSpacing: "-0.02em",
                  margin: "0 0 12px",
                }}
              >
                {isJupebOnly
                  ? "course units — plus Written Theory."
                  : isBoth
                  ? "subjects overlap across both exams."
                  : "per question on exam day."}
              </motion.h2>

              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.44, duration: 0.4 }}
                style={{
                  fontSize: "16px",
                  fontWeight: 500,
                  color: SLATE,
                  lineHeight: 1.48,
                  maxWidth: "320px",
                  margin: "0 auto",
                }}
              >
                {isJupebOnly
                  ? "Units 001–004 across 3 subjects. Most students cram too late — you won’t."
                  : isBoth
                  ? `Study ${sharedOverlap.slice(0, 3).join(", ") || "your core subjects"} once — lift both UTME and JUPEB.`
                  : "180 questions in 120 minutes. Calm daily rhythm beats last-week cramming."}
              </motion.p>
            </motion.div>
          )}

          {/* ── SLIDE 2 · THE RELIEF (24-HOUR CLOCK SLIVER) ────── */}
          {scene === 2 && (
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
                  border: `1px solid ${BORDER}`,
                  borderRadius: "999px",
                  padding: "6px 14px",
                  marginBottom: "20px",
                  boxShadow: "0 2px 8px rgba(11, 70, 68, 0.04)",
                }}
              >
                <motion.span
                  layoutId="cq-pass-days"
                  transition={shared}
                  style={{
                    display: "inline-block",
                    fontSize: "15px",
                    fontWeight: 800,
                    color: PRIMARY,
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
                transition={{ delay: 0.12, duration: 0.34 }}
                style={{ fontSize: "16px", fontWeight: 600, color: SLATE, marginBottom: "14px" }}
              >
                No 6-hour nights, {firstName}.
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.16, duration: 0.46, ease: CQ_EASE }}
                style={{ position: "relative", width: "224px", height: "224px", marginBottom: "18px" }}
              >
                {(() => {
                  const clockCirc = 2 * Math.PI * R;
                  const visibleSliver = Math.max(dailyMins / 1440, 0.095);
                  const targetOffset = clockCirc * (1 - visibleSliver);
                  const sweepDeg = visibleSliver * 360;
                  return (
                    <svg viewBox="0 0 220 220" width="224" height="224" style={{ display: "block" }}>
                      {/* Clock Face & Track */}
                      <circle
                        cx="110"
                        cy="110"
                        r={R}
                        fill="var(--cq-surface, #FFFFFF)"
                        stroke="var(--cq-border, #E4E8E3)"
                        strokeWidth="11"
                      />
                      {ticks}
                      {/* Animated Gold Daily Sliver Arc */}
                      <g transform="rotate(-90 110 110)">
                        <motion.circle
                          cx="110"
                          cy="110"
                          r={R}
                          fill="none"
                          stroke={GOLD}
                          strokeWidth="11"
                          strokeLinecap="round"
                          strokeDasharray={clockCirc}
                          initial={{ strokeDashoffset: clockCirc }}
                          animate={{ strokeDashoffset: targetOffset }}
                          transition={{ delay: 0.45, duration: 0.95, ease: CQ_EASE }}
                        />
                      </g>
                      {/* Sweeping Gold Clock Marker Dot */}
                      <motion.g
                        initial={{ rotate: 0 }}
                        animate={{ rotate: sweepDeg }}
                        transition={{ delay: 0.45, duration: 0.95, ease: CQ_EASE }}
                        style={{ transformOrigin: "110px 110px" }}
                      >
                        <circle cx="110" cy={110 - R} r="6.5" fill={GOLD} stroke="var(--cq-surface, #FFFFFF)" strokeWidth="2.5" />
                      </motion.g>
                    </svg>
                  );
                })()}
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
                      color: "var(--cq-text, #0B4644)",
                    }}
                  >
                    <AnimatedNumber value={dailyMins} duration={850} delay={340} soundMuted={muted} />
                  </div>
                  <div
                    style={{
                      fontSize: "11px",
                      fontWeight: 800,
                      letterSpacing: "0.14em",
                      color: "var(--cq-slate, #56645E)",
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
                transition={{ delay: 1.0, duration: 0.38, ease: CQ_EASE }}
                style={{
                  fontSize: "25px",
                  fontWeight: 800,
                  letterSpacing: "-0.025em",
                  color: PRIMARY,
                  margin: 0,
                }}
              >
                One sliver of your day<span style={{ color: GOLD }}>.</span>
              </motion.h2>
            </div>
          )}

          {/* ── SLIDE 3 · THE FINISH-EARLY PROMISE ─────────────── */}
          {scene === 3 && (
            <motion.div
              key="slide-promise"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: CQ_EASE }}
              style={{ textAlign: "center", width: "100%" }}
            >
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "#FDF3D7",
                  border: "1px solid #F2D794",
                  borderRadius: "999px",
                  padding: "6px 14px",
                  fontSize: "11.5px",
                  fontWeight: 800,
                  letterSpacing: "0.06em",
                  color: PRIMARY,
                  marginBottom: "22px",
                  textTransform: "uppercase",
                }}
              >
                <span>ZERO PANIC CRAMMING</span>
              </div>

              <motion.div
                initial={{ opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.12, ...CQ_SPRING.bouncy }}
                style={{
                  fontSize: "clamp(58px, 16vw, 72px)",
                  fontWeight: 800,
                  lineHeight: 1.0,
                  letterSpacing: "-0.035em",
                  color: PRIMARY,
                  marginBottom: "14px",
                }}
              >
                {bufferWeeks} weeks early<span style={{ color: GOLD }}>.</span>
              </motion.div>

              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.3, duration: 0.38 }}
                style={{
                  fontSize: "16px",
                  fontWeight: 500,
                  color: SLATE,
                  lineHeight: 1.48,
                  maxWidth: "330px",
                  margin: "0 auto 28px",
                }}
              >
                At {dailyMins} mins a day, you finish every topic before exam month — leaving {bufferWeeks} full weeks purely for past papers.
              </motion.p>

              {/* Visual Finish-Early Buffer Bar */}
              <div style={{ width: "100%", maxWidth: "320px", margin: "0 auto" }}>
                <div
                  style={{
                    height: "12px",
                    borderRadius: "999px",
                    background: BORDER,
                    overflow: "hidden",
                    display: "flex",
                    padding: "2px",
                    gap: "3px",
                  }}
                >
                  <motion.div
                    initial={{ width: "0%" }}
                    animate={{ width: "74%" }}
                    transition={{ delay: 0.32, duration: 0.75, ease: CQ_EASE }}
                    style={{ height: "100%", borderRadius: "999px", background: PRIMARY }}
                  />
                  <motion.div
                    initial={{ width: "0%" }}
                    animate={{ width: "26%" }}
                    transition={{ delay: 0.95, duration: 0.55, ease: CQ_EASE }}
                    style={{ height: "100%", borderRadius: "999px", background: GOLD }}
                  />
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "11px",
                    fontWeight: 700,
                    letterSpacing: "0.06em",
                    marginTop: "8px",
                  }}
                >
                  <span style={{ color: PRIMARY }}>SYLLABUS MASTERED</span>
                  <span style={{ color: "#B87E00" }}>{bufferWeeks} WKS PURE MOCKS</span>
                </div>
              </div>
            </motion.div>
          )}

          {/* ── SLIDE 4 · UPGRADED CREDIQ STUDY CARD FINALE ────── */}
          {scene === 4 && (
            <div style={{ width: "100%" }}>
              {/* Q Perched on Top of the Card (Exact Home NBS DNA!) */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.16, duration: 0.4, ease: CQ_EASE }}
                className="cq-mascot-perch"
                style={{ marginBottom: "-16px", paddingRight: "8px" }}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.86, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ delay: 0.42, ...CQ_SPRING.snappy }}
                  className="cq-speech-bubble"
                  role="status"
                  style={{ maxWidth: "205px" }}
                >
                  <div>Locked in &amp; ready,</div>
                  <div style={{ fontWeight: 800 }}>{firstName}.</div>
                </motion.div>

                {mascotReady && (
                  <motion.div
                    initial={{ opacity: 0, y: 18, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ delay: 0.2, ...CQ_SPRING.gentle }}
                    className="cq-mascot-crop"
                  >
                    {mascotReady}
                  </motion.div>
                )}
              </motion.div>

              {/* Upgraded CrediQ Study Plan Card (Zero preserve-3d hit-test bugs — 100% clickable!) */}
              <motion.div
                onPointerMove={handleTilt}
                onPointerLeave={resetTilt}
                initial={{ opacity: 0, y: 28, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 175, damping: 20 }}
                style={{ position: "relative", zIndex: 3 }}
              >
                <div
                  style={{
                    position: "relative",
                    overflow: "hidden",
                    borderRadius: "24px",
                    background: `linear-gradient(155deg, ${PRIMARY} 0%, ${PRIMARY_DARK} 100%)`,
                    color: "#FFFFFF",
                    padding: "24px 22px 22px",
                    border: "1px solid rgba(250, 176, 8, 0.24)",
                    boxShadow: "0 22px 48px rgba(11, 70, 68, 0.28)",
                  }}
                >
                  {/* Warm subtle Gold corner radiance (modern CrediQ depth — no passport rings!) */}
                  <div
                    style={{
                      position: "absolute",
                      top: "-60px",
                      right: "-60px",
                      width: "210px",
                      height: "210px",
                      borderRadius: "50%",
                      background: "radial-gradient(circle, rgba(250,176,8,0.16) 0%, rgba(250,176,8,0) 70%)",
                      pointerEvents: "none",
                    }}
                  />

                  {/* Interactive Finger Light Glare */}
                  <motion.div
                    style={{
                      position: "absolute",
                      inset: 0,
                      background: glare,
                      pointerEvents: "none",
                    }}
                  />

                  {/* One-Time Cream Sheen Sweep */}
                  <motion.div
                    initial={{ x: "-160%" }}
                    animate={{ x: "330%" }}
                    transition={{ delay: 0.45, duration: 1.05, ease: "easeInOut" }}
                    style={{
                      position: "absolute",
                      top: 0,
                      bottom: 0,
                      width: "38%",
                      background:
                        "linear-gradient(105deg, rgba(255,252,243,0) 0%, rgba(255,252,243,0.14) 50%, rgba(255,252,243,0) 100%)",
                      transform: "skewX(-18deg)",
                      pointerEvents: "none",
                    }}
                  />

                  <div style={{ position: "relative", zIndex: 1 }}>
                    {/* Gold Star Eyebrow (Matches .cq-nbs-eyebrow!) */}
                    <div
                      className="cq-nbs-eyebrow"
                      style={{ marginBottom: "14px", fontSize: "12.5px", letterSpacing: "0.06em" }}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                        <path
                          d="M12 2.6L14.8 8.3L21.1 9.2L16.5 13.7L17.6 20L12 17L6.4 20L7.5 13.7L2.9 9.2L9.2 8.3L12 2.6Z"
                          fill={GOLD}
                        />
                      </svg>
                      <span>MY CREDIQ STUDY PLAN</span>
                    </div>

                    {/* Scholar Name */}
                    <div
                      style={{
                        fontSize: "34px",
                        fontWeight: 800,
                        letterSpacing: "-0.025em",
                        lineHeight: 1.08,
                        color: "#FFFFFF",
                        wordBreak: "break-word",
                      }}
                    >
                      {firstName}
                      <motion.span
                        initial={{ opacity: 0, y: -28 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.72, ...CQ_SPRING.bouncy }}
                        style={{ display: "inline-block", color: GOLD }}
                      >
                        .
                      </motion.span>
                    </div>

                    <div
                      style={{
                        fontSize: "14.5px",
                        fontWeight: 500,
                        color: "rgba(255, 252, 243, 0.82)",
                        marginTop: "6px",
                      }}
                    >
                      {passLine}
                    </div>

                    {/* 3 Clean Metrics Row */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr 1.15fr",
                        marginTop: "20px",
                        padding: "14px 0",
                        borderTop: "1px solid rgba(255, 252, 243, 0.14)",
                        borderBottom: "1px solid rgba(255, 252, 243, 0.14)",
                      }}
                    >
                      <div>
                        <div style={{ fontSize: "21px", fontWeight: 800, color: "#FFFFFF" }}>
                          <AnimatedNumber value={activeDays} duration={750} delay={300} soundMuted={muted} />
                          <span style={{ fontSize: "13px", fontWeight: 700, marginLeft: "2px", opacity: 0.78 }}>d</span>
                        </div>
                        <div style={{ fontSize: "10px", fontWeight: 700, letterSpacing: "0.08em", color: "rgba(255,252,243,0.6)", marginTop: "3px" }}>
                          {isBoth ? "TO UTME" : "DAYS LEFT"}
                        </div>
                      </div>

                      <div
                        style={{
                          textAlign: "center",
                          borderLeft: "1px solid rgba(255,252,243,0.12)",
                          borderRight: "1px solid rgba(255,252,243,0.12)",
                        }}
                      >
                        <div style={{ fontSize: "21px", fontWeight: 800, color: GOLD }}>
                          <AnimatedNumber value={dailyMins} duration={750} delay={400} soundMuted={muted} />
                          <span style={{ fontSize: "13px", fontWeight: 700, marginLeft: "2px" }}>m</span>
                        </div>
                        <div style={{ fontSize: "10px", fontWeight: 700, letterSpacing: "0.08em", color: "rgba(255,252,243,0.6)", marginTop: "3px" }}>
                          PER DAY
                        </div>
                      </div>

                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: isBoth ? "18px" : "21px", fontWeight: 800, color: "#FFFFFF", lineHeight: 1.2 }}>
                          {goal.value}
                        </div>
                        <div style={{ fontSize: "10px", fontWeight: 700, letterSpacing: "0.08em", color: "rgba(255,252,243,0.6)", marginTop: "3px" }}>
                          {goal.label}
                        </div>
                      </div>
                    </div>

                    {/* Full Unclipped Subject Line */}
                    <div
                      style={{
                        marginTop: "14px",
                        marginBottom: "20px",
                        fontSize: "13px",
                        fontWeight: 600,
                        color: "rgba(255, 252, 243, 0.9)",
                        lineHeight: 1.5,
                      }}
                    >
                      {passSubjects.map((sub, idx) => (
                        <span key={sub}>
                          {sub}
                          {idx < passSubjects.length - 1 && (
                            <span style={{ color: GOLD, margin: "0 6px" }}>·</span>
                          )}
                        </span>
                      ))}
                    </div>

                    {/* Signature CrediQ Gold CTA inside Card */}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={(e) => {
                        e.stopPropagation();
                        safeVibrate(14);
                        if (onComplete) onComplete();
                      }}
                      className="cq-nbs-cta"
                      style={{
                        fontFamily: "var(--cq-font, 'Onest', sans-serif)",
                        textTransform: "uppercase",
                        position: "relative",
                        zIndex: 10,
                      }}
                    >
                      <span>{saving ? "OPENING CLASSROOM…" : "BEGIN DAY 1"}</span>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                        <path
                          d="M5 12H19M19 12L13 6M19 12L13 18"
                          stroke={PRIMARY}
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  </div>
                </div>
              </motion.div>

              {/* 1-Tap WhatsApp Status / Story Share Button */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.96, duration: 0.35, ease: CQ_EASE }}
                style={{ display: "flex", justifyContent: "center", marginTop: "14px" }}
              >
                <button
                  type="button"
                  onClick={handleSharePass}
                  className="btn-press"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "7px",
                    background: "#FFFFFF",
                    border: `1px solid ${BORDER}`,
                    borderRadius: "999px",
                    padding: "9px 18px",
                    fontSize: "13px",
                    fontWeight: 700,
                    color: PRIMARY,
                    cursor: shareState === "saving" ? "wait" : "pointer",
                    fontFamily: "var(--cq-font, 'Onest', sans-serif)",
                    boxShadow: "0 2px 8px rgba(11, 70, 68, 0.05)",
                  }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M4 12V20C4 20.55 4.45 21 5 21H19C19.55 21 20 20.55 20 20V12M16 6L12 2L8 6M12 2V15"
                      stroke={PRIMARY}
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>
                    {shareState === "saving"
                      ? "Creating Status Card…"
                      : shareState === "saved"
                      ? "Status Card Saved ✓"
                      : "Share / Save Study Card"}
                  </span>
                </button>
              </motion.div>
            </div>
          )}
        </div>
      </LayoutGroup>

      {/* Subtle Story Hint on Slides 0–3 */}
      <div
        style={{
          height: "18px",
          fontSize: "12px",
          fontWeight: 600,
          color: SLATE,
          opacity: scene < TOTAL_SCENES - 1 ? 0.56 : 0,
          transition: "opacity 0.3s ease",
        }}
      >
        {paused ? "Paused" : "Tap left or right · Hold to pause"}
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
      className="cq-cloud-bg"
      style={{
        minHeight: "86dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 20px",
        background: "#FFFCF3",
        fontFamily: "var(--cq-font, 'Onest', sans-serif)",
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: CQ_EASE }}
        style={{ width: "100%", maxWidth: "400px", position: "relative", zIndex: 2 }}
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
              color: "#56645E",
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
              color: "#0B4644",
            }}
          >
            <span style={{ width: "6px", height: "6px", borderRadius: "999px", background: "#FAB008" }} />
            PREPARING LESSON
          </span>
        </div>

        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E4E8E3",
            borderRadius: "24px",
            padding: "22px 20px 20px",
            boxShadow: "0 14px 36px rgba(11, 70, 68, 0.06)",
            marginBottom: "16px",
          }}
        >
          <div
            style={{
              background: "linear-gradient(155deg, #0E4D4A 0%, #073331 100%)",
              borderRadius: "18px",
              padding: "20px 18px",
              marginBottom: "18px",
              position: "relative",
              overflow: "hidden",
              border: "1px solid rgba(250, 176, 8, 0.24)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "14px", marginBottom: "16px" }}>
              {mascot && (
                <div style={{ width: "54px", height: "54px", flexShrink: 0, borderRadius: "16px", background: "rgba(255,252,243,0.1)", padding: "4px" }}>
                  {mascot}
                </div>
              )}
              <div>
                <div style={{ fontSize: "11px", fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: "#FAB008", marginBottom: "4px" }}>
                  Q IS PREPARING YOUR NOTES
                </div>
                <div style={{ fontSize: "17px", fontWeight: 800, color: "#FFFCF3", lineHeight: 1.25 }}>
                  {topicTitle}
                </div>
              </div>
            </div>
            <div style={{ height: "6px", borderRadius: "999px", background: "rgba(255,252,243,0.14)", overflow: "hidden" }}>
              <motion.div
                initial={{ x: "-100%" }}
                animate={{ x: "100%" }}
                transition={{ duration: 1.35, repeat: Infinity, ease: "easeInOut" }}
                style={{ width: "58%", height: "100%", borderRadius: "999px", background: "linear-gradient(90deg, transparent, #FAB008, transparent)" }}
              />
            </div>
          </div>

          <h2
            style={{
              fontSize: "21px",
              fontWeight: 800,
              color: "#0B4644",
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
              borderTop: "1px solid #E4E8E3",
            }}
          >
            {mascot && (
              <div style={{ width: "44px", height: "44px", flexShrink: 0 }}>
                {mascot}
              </div>
            )}
            <div style={{ fontSize: "13.5px", lineHeight: 1.46, color: "#56645E", fontWeight: 500 }}>
              Q is laying out the core rules and worked steps.
            </div>
          </div>
        </div>

        <div
          style={{
            width: "100%",
            height: "3.5px",
            borderRadius: "999px",
            background: "#E4E8E3",
            overflow: "hidden",
          }}
        >
          <motion.div
            initial={{ width: "8%" }}
            animate={{ width: "100%" }}
            transition={{ duration: 2.5, ease: "easeInOut" }}
            style={{ height: "100%", borderRadius: "999px", background: "#0B4644" }}
          />
        </div>
      </motion.div>
    </div>
  );
}

/**
 * 3. MINIMALIST CREDIQ PRE-TEST FOCUS ROOM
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
      className="cq-cloud-bg"
      style={{
        minHeight: "88dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "28px 24px",
        background: "#FFFCF3",
        fontFamily: "var(--cq-font, 'Onest', sans-serif)",
        textAlign: "center",
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.38, ease: CQ_EASE }}
        style={{ width: "100%", maxWidth: "360px", display: "flex", flexDirection: "column", alignItems: "center", position: "relative", zIndex: 2 }}
      >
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
              animate={{ scale: [1, 1.12, 1], opacity: [0.35, 0.72, 0.35] }}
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

        <div
          style={{
            fontSize: "11.5px",
            fontWeight: 700,
            letterSpacing: "0.12em",
            color: "#56645E",
            textTransform: "uppercase",
            marginBottom: "10px",
          }}
        >
          {examTrack} · {questionCountLabel} · {timeLabel}
        </div>

        <h2
          style={{
            fontSize: "38px",
            fontWeight: 800,
            color: "#0B4644",
            letterSpacing: "-0.03em",
            lineHeight: 1.08,
            margin: "0 0 12px",
          }}
        >
          {subject}
          <span style={{ color: "#FAB008" }}>.</span>
        </h2>

        <p
          style={{
            fontSize: "16px",
            fontWeight: 500,
            color: "#56645E",
            lineHeight: 1.42,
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
            className="cq-nbs-cta"
            style={{
              maxWidth: "220px",
              height: "50px",
              borderRadius: "999px",
              fontSize: "15px",
              fontWeight: 800,
              marginBottom: "22px",
            }}
          >
            <span>BEGIN</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M5 12H19M19 12L13 6M19 12L13 18"
                stroke="#0B4644"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}

        <div
          style={{
            width: "140px",
            height: "3.5px",
            borderRadius: "999px",
            background: "#E4E8E3",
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
