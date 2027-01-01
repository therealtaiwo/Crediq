import React, { useEffect, useState } from "react";
import { supabase } from "../config/supabase";
import SwipeableSheet from "./SwipeableSheet";

const SUB_MAP = { "0":"₀","1":"₁","2":"₂","3":"₃","4":"₄","5":"₅","6":"₆","7":"₇","8":"₈","9":"₉","+":"₊","-":"₋","=":"₌","(":"₍",")":"₎","a":"ₐ","e":"ₑ","o":"ₒ","x":"ₓ","n":"ₙ","m":"ₘ","k":"ₖ","p":"ₚ","s":"ₛ","t":"ₜ" };
const SUP_MAP = { "0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶","7":"⁷","8":"⁸","9":"⁹","+":"⁺","-":"⁻","=":"⁼","(":"⁽",")":"⁾","n":"ⁿ","i":"ⁱ","x":"ˣ" };
function toSub(str) { return String(str || "").split("").map((c) => SUB_MAP[c] || c).join(""); }
function toSup(str) { return String(str || "").split("").map((c) => SUP_MAP[c] || c).join(""); }

function cleanQuestionText(raw) {
  let s = String(raw || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n")
    .replace(/<sup[^>]*>([\s\S]*?)<\/sup>/gi, (_, inner) => toSup(inner.trim()))
    .replace(/<sub[^>]*>([\s\S]*?)<\/sub>/gi, (_, inner) => toSub(inner.trim()))
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&rarr;/gi, "→")
    .replace(/&larr;/gi, "←")
    .replace(/&harr;|&rlhar;|&rightleftharpoons;/gi, "⇌")
    .replace(/&deg;/gi, "°")
    .replace(/&times;/gi, "×")
    .replace(/&divide;/gi, "÷")
    .replace(/&plusmn;/gi, "±")
    .replace(/&le;/gi, "≤")
    .replace(/&ge;/gi, "≥")
    .replace(/&ne;/gi, "≠")
    .replace(/&radic;/gi, "√")
    .replace(/&pi;/g, "π")
    .replace(/&theta;/gi, "θ")
    .replace(/&alpha;/gi, "α")
    .replace(/&beta;/gi, "β")
    .replace(/&Delta;/g, "Δ")
    .replace(/&Omega;/g, "Ω")
    .replace(/&mdash;/gi, "—")
    .replace(/&ndash;/gi, "–")
    .replace(/&rsquo;|&lsquo;|&#39;/gi, "'")
    .replace(/&ldquo;|&rdquo;|&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\u00c2\u00a0/g, " ")
    .replace(/Â\s/g, " ")
    .replace(/Â/g, "")
    .replace(/â€™/g, "'")
    .replace(/â€“|â€”|âˆ’/g, "-")
    .replace(/Ã—/g, "×")
    .replace(/Ã·/g, "÷")
    .replace(/\\\(|\\\)|\\\[|\\\]|\$\$?/g, "");

  // Clean matrices: \begin{pmatrix} a & b \\ c & d \end{pmatrix} -> [ a  b ; c  d ]
  s = s.replace(/\\begin\{[pbvBV]?matrix\}([\s\S]*?)\\end\{[pbvBV]?matrix\}/g, (_, inner) => {
    const rows = inner.split("\\\\").map((r) => r.split("&").map((c) => c.trim()).join("  ")).join(" ; ");
    return `[ ${rows} ]`;
  });

  // Nested-brace fractions & roots
  for (let p = 0; p < 3; p += 1) {
    s = s.replace(/\\frac\{((?:[^{}]|\{[^{}]*\})*)\}\{((?:[^{}]|\{[^{}]*\})*)\}/g, "($1)/($2)");
  }
  s = s
    .replace(/\\sqrt\{([^}]+)\}/g, (_, inner) => (inner.length <= 2 ? `√${inner}` : `√(${inner})`))
    .replace(/\\text\{([^}]+)\}/g, "$1")
    .replace(/\\mathrm\{([^}]+)\}/g, "$1")
    .replace(/\\overrightarrow\{([^}]+)\}/g, "$1⃗")
    .replace(/\\times/g, "×")
    .replace(/\\div/g, "÷")
    .replace(/\\cdot/g, "·")
    .replace(/\\pm/g, "±")
    .replace(/\\le/g, "≤")
    .replace(/\\ge/g, "≥")
    .replace(/\\ne/g, "≠")
    .replace(/\\approx/g, "≈")
    .replace(/\\infty/g, "∞")
    .replace(/\\rightarrow|\\to/g, "→")
    .replace(/\\rightleftharpoons/g, "⇌")
    .replace(/\\pi/g, "π")
    .replace(/\\theta/g, "θ")
    .replace(/\\alpha/g, "α")
    .replace(/\\beta/g, "β")
    .replace(/\\gamma/g, "γ")
    .replace(/\\Delta/g, "Δ")
    .replace(/\\Omega/g, "Ω")
    .replace(/\\mu/g, "μ")
    .replace(/\\lambda/g, "λ")
    .replace(/\\degree|\^\{\\circ\}|\^\\circ/g, "°")
    // Convert subscripts & superscripts to crisp Unicode (C₂H₂, SO₄²⁻, x², 10⁻⁴)
    .replace(/_\{([^}]+)\}/g, (_, g) => toSub(g))
    .replace(/\^\{([^}]+)\}/g, (_, g) => toSup(g))
    .replace(/_([0-9+\-]+)/g, (_, g) => toSub(g))
    .replace(/\^([0-9+\-]+)/g, (_, g) => toSup(g))
    .replace(/[{}]/g, "")
    .replace(/\s+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return s;
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapLines(ctx, text, maxW, maxLines) {
  const paragraphs = String(text || "").split("\n");
  const lines = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    let cur = "";
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width <= maxW) {
        cur = test;
      } else {
        if (cur) lines.push(cur);
        cur = w;
        if (lines.length >= maxLines) break;
      }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    if (lines.length >= maxLines) break;
  }
  if (lines.length === maxLines && paragraphs.join(" ").length > lines.join(" ").length + 4) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "") + "…";
  }
  return lines;
}

