import React, { useState, useEffect, useCallback } from "react";
import { supabase } from "../config/supabase";

const JAMB_SUBJECTS = [
  "Use of English", "Biology", "Chemistry", "Physics", "Mathematics",
  "Government", "Literature in English", "Economics", "CRS", "Accounting", "Commerce", "Geography",
];
const JUPEB_SUBJECTS = [
  "Biology", "Chemistry", "Physics", "Mathematics",
  "Government", "Literature in English", "Economics", "Accounting", "Business Studies", "CRS",
];

export default function ChallengesHubModal({ user, onClose, onRequireAuth }) {
  const [tab, setTab] = useState("host"); // host | join | history
  const [examTrack, setExamTrack] = useState(user?.examTrack === "JUPEB" ? "JUPEB" : "JAMB");
  const subjects = examTrack === "JUPEB" ? JUPEB_SUBJECTS : JAMB_SUBJECTS;
  const [subject, setSubject] = useState(subjects[0]);
  const [questionCount, setQuestionCount] = useState(10);
  const [startMode, setStartMode] = useState("live"); // live | open
  const [leaderboardPublic, setLeaderboardPublic] = useState(true);
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  // Active Host Room state
  const [activeCode, setActiveCode] = useState("");
  const [roomData, setRoomData] = useState(null);
  const [copied, setCopied] = useState(false);
  const [ctrlBusy, setCtrlBusy] = useState(false);

  // Join by code state
  const [joinCode, setJoinCode] = useState("");

  // Host history state
  const [myChallenges, setMyChallenges] = useState([]);
  const [loadingHist, setLoadingHist] = useState(false);

  useEffect(() => {
    const list = examTrack === "JUPEB" ? JUPEB_SUBJECTS : JAMB_SUBJECTS;
    if (!list.includes(subject)) setSubject(list[0]);
  }, [examTrack, subject]);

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
      if (res.ok && data?.ok) {
        setRoomData(data);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!activeCode) return;
    loadRoom(activeCode);
    const id = setInterval(() => loadRoom(activeCode), 3000);
    return () => clearInterval(id);
  }, [activeCode, loadRoom]);

  const loadHistory = useCallback(async () => {
    setLoadingHist(true);
    try {
      const tok = await getToken();
      if (!tok) { setMyChallenges([]); setLoadingHist(false); return; }
      const res = await fetch("/api/challenges?mine=1", {
        headers: { Authorization: `Bearer ${tok}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data?.challenges)) setMyChallenges(data.challenges);
    } catch {}
    setLoadingHist(false);
  }, []);

  useEffect(() => {
    if (tab === "history") loadHistory();
  }, [tab, loadHistory]);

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
          title: title.trim() || `${examTrack} ${subject} Challenge`,
          questionCount,
          startMode,
          leaderboardPublic,
          allowLateJoin: true,
          hostName: user?.name || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.code) {
        setError(data?.error || "Could not create challenge. Please try another subject.");
        setCreating(false);
        return;
      }
      setActiveCode(data.code);
    } catch {
      setError("Network error while creating challenge.");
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
  const inviteText = activeCode && roomData?.challenge
    ? `Quick ${roomData.challenge.examTrack} ${roomData.challenge.subject} challenge! Let's see how many of us can get these ${roomData.challenge.questionCount} questions right.\n\nJoin with just a nickname here:\n${shareUrl}`
    : "";

  const handleCopyInvite = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(inviteText || shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {}
  };

  const ch = roomData?.challenge;
  const analytics = roomData?.hostAnalytics;
  const lb = roomData?.leaderboard || [];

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
          maxWidth: 480,
          background: "#FFFCF3",
          borderRadius: "28px 28px 0 0",
          padding: "20px 18px 28px",
          maxHeight: "92dvh",
          overflowY: "auto",
          position: "relative",
          color: "#0B4644",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: "#16684A", letterSpacing: "0.08em", textTransform: "uppercase" }}>
              CREDIQ CHALLENGES
            </div>
            <h2 style={{ margin: 0, fontSize: 21, fontWeight: 900, letterSpacing: "-0.02em" }}>
              {activeCode ? "Host Control Room" : "Study & Compete Together"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: 34, height: 34, borderRadius: "50%", background: "#FFFFFF",
              border: "1px solid #DCE5E0", color: "#0B4644", fontWeight: 800, cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>

        {/* LIVE HOST CONTROL ROOM VIEW */}
        {activeCode ? (
          <div>
            <div style={{ background: "#0B4644", color: "#FFFCF3", borderRadius: 20, padding: "18px 18px", marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: "#FAB008", letterSpacing: "0.07em", textTransform: "uppercase" }}>
                  {ch ? `${ch.examTrack} · ${ch.subject} · ${ch.status.toUpperCase()}` : "LOADING ROOM…"}
                </span>
                <span style={{ fontSize: 12, fontWeight: 900, background: "rgba(250,176,8,0.18)", color: "#FAB008", padding: "3px 10px", borderRadius: 999 }}>
                  {activeCode}
                </span>
              </div>
              <div style={{ fontSize: 19, fontWeight: 800, marginBottom: 12 }}>
                {ch?.title || "Group Challenge"}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(inviteText || shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    height: 44, borderRadius: 12, background: "#FAB008", color: "#0B4644",
                    fontWeight: 900, fontSize: 13.5, textDecoration: "none",
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}
                >
                  Share on WhatsApp →
                </a>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  style={{
                    height: 44, borderRadius: 12, border: "1px solid rgba(255,252,243,0.28)",
                    background: "rgba(255,252,243,0.10)", color: "#FFFCF3",
                    fontWeight: 800, fontSize: 13.5, cursor: "pointer", fontFamily: "inherit",
                  }}
                >
                  {copied ? "✓ Invite Copied" : "Copy Invite Link"}
                </button>
              </div>
            </div>

            {/* Live Stats & Waiting Room */}
            <div style={{ background: "#FFFFFF", border: "1px solid #E1E8E4", borderRadius: 18, padding: "16px", marginBottom: 14 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 12, textAlign: "center" }}>
                <div style={{ background: "#FAFBF9", borderRadius: 12, padding: 10 }}>
                  <div style={{ fontSize: 20, fontWeight: 900 }}>{analytics?.totalJoined ?? ch?.participantCount ?? 0}</div>
                  <div style={{ fontSize: 11, color: "#5A6B68", fontWeight: 700 }}>Joined</div>
                </div>
                <div style={{ background: "#FAFBF9", borderRadius: 12, padding: 10 }}>
                  <div style={{ fontSize: 20, fontWeight: 900 }}>{analytics?.totalSubmitted ?? 0}</div>
                  <div style={{ fontSize: 11, color: "#5A6B68", fontWeight: 700 }}>Finished</div>
                </div>
                <div style={{ background: "#FAFBF9", borderRadius: 12, padding: 10 }}>
                  <div style={{ fontSize: 20, fontWeight: 900, color: "#16684A" }}>{analytics?.averageAccuracyPct ?? 0}%</div>
                  <div style={{ fontSize: 11, color: "#5A6B68", fontWeight: 700 }}>Group Avg</div>
                </div>
              </div>

              {ch?.status === "waiting" && (
                <button
                  type="button"
                  disabled={ctrlBusy}
                  onClick={() => handleHostCmd("start")}
                  style={{
                    width: "100%", height: 50, borderRadius: 14, border: "none",
                    background: "#16684A", color: "#FFFFFF", fontFamily: "inherit",
                    fontSize: 15, fontWeight: 900, cursor: "pointer", marginBottom: 10,
                  }}
                >
                  {ctrlBusy ? "Starting…" : "Start Challenge for Everyone Now →"}
                </button>
              )}

              {ch?.status === "live" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                  <a
                    href={shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      height: 42, borderRadius: 12, background: "#0B4644", color: "#FAB008",
                      fontWeight: 800, fontSize: 13, textDecoration: "none",
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}
                  >
                    Play Challenge Too →
                  </a>
                  <button
                    type="button"
                    disabled={ctrlBusy}
                    onClick={() => handleHostCmd("end")}
                    style={{
                      height: 42, borderRadius: 12, border: "1px solid #FECACA", background: "#FEF2F2",
                      color: "#B91C1C", fontWeight: 800, fontSize: 13, cursor: "pointer", fontFamily: "inherit",
                    }}
                  >
                    End Challenge
                  </button>
                </div>
              )}

              {/* Waiting names */}
              {Array.isArray(ch?.waitingNames) && ch.waitingNames.length > 0 && (
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 800, color: "#5A6B68", marginBottom: 6 }}>
                    IN ROOM ({ch.waitingNames.length})
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {ch.waitingNames.map((w, idx) => (
                      <span
                        key={idx}
                        style={{
                          padding: "5px 10px", borderRadius: 999, fontSize: 12, fontWeight: 700,
                          background: w.status === "submitted" ? "#ECF8F1" : "#F3F6F4",
                          color: w.status === "submitted" ? "#16684A" : "#0B4644",
                        }}
                      >
                        {w.nickname}{w.status === "submitted" ? " ✓" : ""}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Host Leaderboard & Hardest Questions */}
            {lb.length > 0 && (
              <div style={{ background: "#FFFFFF", border: "1px solid #E1E8E4", borderRadius: 18, padding: "16px", marginBottom: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: "#5A6B68", textTransform: "uppercase", marginBottom: 10 }}>
                  Live Results Leaderboard
                </div>
                {lb.map((r) => (
                  <div key={r.rank} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #F1F5F2", fontSize: 13.5 }}>
                    <strong>#{r.rank} {r.nickname}</strong>
                    <span><strong>{r.score}/{r.total}</strong> ({r.accuracyPct}% · {r.elapsedSeconds}s)</span>
                  </div>
                ))}
              </div>
            )}

            {analytics?.hardestQuestions?.length > 0 && (
              <div style={{ background: "#FFFFFF", border: "1px solid #E1E8E4", borderRadius: 18, padding: "16px", marginBottom: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: "#B91C1C", textTransform: "uppercase", marginBottom: 8 }}>
                  Most Missed Questions
                </div>
                {analytics.hardestQuestions.map((hq) => (
                  <div key={hq.index} style={{ fontSize: 12.5, padding: "6px 0", borderBottom: "1px solid #F1F5F2" }}>
                    <strong>Q{hq.index} ({hq.topic})</strong> — missed by {hq.missedBy}: {hq.question}…
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => { setActiveCode(""); setRoomData(null); }}
              style={{
                width: "100%", height: 42, borderRadius: 12, border: "1px solid #CBD5CE",
                background: "#FFFFFF", color: "#0B4644", fontWeight: 800, fontSize: 13, cursor: "pointer", fontFamily: "inherit",
              }}
            >
              ← Back to Challenges
            </button>
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4, background: "#EBF1ED", padding: 4, borderRadius: 14, marginBottom: 16 }}>
              {[
                { id: "host", label: "Host" },
                { id: "join", label: "Join Code" },
                { id: "history", label: "My Rooms" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { setTab(t.id); setError(""); }}
                  style={{
                    border: "none", borderRadius: 10, padding: "9px 6px", cursor: "pointer",
                    background: tab === t.id ? "#0B4644" : "transparent",
                    color: tab === t.id ? "#FAB008" : "#0B4644",
                    fontFamily: "inherit", fontSize: 13, fontWeight: 800,
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === "host" && (
              <div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
                  {["JAMB", "JUPEB"].map((tr) => (
                    <button
                      key={tr}
                      type="button"
                      onClick={() => setExamTrack(tr)}
                      style={{
                        height: 42, borderRadius: 12, fontFamily: "inherit", fontSize: 13.5, fontWeight: 800, cursor: "pointer",
                        border: examTrack === tr ? "2px solid #0B4644" : "1px solid #CBD5CE",
                        background: examTrack === tr ? "#0B4644" : "#FFFFFF",
                        color: examTrack === tr ? "#FAB008" : "#0B4644",
                      }}
                    >
                      {tr} 2027
                    </button>
                  ))}
                </div>

                <label style={{ display: "block", fontSize: 12.5, fontWeight: 800, marginBottom: 5 }}>Subject</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  style={{
                    width: "100%", height: 46, borderRadius: 12, border: "1px solid #CBD5CE",
                    padding: "0 12px", fontSize: 14, fontFamily: "inherit", color: "#0B4644", background: "#FFFFFF", marginBottom: 12,
                  }}
                >
                  {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>

                <label style={{ display: "block", fontSize: 12.5, fontWeight: 800, marginBottom: 5 }}>
                  Challenge Title <span style={{ color: "#64748B", fontWeight: 500 }}>(optional)</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={`e.g. ${examTrack} ${subject} Night Drill`}
                  maxLength={70}
                  style={{
                    width: "100%", boxSizing: "border-box", height: 44, borderRadius: 12, border: "1px solid #CBD5CE",
                    padding: "0 12px", fontSize: 14, fontFamily: "inherit", color: "#0B4644", background: "#FFFFFF", marginBottom: 12,
                  }}
                />

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 5 }}>Questions</div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
                      {[5, 10, 15].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setQuestionCount(n)}
                          style={{
                            height: 38, borderRadius: 10, fontFamily: "inherit", fontSize: 13, fontWeight: 800, cursor: "pointer",
                            border: questionCount === n ? "2px solid #0B4644" : "1px solid #CBD5CE",
                            background: questionCount === n ? "#FFF9E6" : "#FFFFFF", color: "#0B4644",
                          }}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 5 }}>Start Mode</div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                      {[
                        { id: "live", label: "Live Room" },
                        { id: "open", label: "Open Link" },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setStartMode(m.id)}
                          style={{
                            height: 38, borderRadius: 10, fontFamily: "inherit", fontSize: 12, fontWeight: 800, cursor: "pointer",
                            border: startMode === m.id ? "2px solid #0B4644" : "1px solid #CBD5CE",
                            background: startMode === m.id ? "#FFF9E6" : "#FFFFFF", color: "#0B4644",
                          }}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, marginBottom: 14, cursor: "pointer" }}>
                  <input type="checkbox" checked={leaderboardPublic} onChange={(e) => setLeaderboardPublic(e.target.checked)} />
                  <span>Show public leaderboard to all participants</span>
                </label>

                {error && (
                  <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#B91C1C", padding: "10px 12px", borderRadius: 12, fontSize: 12.5, fontWeight: 700, marginBottom: 10 }}>
                    {error}
                  </div>
                )}

                <button
                  type="button"
                  disabled={creating}
                  onClick={handleCreate}
                  style={{
                    width: "100%", height: 52, borderRadius: 14, border: "none",
                    background: "#FAB008", color: "#0B4644", fontFamily: "inherit",
                    fontSize: 15.5, fontWeight: 900, cursor: creating ? "wait" : "pointer",
                  }}
                >
                  {creating ? "Creating Challenge Room…" : "Create Challenge & Get Invite Link →"}
                </button>
              </div>
            )}

            {tab === "join" && (
              <div>
                <p style={{ margin: "0 0 12px", fontSize: 13.5, color: "#56645E" }}>
                  Got a challenge code from WhatsApp or Telegram? Enter it below to join immediately.
                </p>
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="e.g. BIO-7K4M9Q"
                  style={{
                    width: "100%", boxSizing: "border-box", height: 48, borderRadius: 12, border: "1.5px solid #CBD5CE",
                    padding: "0 14px", fontSize: 16, fontWeight: 800, letterSpacing: "0.06em", fontFamily: "inherit", color: "#0B4644", marginBottom: 12,
                  }}
                />
                <button
                  type="button"
                  disabled={joinCode.trim().length < 4}
                  onClick={() => {
                    window.location.href = `/challenge/${encodeURIComponent(joinCode.trim())}`;
                  }}
                  style={{
                    width: "100%", height: 50, borderRadius: 14, border: "none",
                    background: joinCode.trim().length >= 4 ? "#0B4644" : "#B8C4BE", color: "#FFFFFF",
                    fontFamily: "inherit", fontSize: 15, fontWeight: 800, cursor: joinCode.trim().length >= 4 ? "pointer" : "not-allowed",
                  }}
                >
                  Join Challenge Room →
                </button>
              </div>
            )}

            {tab === "history" && (
              <div>
                {loadingHist ? (
                  <div style={{ textAlign: "center", padding: 24, fontSize: 13.5, color: "#56645E" }}>Loading your hosted rooms…</div>
                ) : myChallenges.length === 0 ? (
                  <div style={{ textAlign: "center", padding: 24, fontSize: 13.5, color: "#56645E" }}>
                    You haven&apos;t hosted a challenge yet. Tap <strong>Host</strong> to create your first group quiz!
                  </div>
                ) : (
                  <div style={{ display: "grid", gap: 8 }}>
                    {myChallenges.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => setActiveCode(c.code)}
                        style={{
                          width: "100%", textAlign: "left", padding: "12px 14px", borderRadius: 14,
                          border: "1px solid #DCE5E0", background: "#FFFFFF", cursor: "pointer", fontFamily: "inherit",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 800, color: "#16684A", marginBottom: 3 }}>
                          <span>{c.exam_track} · {c.subject}</span>
                          <span>{c.code} · {String(c.status || "").toUpperCase()}</span>
                        </div>
                        <div style={{ fontSize: 14.5, fontWeight: 800, color: "#0B4644" }}>{c.title}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
