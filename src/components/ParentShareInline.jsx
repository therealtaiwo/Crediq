import React, { useState, useEffect } from "react";
import { supabase } from "../config/supabase";

/**
 * ParentShareInline
 * Quiet secondary payment route inside CrediQ paywalls ("Share with My Parents ❤️").
 * Expands only when tapped, keeping the primary Unlock CTA dominant and clutter-free.
 */
export default function ParentShareInline({
  user,
  purpose,
  examTrack = "JAMB",
  planLabel = "",
  priceNaira = 1000,
  onRequireAuth,
  onTrack,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reqData, setReqData] = useState(null); // { url, request }
  const [greeting, setGreeting] = useState("Mum");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    setReqData(null);
    setError("");
    setCopied("");
  }, [purpose, examTrack, priceNaira]);

  const buildDraft = (g, shareUrl, reqObj) => {
    const track = reqObj?.examTrack || examTrack || "JAMB";
    const label = planLabel || reqObj?.planLabel || `CrediQ ${track} Premium plan`;
    const amt = Number(reqObj?.amountNgn || priceNaira).toLocaleString();
    return `Good day ${g} ❤️\n\nI've been using CrediQ for my ${track} preparation. It helps me practise past questions, understand the ones I get wrong and see how I'm improving.\n\nI'd like to get the ${label} so I can make more use of the learning tools as I prepare.\n\nIt's ₦${amt} (one-time, no auto-debit). Please, can you help me with it?\n\nHere's the official payment link:\n${shareUrl}\n\nThank you ❤️`;
  };

  const emit = (name, meta = {}) => {
    try {
      if (onTrack) onTrack(name, meta);
    } catch {}
  };

  const handleStart = async () => {
    emit("parent_support_clicked", { uid: user?.uid, purpose, priceNaira });
    if (user?.isGuest || !user?.email) {
      if (onRequireAuth) onRequireAuth();
      return;
    }
    setLoading(true);
    setError("");
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const accessToken = sessData?.session?.access_token;
      if (!accessToken) {
        setLoading(false);
        if (onRequireAuth) onRequireAuth();
        return;
      }
      const res = await fetch("/api/parent-pay", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          action: "create",
          purpose,
          examTrack,
          studentName: user?.name || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 && onRequireAuth) {
        setLoading(false);
        onRequireAuth();
        return;
      }
      if (!res.ok || !data?.url) {
        setError(data?.error || "Could not create parent link right now. Please try again.");
        setLoading(false);
        return;
      }
      setReqData({ url: data.url, request: data.request });
      setMessage(buildDraft(greeting, data.url, data.request));
      emit("parent_payment_request_created", { uid: user?.uid, purpose, priceNaira });
    } catch {
      setError("Network error while creating your parent link. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleGreeting = (g) => {
    setGreeting(g);
    if (reqData?.url) setMessage(buildDraft(g, reqData.url, reqData.request));
  };

  const handleWhatsApp = () => {
    const msg = message.trim() || (reqData?.url ? buildDraft(greeting, reqData.url, reqData.request) : "");
    if (!msg) return;
    emit("parent_message_share_opened", { uid: user?.uid, purpose, greeting });
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  };

  const handleCopy = async (mode) => {
    const txt = mode === "link" ? reqData?.url : message;
    if (!txt) return;
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(mode);
      emit("parent_message_copied", { uid: user?.uid, mode, purpose });
      setTimeout(() => setCopied(""), 2400);
    } catch {}
  };

  if (!reqData) {
    return (
      <div style={{ marginBottom: 12 }}>
        <button
          type="button"
          className="btn-press"
          onClick={handleStart}
          disabled={loading}
          style={{
            width: "100%",
            height: 50,
            borderRadius: 15,
            border: "1.5px solid #0B4644",
            background: "#0B4644",
            color: "#FFFCF3",
            fontFamily: "'Onest', sans-serif",
            fontSize: 14.5,
            fontWeight: 800,
            cursor: loading ? "wait" : "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            boxShadow: "0 8px 20px rgba(11, 70, 68, 0.22)",
          }}
        >
          <span>{loading ? "Creating secure link…" : "Ask a Parent or Sponsor to Pay"}</span>
          {!loading && <span style={{ color: "#FAB008", fontWeight: 900 }}>→</span>}
        </button>
        {error && (
          <div style={{ marginTop: 6, textAlign: "center", fontSize: 12, color: "#B91C1C", fontWeight: 600 }}>
            {error}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      style={{
        background: "#FFFFFF",
        border: "1.5px solid #0B4644",
        borderRadius: 18,
        padding: "13px 14px",
        marginBottom: 12,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <span style={{ fontSize: 12.5, fontWeight: 800, color: "#0B4644" }}>
          Send to your parent or guardian
        </span>
        <button
          type="button"
          onClick={() => setReqData(null)}
          style={{ border: "none", background: "none", color: "#64748B", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
        >
          Hide
        </button>
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
        {["Mum", "Dad", "Guardian", "Auntie", "Uncle"].map((g) => {
          const active = greeting === g;
          return (
            <button
              key={g}
              type="button"
              onClick={() => handleGreeting(g)}
              style={{
                padding: "5px 11px",
                borderRadius: 999,
                fontSize: 11.5,
                fontWeight: 800,
                cursor: "pointer",
                border: active ? "1.5px solid #0B4644" : "1px solid #CBD5CE",
                background: active ? "#0B4644" : "#F8FAF9",
                color: active ? "#FAB008" : "#0B4644",
                fontFamily: "'Onest', sans-serif",
              }}
            >
              {g}
            </button>
          );
        })}
      </div>

      <textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        rows={9}
        aria-label="Editable message to your parent or sponsor"
        style={{
          width: "100%",
          boxSizing: "border-box",
          minHeight: 205,
          borderRadius: 14,
          border: "1px solid #CBD5CE",
          padding: "12px 13px",
          fontSize: 13.5,
          lineHeight: 1.5,
          color: "#0B4644",
          fontFamily: "'Onest', sans-serif",
          background: "#FFFCF3",
          marginBottom: 10,
          resize: "vertical",
        }}
      />

      <button
        type="button"
        onClick={handleWhatsApp}
        style={{
          width: "100%",
          height: 44,
          borderRadius: 12,
          border: "none",
          background: "#16684A",
          color: "#FFFFFF",
          fontFamily: "'Onest', sans-serif",
          fontSize: 13.5,
          fontWeight: 800,
          cursor: "pointer",
          marginBottom: 7,
        }}
      >
        Send on WhatsApp →
      </button>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        <button
          type="button"
          onClick={() => handleCopy("message")}
          style={{
            height: 36,
            borderRadius: 10,
            border: "1px solid #CBD5CE",
            background: "#F8FAF9",
            color: "#0B4644",
            fontFamily: "'Onest', sans-serif",
            fontSize: 12,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          {copied === "message" ? "✓ Message Copied" : "Copy Message"}
        </button>
        <button
          type="button"
          onClick={() => handleCopy("link")}
          style={{
            height: 36,
            borderRadius: 10,
            border: "1px solid #CBD5CE",
            background: "#F8FAF9",
            color: "#0B4644",
            fontFamily: "'Onest', sans-serif",
            fontSize: 12,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          {copied === "link" ? "✓ Link Copied" : "Copy Link"}
        </button>
      </div>
    </div>
  );
}