async function renderQuestionCardBlob({ examTrack, subject, questionText, options, shortLink }) {
  if (document.fonts && document.fonts.ready) {
    try { await document.fonts.ready; } catch {}
  }

  const W = 1080;
  const H = 1350;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");

  // 1. Signature Warm Ivory studio backdrop
  ctx.fillStyle = "#FFFCF3";
  ctx.fillRect(0, 0, W, H);

  const wash = ctx.createRadialGradient(W - 150, 210, 20, W - 150, 210, 520);
  wash.addColorStop(0, "rgba(250, 176, 8, 0.16)");
  wash.addColorStop(1, "rgba(250, 176, 8, 0)");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural outer frame
  rrect(ctx, 28, 28, W - 56, H - 56, 40);
  ctx.strokeStyle = "rgba(11, 70, 68, 0.08)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // 2. Top Bar: CrediQ. Logo (TOP-LEFT) + Subject Pill (TOP-RIGHT)
  ctx.textAlign = "left";
  ctx.font = "900 50px 'Onest', -apple-system, BlinkMacSystemFont, sans-serif";
  const brandW = ctx.measureText("CrediQ").width;
  ctx.fillStyle = "#0B4644";
  ctx.fillText("CrediQ", 74, 115);
  ctx.fillStyle = "#FAB008";
  ctx.fillText(".", 74 + brandW, 115);

  const tagText = `${String(examTrack || "JAMB").toUpperCase()}  ·  ${String(subject || "PRACTICE").toUpperCase()}`;
  ctx.font = "800 22px 'Onest', -apple-system, BlinkMacSystemFont, sans-serif";
  const tagW = Math.min(580, Math.max(210, ctx.measureText(tagText).width + 48));
  const tagX = W - 74 - tagW;
  rrect(ctx, tagX, 72, tagW, 52, 26);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#D4E0DA";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#0B4644";
  ctx.textAlign = "center";
  ctx.fillText(tagText.slice(0, 36), tagX + tagW / 2, 106);

  // Load Q mascot
  const qImg = await new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/images/q/384/q-helpful.webp";
  });

  // 3. Signature Q Perch + Speech Bubble tucked behind top-right of Deep Forest card
  ctx.save();
  ctx.shadowColor = "rgba(11, 70, 68, 0.08)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 6;
  rrect(ctx, 74, 162, 608, 112, 26);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#DCE5E0";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = "left";
  ctx.fillStyle = "#5A6B68";
  ctx.font = "600 24px 'Onest', sans-serif";
  ctx.fillText("Can you crack this real exam question?", 106, 208);
  ctx.fillStyle = "#0B4644";
  ctx.font = "800 28px 'Onest', sans-serif";
  ctx.fillText("Pick A, B, C or D — no guessing!", 106, 250);

  if (qImg) {
    ctx.save();
    ctx.shadowColor = "rgba(11, 70, 68, 0.18)";
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 10;
    ctx.drawImage(qImg, W - 348, 122, 264, 264);
    ctx.restore();
  }

  // 4. Signature Deep Forest Question Card (overlaps Q's bottom cleanly!)
  const cardX = 72;
  const cardY = 308;
  const cardW = W - 144;
  const cardH = 886;

  ctx.save();
  ctx.shadowColor = "rgba(11, 70, 68, 0.22)";
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  rrect(ctx, cardX, cardY, cardW, cardH, 40);
  const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  grad.addColorStop(0, "#0E5552");
  grad.addColorStop(0.55, "#0B4644");
  grad.addColorStop(1, "#072F2D");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  rrect(ctx, cardX + 2, cardY + 2, cardW - 4, cardH - 4, 38);
  ctx.strokeStyle = "rgba(250, 176, 8, 0.30)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Eyebrow inside card
  ctx.textAlign = "left";
  ctx.fillStyle = "#FAB008";
  ctx.font = "800 21px 'Onest', sans-serif";
  ctx.fillText("QUESTION CHALLENGE", cardX + 48, cardY + 62);

  // Question stem (auto-sized for crisp readability)
  const cleanQ = cleanQuestionText(questionText);
  const qFontSize = cleanQ.length > 170 ? 29 : (cleanQ.length > 110 ? 33 : 37);
  const qLineH = Math.round(qFontSize * 1.34);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 ${qFontSize}px 'Onest', -apple-system, BlinkMacSystemFont, sans-serif`;
  const qLines = wrapLines(ctx, cleanQ, cardW - 96, 6);
  let yCur = cardY + 114;
  for (const ln of qLines) {
    ctx.fillText(ln, cardX + 48, yCur);
    yCur += qLineH;
  }

  // Options A, B, C, D pills
  const optLetters = ["A", "B", "C", "D"];
  const optAreaTop = Math.max(yCur + 22, cardY + 370);
  const availH = cardY + cardH - 36 - optAreaTop;
  const optGap = 14;
  const optH = Math.min(96, Math.max(74, Math.floor((availH - optGap * 3) / 4)));

  optLetters.forEach((ltr, idx) => {
    const rawOpt = cleanQuestionText(options?.[ltr] || "");
    if (!rawOpt) return;
    const oy = optAreaTop + idx * (optH + optGap);
    rrect(ctx, cardX + 44, oy, cardW - 88, optH, 20);
    ctx.fillStyle = "rgba(255, 252, 243, 0.10)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 252, 243, 0.22)";
    ctx.lineWidth = 1.75;
    ctx.stroke();

    // Letter badge
    const bx = cardX + 62;
    const by = oy + Math.floor((optH - 46) / 2);
    rrect(ctx, bx, by, 46, 46, 13);
    ctx.fillStyle = "#FAB008";
    ctx.fill();
    ctx.fillStyle = "#0B4644";
    ctx.font = "900 24px 'Onest', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(ltr, bx + 23, by + 32);

    // Option text (up to 2 lines cleanly)
    ctx.textAlign = "left";
    ctx.fillStyle = "#FFFCF3";
    const oFont = rawOpt.length > 52 ? 23 : 26;
    ctx.font = `700 ${oFont}px 'Onest', sans-serif`;
    const oLines = wrapLines(ctx, rawOpt, cardW - 186, 2);
    if (oLines.length === 1) {
      ctx.fillText(oLines[0], bx + 64, oy + Math.floor(optH / 2) + Math.floor(oFont * 0.35));
    } else {
      ctx.fillText(oLines[0], bx + 64, oy + Math.floor(optH / 2) - 4);
      ctx.fillText(oLines[1], bx + 64, oy + Math.floor(optH / 2) + Math.round(oFont * 1.1));
    }
  });

  // 5. Clean, non-spammy bottom-center domain (group-admin friendly!)
  ctx.textAlign = "center";
  ctx.fillStyle = "#0B4644";
  ctx.font = "800 32px 'Onest', sans-serif";
  ctx.fillText("crediq.com.ng", W / 2, 1272);

  return new Promise((resolve) => cv.toBlob((b) => resolve(b), "image/png"));
}

export default function ShareQuestionCardModal({
  question,
  subject,
  examTrack = "JAMB",
  onClose,
  onTrack,
}) {
  const [loading, setLoading] = useState(true);
  const [shareUrl, setShareUrl] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [pngBlob, setPngBlob] = useState(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    let objUrl = "";

    (async () => {
      try {
        const opts = Array.isArray(question?.options)
          ? {
              A: question.options[0] || "",
              B: question.options[1] || "",
              C: question.options[2] || "",
              D: question.options[3] || "",
            }
          : (question?.options || {});
        const correct = String(question?.answer || question?.correctAnswer || "A").trim().toUpperCase();
        const { data: s } = await supabase.auth.getSession().catch(() => ({ data: null }));
        const tok = s?.session?.access_token || "";

        const res = await fetch("/api/challenges", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(tok ? { Authorization: `Bearer ${tok}` } : {}),
          },
          body: JSON.stringify({
            action: "share_question",
            examTrack,
            subject: subject || question?.subject || "General",
            topic: question?.topic || subject || "General",
            question: question?.question || question?.q || "",
            options: opts,
            correctAnswer: correct,
            explanation: question?.explanation || "",
          }),
        });
        const data = await res.json().catch(() => ({}));
        const url = res.ok && data?.url ? data.url : "https://crediq.com.ng";
        const shortLink = url.replace(/^https?:\/\//, "");

        const blob = await renderQuestionCardBlob({
          examTrack,
          subject: subject || question?.subject || "General",
          questionText: question?.question || question?.q || "",
          options: opts,
          shortLink,
        });

        if (!alive) return;
        setShareUrl(url);
        if (blob) {
          setPngBlob(blob);
          objUrl = URL.createObjectURL(blob);
          setPreviewUrl(objUrl);
        }
        if (onTrack) onTrack("question_card_generated", { subject, examTrack });
      } catch (e) {
        if (alive) setError("Could not build question card right now.");
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [question, subject, examTrack]);

  const shareText = `What's the answer here — A, B, C or D?`;

  const handleDownload = () => {
    if (!pngBlob) return;
    const url = URL.createObjectURL(pngBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `CrediQ-Question-${Date.now().toString().slice(-5)}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    setStatusMsg("✓ Card saved! Drop it in WhatsApp, X, or Status.");
  };

  const handleNativeShare = async () => {
    if (pngBlob) {
      try {
        const file = new File([pngBlob], "CrediQ-Question-Card.png", { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `Try this ${examTrack} ${subject || ""} question on CrediQ`,
            text: shareText,
          });
          setStatusMsg("✓ Shared!");
          return;
        }
      } catch {}
    }
    handleDownload();
  };

  return (
    <SwipeableSheet
      onClose={onClose}
      zIndex={340}
      maxWidth={460}
      maxHeight="92dvh"
      background="#FFFCF3"
      borderRadius="28px 28px 0 0"
      padding="2px 18px 26px"
      ariaLabel="Share Question Card"
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 800, color: "#16684A", letterSpacing: "0.08em", textTransform: "uppercase" }}>
            SHARE QUESTION CARD
          </div>
          <div style={{ fontSize: 18, fontWeight: 900, color: "#0B4644" }}>
            Dare your friends or study group
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          style={{
            width: 34, height: 34, borderRadius: "50%", background: "#FFFFFF",
            border: "1px solid #DCE5E0", color: "#0B4644", fontWeight: 800, cursor: "pointer",
          }}
        >
          ✕
        </button>
      </div>

      {loading ? (
        <div style={{ textAlign: "center", padding: "48px 16px", color: "#5A6B68", fontSize: 14, fontWeight: 700 }}>
          Building your CrediQ Question Card…
        </div>
      ) : error ? (
        <div style={{ background: "#FEF2F2", color: "#B91C1C", padding: 14, borderRadius: 14, fontSize: 13.5, fontWeight: 700 }}>
          {error}
        </div>
      ) : (
        <>
          {previewUrl && (
            <div style={{ marginBottom: 14, borderRadius: 20, overflow: "hidden", border: "1px solid #DCE5E0", boxShadow: "0 12px 28px rgba(11,70,68,0.10)" }}>
              <img src={previewUrl} alt="CrediQ Shareable Question Card" style={{ width: "100%", display: "block" }} />
            </div>
          )}

          <button
            type="button"
            className="btn-press"
            onClick={handleNativeShare}
            style={{
              width: "100%", height: 52, borderRadius: 15, border: "none",
              background: "#FAB008", color: "#0B4644", fontFamily: "'Onest', sans-serif",
              fontSize: 15.5, fontWeight: 900, cursor: "pointer", marginBottom: 8,
              boxShadow: "0 10px 24px rgba(250, 176, 8, 0.30)",
            }}
          >
            Share Question Card →
          </button>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
            <button
              type="button"
              onClick={handleDownload}
              style={{
                height: 44, borderRadius: 13, border: "1.5px solid #0B4644",
                background: "#0B4644", color: "#FFFCF3", fontFamily: "'Onest', sans-serif",
                fontSize: 13, fontWeight: 800, cursor: "pointer",
              }}
            >
              Download Image
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(shareUrl);
                  setStatusMsg("✓ Link copied!");
                } catch {}
              }}
              style={{
                height: 44, borderRadius: 13, border: "1.5px solid #CBD5CE",
                background: "#FFFFFF", color: "#0B4644", fontFamily: "'Onest', sans-serif",
                fontSize: 13, fontWeight: 800, cursor: "pointer",
              }}
            >
              Copy Link
            </button>
          </div>

          {statusMsg && (
            <div style={{ textAlign: "center", fontSize: 12.5, fontWeight: 800, color: "#16684A", marginTop: 4 }}>
              {statusMsg}
            </div>
          )}
        </>
      )}
    </SwipeableSheet>
  );
}
