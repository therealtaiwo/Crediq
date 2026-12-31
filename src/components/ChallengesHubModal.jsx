import React, { useState, useEffect, useCallback } from "react";
import { supabase } from "../config/supabase";
import { QMascotImage } from "./CrediQIcons";

const JAMB_SUBJECTS = [
  "Use of English", "Biology", "Chemistry", "Physics", "Mathematics",
  "Government", "Literature in English", "Economics", "CRS", "Accounting",
];
const JUPEB_SUBJECTS = [
  "Biology", "Chemistry", "Physics", "Mathematics",
  "Government", "Literature in English", "Economics", "Accounting", "Business Studies", "CRS",
];

export default function ChallengesHubModal({ user, onClose, onRequireAuth }) {
  const examTrack = user?.examTrack === "JUPEB" ? "JUPEB" : "JAMB";
  const allSubjects = examTrack === "JUPEB" ? JUPEB_SUBJECTS : JAMB_SUBJECTS;
  const rawTrackSubs = Array.isArray(user?.trackSubjects?.[examTrack]) && user.trackSubjects[examTrack].length > 0
    ? user.trackSubjects[examTrack]
    : (Array.isArray(user?.subjects) ? user.subjects : []);
  const offeredSubjects = [...new Set(rawTrackSubs.filter((s) => allSubjects.includes(s)))];
  const quickSubjects = offeredSubjects.length > 0
    ? offeredSubjects
    : (examTrack === "JUPEB" ? ["Biology", "Chemistry", "Physics"] : ["Use of English", "Biology", "Chemistry", "Physics"]);

  const [subject, setSubject] = useState(quickSubjects[0]);
  const [questionCount, setQuestionCount] = useState(5);
  const [startMode, setStartMode] = useState("open"); // open (instant play anytime) | live (waiting room)
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  // Active room
  const [activeCode, setActiveCode] = useState("");
  const [roomData, setRoomData] = useState(null);
  const [copied, setCopied] = useState(false);
  const [ctrlBusy, setCtrlBusy] = useState(false);

  // Quiet join & history toggles
  const [joinCode, setJoinCode] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [myChallenges, setMyChallenges] = useState([]);

  const getToken = async () => {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || "";
  };

  const loadRoom = useCallback(async (codeToLoad) => {
    if (!codeToLoad) return;
    try {
      const tok = await getToken();
      const res = await fetch(`/api/challenges?code=${encodeURIComponent(codeToLoad)}`, {
        headers: tok ? { Authorization: `Bearer ${tok}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) setRoomData(data);
    } catch {}
  }, []);

  useEffect(() => {
    if (!activeCode) return;
    loadRoom(activeCode);
    const id = setInterval(() => loadRoom(activeCode), 3000);
    return () => clearInterval(id);
  }, [activeCode, loadRoom]);

  const loadHistory = useCallback(async () => {
    try {
      const tok = await getToken();
      if (!tok) return;
      const res = await fetch("/api/challenges?mine=1", {
        headers: { Authorization: `Bearer ${tok}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data?.challenges)) setMyChallenges(data.challenges);
    } catch {}
  }, []);

  useEffect(() => {
    if (showHistory) loadHistory();
  }, [showHistory, loadHistory]);

  const handleCreate = async () => {
    if (user?.isGuest || !user?.email) {
      if (onRequireAuth) onRequireAuth();
      return;
    }
    setCreating(true);
    setError("");
    try {
      const tok = await getToken();
      if (!tok) {
        setCreating(false);
        if (onRequireAuth) onRequireAuth();
        return;
      }
      const res = await fetch("/api/challenges", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tok}`,
        },
        body: JSON.stringify({
          action: "create",
          examTrack,
          subject,
          title: `${examTrack} ${subject} Challenge`,
          questionCount,
          startMode,
          leaderboardPublic: true,
          allowLateJoin: true,
          hostName: user?.name || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.code) {
        setError(data?.error || "Could not create room. Try another subject.");
        setCreating(false);
        return;
      }
      setActiveCode(data.code);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setCreating(false);
    }
  };

  const handleHostCmd = async (command) => {
    if (!activeCode || ctrlBusy) return;
    setCtrlBusy(true);
    try {
      const tok = await getToken();
      await fetch("/api/challenges", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tok}`,
        },
        body: JSON.stringify({ action: "host_control", code: activeCode, command }),
      });
      await loadRoom(activeCode);
    } catch {}
    setCtrlBusy(false);
  };

  const shareUrl = activeCode ? `https://crediq.com.ng/challenge/${activeCode}` : "";
  const ch = roomData?.challenge;
  const lb = roomData?.leaderboard || [];
  const inviteText = activeCode
    ? `Quick ${examTrack} ${ch?.subject || subject} challenge! Bet you can't beat me on these ${ch?.questionCount || questionCount} questions.\n\nJoin with just a nickname:\n${shareUrl}`
    : "";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 250,
        background: "rgba(6, 24, 22, 0.58)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        fontFamily: "'Onest', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 460,
          background: "#FFFCF3",
          borderRadius: "28px 28px 0 0",
          padding: "16px 18px 26px",
          maxHeight: "90dvh",
          overflowY: "auto",
          position: "relative",
          color: "#0B4644",
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Challenges"
          style={{
            position: "absolute", top: 14, right: 14, zIndex: 5,
            width: 34, height: 34, borderRadius: "50%", background: "#FFFFFF",
            border: "1px solid #DCE5E0", color: "#0B4644", fontWeight: 800, cursor: "pointer",
          }}
        >
          ✕
        </button>

        {/* ACTIVE ROOM VIEW — Clean, Live & Exciting */}
        {activeCode ? (
          <div>
            <div
              className="cq-mascot-perch"
              style={{
                paddingRight: 28,
                marginBottom: -16,
                marginTop: 4,
              }}
            >
              <div
                className="cq-speech-bubble"
                style={{
                  maxWidth: 196,
                  fontSize: 13.5,
                  padding: "10px 14px",
                  lineHeight: 1.32,
                }}
              >
                <div>Room is live!</div>
                <div style={{ fontWeight: 800 }}>Send to your group.</div>
              </div>
              <div className="cq-mascot-crop" style={{ width: 114, height: 106 }}>
                <QMascotImage
                  pose="celebration"
                  size={384}
                  alt="Q celebrating live challenge room"
                  style={{ filter: "drop-shadow(0 10px 16px rgba(11, 70, 68, 0.18))" }}
                />
              </div>
            </div>

            <div className="cq-nbs-card" style={{ padding: "22px 20px 20px", marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: "#FAB008", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                  {ch ? `${ch.subject} · ${ch.questionCount} Qs` : "CHALLENGE ROOM"}
                </span>
                <span style={{ fontSize: 12, fontWeight: 900, background: "rgba(250,176,8,0.18)", color: "#FAB008", padding: "3px 10px", borderRadius: 999 }}>
                  {activeCode}
                </span>
              </div>

              <div style={{ fontSize: 22, fontWeight: 900, marginBottom: 14 }}>
                {ch?.participantCount || 0} {(ch?.participantCount || 0) === 1 ? "friend" : "friends"} joined
              </div>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(inviteText)}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "flex", alignItems: "center", justifyContent: "center",
                  width: "100%", height: 50, borderRadius: 14, background: "#FAB008",
                  color: "#0B4644", fontSize: 15.5, fontWeight: 900, textDecoration: "none", marginBottom: 8,
                }}
              >
                Send Invite on WhatsApp →
              </a>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(shareUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    } catch {}
                  }}
                  style={{
                    height: 40, borderRadius: 12, border: "1px solid rgba(255,252,243,0.25)",
                    background: "rgba(255,252,243,0.10)", color: "#FFFCF3",
                    fontSize: 13, fontWeight: 800, cursor: "pointer", fontFamily: "inherit",
                  }}
                >
                  {copied ? "✓ Link Copied" : "Copy Link"}
                </button>
                {ch?.status === "waiting" ? (
                  <button
                    type="button"
                    disabled={ctrlBusy}
                    onClick={() => handleHostCmd("start")}
                    style={{
                      height: 40, borderRadius: 12, border: "none",
                      background: "#16684A", color: "#FFFFFF",
                      fontSize: 13, fontWeight: 900, cursor: "pointer", fontFamily: "inherit",
                    }}
                  >
                    {ctrlBusy ? "Starting…" : "Start Now →"}
                  </button>
                ) : (
                  <a
                    href={shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      height: 40, borderRadius: 12, background: "#FFFFFF", color: "#0B4644",
                      fontSize: 13, fontWeight: 900, textDecoration: "none",
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}
                  >
                    Play Too →
                  </a>
                )}
              </div>
            </div>

            {lb.length > 0 && (
              <div style={{ background: "#FFFFFF", border: "1px solid #E1E8E4", borderRadius: 18, padding: "14px 16px", marginBottom: 12 }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: "#5A6B68", textTransform: "uppercase", marginBottom: 8 }}>
                  Live Leaderboard
                </div>
                {lb.map((r) => (
                  <div key={r.rank} style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", borderBottom: "1px solid #F1F5F2", fontSize: 13.5 }}>
                    <strong>#{r.rank} {r.nickname}</strong>
                    <span><strong>{r.score}/{r.total}</strong> ({r.accuracyPct}%)</span>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => { setActiveCode(""); setRoomData(null); }}
              style={{
                width: "100%", border: "none", background: "none", padding: "6px 0",
                color: "#5A6B68", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
              }}
            >
              ← Host another challenge
            </button>
          </div>
        ) : (
          /* ULTRA-SIMPLE 2-TAP CREATE VIEW */
          <div>
            <div
              className="cq-mascot-perch"
              style={{
                paddingRight: 28,
                marginBottom: -16,
                marginTop: 4,
              }}
            >
              <div
                className="cq-speech-bubble"
                style={{
                  maxWidth: 196,
                  fontSize: 13.5,
                  padding: "10px 14px",
                  lineHeight: 1.32,
                }}
              >
                <div>Pick a subject &amp;</div>
                <div style={{ fontWeight: 800 }}>dare your friends!</div>
              </div>
              <div className="cq-mascot-crop" style={{ width: 114, height: 106 }}>
                <QMascotImage
                  pose="proud"
                  size={384}
                  alt="Q inviting you to host a challenge"
                  style={{ filter: "drop-shadow(0 10px 16px rgba(11, 70, 68, 0.18))" }}
                />
              </div>
            </div>

            <div className="cq-nbs-card" style={{ padding: "22px 20px 20px", marginBottom: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: "#FAB008", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 4 }}>
                {examTrack} GROUP CHALLENGE
              </div>
              <h2 style={{ margin: "0 0 14px", fontSize: 22, fontWeight: 900, color: "#FFFFFF", lineHeight: 1.15 }}>
                Dare your friends in 2 taps.
              </h2>

              {/* Tap 1: Subject Pills */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
                {quickSubjects.map((s) => {
                  const on = subject === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSubject(s)}
                      style={{
                        padding: "8px 13px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit",
                        fontSize: 12.5, fontWeight: 800,
                        border: on ? "1.5px solid #FAB008" : "1px solid rgba(255,252,243,0.2)",
                        background: on ? "#FAB008" : "rgba(255,252,243,0.08)",
                        color: on ? "#0B4644" : "#FFFCF3",
                      }}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>

              {/* Compact 1-row length + mode toggle */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 16 }}>
                <div style={{ display: "flex", gap: 5 }}>
                  {[5, 10].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setQuestionCount(n)}
                      style={{
                        padding: "6px 11px", borderRadius: 10, cursor: "pointer", fontFamily: "inherit",
                        fontSize: 12, fontWeight: 800,
                        border: questionCount === n ? "1.5px solid #FAB008" : "1px solid rgba(255,252,243,0.18)",
                        background: questionCount === n ? "rgba(250,176,8,0.18)" : "transparent",
                        color: questionCount === n ? "#FAB008" : "rgba(255,252,243,0.78)",
                      }}
                    >
                      {n} Qs
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setStartMode((m) => (m === "open" ? "live" : "open"))}
                  style={{
                    padding: "6px 11px", borderRadius: 10, cursor: "pointer", fontFamily: "inherit",
                    fontSize: 11.5, fontWeight: 700, border: "1px solid rgba(255,252,243,0.2)",
                    background: "rgba(255,252,243,0.08)", color: "#FFFCF3",
                  }}
                >
                  {startMode === "open" ? "Mode: Play Anytime ▾" : "Mode: Live Waiting Room ▾"}
                </button>
              </div>

              {error && (
                <div style={{ background: "rgba(239,68,68,0.18)", border: "1px solid #FCA5A5", color: "#FECACA", padding: "9px 11px", borderRadius: 10, fontSize: 12, fontWeight: 700, marginBottom: 10 }}>
                  {error}
                </div>
              )}

              {/* Tap 2: Big Gold CTA */}
              <button
                type="button"
                disabled={creating}
                onClick={handleCreate}
                style={{
                  width: "100%", height: 52, borderRadius: 14, border: "none",
                  background: "#FAB008", color: "#0B4644", fontFamily: "inherit",
                  fontSize: 15.5, fontWeight: 900, cursor: creating ? "wait" : "pointer",
                  boxShadow: "0 12px 26px rgba(250, 176, 8, 0.3)",
                }}
              >
                {creating ? "Creating link…" : `Challenge Friends in ${subject} →`}
              </button>
            </div>

            {/* Quiet 1-Line Join Bar */}
            <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Have a code? e.g. BIO-7K4M"
                style={{
                  flex: 1, minWidth: 0, height: 42, borderRadius: 12, border: "1px solid #CBD5CE",
                  padding: "0 12px", fontSize: 13.5, fontWeight: 700, fontFamily: "inherit", color: "#0B4644", background: "#FFFFFF",
                }}
              />
              <button
                type="button"
                disabled={joinCode.trim().length < 4}
                onClick={() => { window.location.href = `/challenge/${encodeURIComponent(joinCode.trim())}`; }}
                style={{
                  height: 42, padding: "0 16px", borderRadius: 12, border: "none",
                  background: joinCode.trim().length >= 4 ? "#0B4644" : "#CBD5CE", color: "#FFFFFF",
                  fontFamily: "inherit", fontSize: 13, fontWeight: 800, cursor: joinCode.trim().length >= 4 ? "pointer" : "not-allowed",
                }}
              >
                Join
              </button>
            </div>

            {/* Quiet History Toggle */}
            <div style={{ textAlign: "center" }}>
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                style={{ border: "none", background: "none", color: "#5A6B68", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
              >
                {showHistory ? "Hide my past challenges" : "View my past challenges"}
              </button>
            </div>

            {showHistory && (
              <div style={{ marginTop: 10, display: "grid", gap: 6 }}>
                {myChallenges.length === 0 ? (
                  <div style={{ textAlign: "center", fontSize: 12.5, color: "#64748B", padding: 8 }}>No past rooms yet.</div>
                ) : (
                  myChallenges.slice(0, 6).map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => setActiveCode(c.code)}
                      style={{
                        width: "100%", textAlign: "left", padding: "10px 12px", borderRadius: 12,
                        border: "1px solid #DCE5E0", background: "#FFFFFF", cursor: "pointer", fontFamily: "inherit",
                        display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13,
                      }}
                    >
                      <strong style={{ color: "#0B4644" }}>{c.subject}</strong>
                      <span style={{ color: "#16684A", fontWeight: 800, fontSize: 12 }}>{c.code} →</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
