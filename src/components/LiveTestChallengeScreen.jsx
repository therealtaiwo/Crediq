import React, { useEffect, useMemo, useRef, useState } from "react";
import { QMascotImage, ArrowRightBoldIcon, GoldStarIcon } from "./CrediQIcons";

/**
 * LiveTestChallengeScreen — Zero-signup-wall player for:
 *   1. Tutorial Centre "Class Tests" (`crediq.com.ng/?test=CODE`)
 *   2. Student "Challenge a Friend" (`crediq.com.ng/?challenge=CODE`)
 *
 * Anti-copy: answers stay on the server until submission.
 * Attribution: automatically locks `cq_ref` when opened from a partner's Class Test.
 */
export default function LiveTestChallengeScreen({ code, mode = "test", onExitToApp }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [testData, setTestData] = useState(null);
  const [stage, setStage] = useState("intro"); // intro | playing | result
  const [studentName, setStudentName] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem("cq_user_cache_v1") || "null");
      const n = String(cached?.name || "").trim();
      if (n && !/^(guest|student|scholar)$/i.test(n)) return n.split(/\s+/)[0];
    } catch {}
    return "";
  });

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [showReview, setShowReview] = useState(false);
  const [creatingBackChallenge, setCreatingBackChallenge] = useState(false);
  const [copiedNote, setCopiedNote] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(null);
  const startTimeRef = useRef(Date.now());
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(`/api/class-test?code=${encodeURIComponent(code)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.questions?.length) {
          throw new Error(data?.error || "Could not load this test link.");
        }
        if (cancelled) return;
        setTestData(data);
        // Automatically attribute student to this tutorial centre if this is a Class Test
        if (data.partnerCode) {
          try {
            localStorage.setItem("cq_ref", String(data.partnerCode).trim().toUpperCase());
            sessionStorage.setItem("cq_ref", String(data.partnerCode).trim().toUpperCase());
          } catch {}
        }
      } catch (err) {
        if (!cancelled) setError(err?.message || "Could not open this link right now.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [code]);

  const isChallenge = (testData?.kind || mode) === "challenge";
  const questions = useMemo(() => testData?.questions || [], [testData]);
  const currentQ = questions[currentIdx] || null;
  const answeredCount = Object.keys(answers).length;

  const handleStart = (e) => {
    if (e) e.preventDefault();
    if (!studentName.trim()) return;
    startTimeRef.current = Date.now();
    autoSubmittedRef.current = false;
    setCurrentIdx(0);
    setAnswers({});
    const mins = Number(testData?.timeLimitMins) || 0;
    setSecondsLeft(mins > 0 ? mins * 60 : null);
    setStage("playing");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    if (stage !== "playing" || secondsLeft === null) return;
    if (secondsLeft <= 0) {
      if (!autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        handleSubmit();
      }
      return;
    }
    const id = setInterval(() => {
      setSecondsLeft((s) => (s !== null ? Math.max(0, s - 1) : null));
    }, 1000);
    return () => clearInterval(id);
  }, [stage, secondsLeft]);

  const handlePick = (qid, letter) => {
    setAnswers((prev) => ({ ...prev, [qid]: letter }));
  };

  const handleSubmit = async () => {
    if (submitting || !testData) return;
    setSubmitting(true);
    setError("");
    try {
      const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
      const res = await fetch("/api/class-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit",
          code: testData.code,
          studentName: studentName.trim() || "Scholar",
          answers,
          durationSec,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not submit your answers. Please try again.");
      }
      setResult(data);
      setStage("result");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err?.message || "Network error submitting answers. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleChallengeGroupBack = async () => {
    if (!result || creatingBackChallenge) return;
    setCreatingBackChallenge(true);
    setCopiedNote("");
    try {
      const res = await fetch("/api/class-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_challenge",
          creatorName: result.studentName,
          examTrack: result.examTrack,
          subject: result.subject,
          challengerScore: result.score,
          challengerTotal: result.total,
          questions: (result.review || []).map((r) => ({
            id: r.id,
            question: r.question,
            options: r.options,
            correctAnswer: r.correctAnswer,
            explanation: r.explanation,
            topic: r.topic,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) throw new Error(data?.error || "Could not create challenge link.");

      const msg = `I just scored ${result.score}/${result.total} (${result.pct}%) in ${result.examTrack} ${result.subject} on CrediQ! Think you can beat my score on these exact ${result.total} questions? Try it straight in Chrome (no download): ${data.url}`;

      if (navigator.share) {
        await navigator.share({ title: `Beat my ${result.subject} score on CrediQ`, text: msg });
        setCopiedNote("Challenge shared!");
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
        try {
          await navigator.clipboard.writeText(msg);
          setCopiedNote("WhatsApp opened & link copied!");
        } catch {
          setCopiedNote("WhatsApp opened!");
        }
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        setCopiedNote(err?.message || "Could not share right now.");
      }
    } finally {
      setCreatingBackChallenge(false);
    }
  };

  // ── LOADING / ERROR STATE ──────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="cq-page-shell" style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ textAlign: "center", padding: "32px 20px" }}>
          <div style={{ width: 92, height: 92, margin: "0 auto 12px" }}>
            <QMascotImage pose="helpful" size={256} alt="Q loading test" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
          </div>
          <div style={{ fontSize: 18, fontWeight: 800, color: "#0B4644" }}>
            Loading your {mode === "challenge" ? "challenge" : "class test"}<span className="cq-gold-dot">…</span>
          </div>
        </div>
      </div>
    );
  }

  if (error && !testData) {
    return (
      <div className="cq-page-shell" style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div className="cq-container" style={{ textAlign: "center", maxWidth: 420 }}>
          <div style={{ width: 96, height: 96, margin: "0 auto 14px" }}>
            <QMascotImage pose="supportive" size={256} alt="Q" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
          </div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: "#0B4644", marginBottom: 8 }}>
            Link unavailable<span className="cq-gold-dot">.</span>
          </h1>
          <p style={{ fontSize: 15, color: "#56645E", marginBottom: 22 }}>{error}</p>
          <button type="button" className="cq-pill-cta" onClick={onExitToApp}>
            Open CrediQ Home
          </button>
        </div>
      </div>
    );
  }

  // ── SCREEN 1: INTRO CARD (ZERO SIGNUP WALL) ────────────────────────────────
  if (stage === "intro" && testData) {
    return (
      <div className="cq-page-shell" style={{ minHeight: "100dvh", paddingBottom: 40 }}>
        <div className="cq-container" style={{ maxWidth: 460, paddingTop: 22 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
            <div style={{ fontSize: 22, fontWeight: 900, color: "#0B4644", letterSpacing: "-0.03em" }}>
              CrediQ<span className="cq-gold-dot">.</span>
            </div>
            <button
              type="button"
              onClick={onExitToApp}
              style={{
                background: "#FFFFFF",
                border: "1px solid #E4E8E3",
                borderRadius: 999,
                padding: "7px 14px",
                fontSize: 12.5,
                fontWeight: 700,
                color: "#0B4644",
                cursor: "pointer",
              }}
            >
              Open Full App
            </button>
          </div>

          <section className="cq-nbs-stage" style={{ marginBottom: 20 }}>
            <div className="cq-mascot-perch">
              <div className="cq-speech-bubble" style={{ maxWidth: 195, fontSize: 13.5 }}>
                {isChallenge
                  ? `${testData.creatorName} scored ${testData.challengerScore}/${testData.challengerTotal}. Think you can beat it?`
                  : `Set by ${testData.creatorName}. Ready when you are.`}
              </div>
              <div className="cq-mascot-crop">
                <QMascotImage
                  pose={isChallenge ? "proud" : "helpful"}
                  size={384}
                  alt="Q mascot"
                />
              </div>
            </div>

            <div className="cq-nbs-card">
              <div className="cq-nbs-eyebrow" style={{ marginBottom: 10 }}>
                <GoldStarIcon size={15} />
                <span>
                  {isChallenge
                    ? `FRIEND CHALLENGE · ${testData.examTrack}`
                    : `CLASS TEST · ${testData.examTrack}`}
                </span>
              </div>

              <h1 style={{ fontSize: 28, fontWeight: 800, color: "#FFFFFF", lineHeight: 1.15, marginBottom: 8 }}>
                {testData.title}
                <span className="cq-gold-dot">.</span>
              </h1>

              <p style={{ fontSize: 14.5, color: "rgba(255,252,243,0.84)", lineHeight: 1.45, marginBottom: testData.teacherNote ? 12 : 18 }}>
                {testData.subject}
                {testData.topicFilter && testData.topicFilter !== "All Topics" ? ` · ${testData.topicFilter}` : ""}
                {" · "}{testData.questionCount} questions
                {testData.timeLimitMins > 0 ? ` · ${testData.timeLimitMins} mins timed` : ""}
              </p>

              {testData.teacherNote && (
                <div
                  style={{
                    background: "rgba(250, 176, 8, 0.14)",
                    border: "1px solid rgba(250, 176, 8, 0.34)",
                    borderRadius: 14,
                    padding: "10px 13px",
                    fontSize: 13.5,
                    color: "#FFFCF3",
                    lineHeight: 1.4,
                    marginBottom: 16,
                  }}
                >
                  <strong style={{ color: "#FAB008" }}>Note:</strong> {testData.teacherNote}
                </div>
              )}

              <form onSubmit={handleStart}>
                <label
                  htmlFor="cq-ct-name"
                  style={{
                    display: "block",
                    fontSize: 11.5,
                    fontWeight: 800,
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    color: "#FAB008",
                    marginBottom: 7,
                  }}
                >
                  Enter your name to begin
                </label>
                <input
                  id="cq-ct-name"
                  type="text"
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="e.g. Chidi Okafor"
                  style={{
                    width: "100%",
                    height: 50,
                    borderRadius: 16,
                    border: "1.5px solid rgba(255,252,243,0.22)",
                    background: "rgba(255,252,243,0.1)",
                    color: "#FFFFFF",
                    fontSize: 16,
                    fontWeight: 700,
                    padding: "0 16px",
                    outline: "none",
                    marginBottom: 14,
                    boxSizing: "border-box",
                  }}
                />
                <button
                  type="submit"
                  className="cq-nbs-cta"
                  disabled={!studentName.trim()}
                  style={{ opacity: studentName.trim() ? 1 : 0.6 }}
                >
                  <span>
                    {isChallenge
                      ? `Beat ${testData.creatorName}’s Score`
                      : `Start ${testData.questionCount}-Question Test`}
                  </span>
                  <ArrowRightBoldIcon size={18} />
                </button>
              </form>
            </div>
          </section>

          {testData.leaderboard?.length > 0 && (
            <section className="cq-apple-card" style={{ padding: "16px 18px" }}>
              <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: "#16684A", marginBottom: 10 }}>
                Top Scores So Far ({testData.attemptsCount})
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {testData.leaderboard.map((row, idx) => (
                  <div
                    key={`${row.studentName}-${idx}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      background: "#F7F9F7",
                      borderRadius: 12,
                      padding: "9px 12px",
                      fontSize: 14,
                    }}
                  >
                    <span style={{ fontWeight: 700, color: "#0B4644" }}>
                      {idx + 1}. {row.studentName}
                    </span>
                    <span style={{ fontWeight: 800, color: "#16684A" }}>
                      {row.score}/{row.total} ({row.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    );
  }

  // ── SCREEN 2: PLAYING (CLEAN, ZERO-DISTRACTION QUESTION FLOW) ──────────────
  if (stage === "playing" && currentQ) {
    const qid = String(currentQ.id);
    const picked = answers[qid] || "";
    const isLast = currentIdx >= questions.length - 1;
    const progressPct = Math.round(((currentIdx + 1) / Math.max(1, questions.length)) * 100);

    return (
      <div className="cq-page-shell" style={{ minHeight: "100dvh", paddingBottom: 40 }}>
        <div className="cq-container" style={{ maxWidth: 560, paddingTop: 18 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 800, color: "#16684A" }}>
              {testData.examTrack} · {testData.subject}
            </span>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              {secondsLeft !== null && (
                <span
                  style={{
                    background: secondsLeft <= 60 ? "#FDECEC" : "#FDF3D7",
                    color: secondsLeft <= 60 ? "#C93B2B" : "#0B4644",
                    borderRadius: 999,
                    padding: "3px 10px",
                    fontSize: 12.5,
                    fontWeight: 800,
                  }}
                >
                  {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
                </span>
              )}
              <span style={{ fontSize: 13, fontWeight: 800, color: "#0B4644" }}>
                {currentIdx + 1} / {questions.length}
              </span>
            </div>
          </div>

          <div style={{ width: "100%", height: 7, borderRadius: 99, background: "#E3EAE5", overflow: "hidden", marginBottom: 18 }}>
            <div style={{ width: `${progressPct}%`, height: "100%", background: "#0B4644", borderRadius: 99, transition: "width 220ms ease" }} />
          </div>

          <div className="cq-apple-card" style={{ padding: "20px 18px", marginBottom: 16 }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em", color: "#56645E", marginBottom: 8 }}>
              {currentQ.topic || testData.subject}
            </div>
            <div style={{ fontSize: 16.5, fontWeight: 700, color: "#0B4644", lineHeight: 1.5, whiteSpace: "pre-line" }}>
              {currentQ.question}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}>
            {["A", "B", "C", "D"].map((letter) => {
              const txt = currentQ.options?.[letter];
              if (!txt) return null;
              const selected = picked === letter;
              return (
                <button
                  key={letter}
                  type="button"
                  onClick={() => handlePick(qid, letter)}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    background: selected ? "#EEF7F1" : "#FFFFFF",
                    border: selected ? "2px solid #16684A" : "1.5px solid #E4E8E3",
                    borderRadius: 16,
                    padding: "14px 16px",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 12,
                    cursor: "pointer",
                    color: "#0B4644",
                    fontSize: 15,
                    fontWeight: selected ? 700 : 500,
                    lineHeight: 1.4,
                    boxShadow: "var(--cq-shadow-card)",
                  }}
                >
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: "50%",
                      background: selected ? "#0B4644" : "#F3F5F2",
                      color: selected ? "#FAB008" : "#0B4644",
                      fontSize: 13,
                      fontWeight: 800,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    {letter}
                  </span>
                  <span style={{ paddingTop: 2 }}>{txt}</span>
                </button>
              );
            })}
          </div>

          {error && (
            <div style={{ color: "#C93B2B", fontSize: 13.5, fontWeight: 700, marginBottom: 12, textAlign: "center" }}>
              {error}
            </div>
          )}

          <div style={{ display: "flex", gap: 10 }}>
            {currentIdx > 0 && (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                style={{
                  height: 52,
                  padding: "0 20px",
                  borderRadius: 999,
                  border: "1.5px solid #DCE5DF",
                  background: "#FFFFFF",
                  color: "#0B4644",
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                ← Back
              </button>
            )}
            {!isLast ? (
              <button
                type="button"
                className="cq-pill-cta"
                onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                style={{ height: 52, flex: 1 }}
              >
                <span>{picked ? "Next Question" : "Skip for now"}</span>
                <ArrowRightBoldIcon size={18} />
              </button>
            ) : (
              <button
                type="button"
                className="cq-nbs-cta"
                disabled={submitting}
                onClick={handleSubmit}
                style={{ height: 52, flex: 1 }}
              >
                <span>
                  {submitting
                    ? "Marking your script…"
                    : `Submit Test (${answeredCount}/${questions.length})`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── SCREEN 3: INSTANT RESULT + HEAD-TO-HEAD / WEAK TOPICS + VIRAL LOOP ────
  if (stage === "result" && result) {
    const h2h = result.headToHead;
    const pose = result.pct >= 70 || h2h?.beatChallenger ? "celebration" : result.pct >= 50 ? "proud" : "supportive";
    const headline = h2h
      ? h2h.beatChallenger
        ? `You beat ${h2h.challengerName}!`
        : h2h.tied
        ? `Dead heat with ${h2h.challengerName}!`
        : `${h2h.challengerName} took this round.`
      : `Submitted to ${testData?.creatorName || "your class"} ✓`;

    return (
      <div className="cq-page-shell" style={{ minHeight: "100dvh", paddingBottom: 48 }}>
        <div className="cq-container" style={{ maxWidth: 520, paddingTop: 20 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
            <div style={{ fontSize: 22, fontWeight: 900, color: "#0B4644", letterSpacing: "-0.03em" }}>
              CrediQ<span className="cq-gold-dot">.</span>
            </div>
            <span style={{ fontSize: 12.5, fontWeight: 800, color: "#16684A" }}>
              {result.examTrack} · {result.subject}
            </span>
          </div>

          <section className="cq-nbs-stage" style={{ marginBottom: 18 }}>
            <div className="cq-mascot-perch">
              <div className="cq-speech-bubble" style={{ maxWidth: 190, fontSize: 13.5 }}>
                {result.pct >= 70
                  ? "Sharp run! Challenge your group next."
                  : "Good run — fix the missed topics below."}
              </div>
              <div className="cq-mascot-crop">
                <QMascotImage pose={pose} size={384} alt="Q reacting to score" />
              </div>
            </div>

            <div className="cq-nbs-card">
              <div className="cq-nbs-eyebrow" style={{ marginBottom: 8 }}>
                <GoldStarIcon size={15} />
                <span>{headline}</span>
              </div>

              <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 14 }}>
                <span style={{ fontSize: 52, fontWeight: 900, color: "#FAB008", lineHeight: 1, letterSpacing: "-0.03em" }}>
                  {result.score}/{result.total}
                </span>
                <span style={{ fontSize: 22, fontWeight: 800, color: "rgba(255,252,243,0.78)" }}>
                  ({result.pct}%)
                </span>
              </div>

              {h2h && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 10,
                    background: "rgba(255,252,243,0.08)",
                    borderRadius: 16,
                    padding: "12px 14px",
                    marginBottom: 16,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 11, color: "rgba(255,252,243,0.7)", fontWeight: 700 }}>YOU ({result.studentName})</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: "#FAB008" }}>{result.score}/{result.total}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: "rgba(255,252,243,0.7)", fontWeight: 700 }}>{h2h.challengerName.toUpperCase()}</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: "#FFFFFF" }}>{h2h.challengerScore}/{h2h.challengerTotal}</div>
                  </div>
                </div>
              )}

              {result.wrongTopics?.length > 0 && (
                <div style={{ fontSize: 13.5, color: "rgba(255,252,243,0.88)", marginBottom: 16, lineHeight: 1.45 }}>
                  <strong style={{ color: "#FAB008" }}>Topics to tighten:</strong>{" "}
                  {result.wrongTopics.slice(0, 3).join(" · ")}
                </div>
              )}

              <button
                type="button"
                className="cq-nbs-cta"
                disabled={creatingBackChallenge}
                onClick={handleChallengeGroupBack}
                style={{ marginBottom: 10 }}
              >
                <span>
                  {creatingBackChallenge
                    ? "Building your challenge link…"
                    : "Challenge a Friend on WhatsApp →"}
                </span>
              </button>

              {copiedNote && (
                <div style={{ textAlign: "center", fontSize: 12.5, fontWeight: 700, color: "#FAB008", marginBottom: 8 }}>
                  {copiedNote}
                </div>
              )}

              <button
                type="button"
                onClick={onExitToApp}
                style={{
                  width: "100%",
                  height: 46,
                  borderRadius: 999,
                  border: "1px solid rgba(255,252,243,0.22)",
                  background: "rgba(255,252,243,0.08)",
                  color: "#FFFFFF",
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Track My Projected {result.examTrack === "JAMB" ? "/400" : "/16"} Score on CrediQ →
              </button>
            </div>
          </section>

          {result.leaderboard?.length > 0 && (
            <section className="cq-apple-card" style={{ padding: "16px 18px", marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: "#16684A", marginBottom: 10 }}>
                {isChallenge ? "Challenge Leaderboard" : "Class Leaderboard"}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {result.leaderboard.map((row, idx) => (
                  <div
                    key={`${row.studentName}-${idx}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      background: row.studentName === result.studentName ? "#EEF7F1" : "#F7F9F7",
                      borderRadius: 12,
                      padding: "9px 12px",
                      fontSize: 14,
                    }}
                  >
                    <span style={{ fontWeight: 700, color: "#0B4644" }}>
                      {idx + 1}. {row.studentName}
                    </span>
                    <span style={{ fontWeight: 800, color: "#16684A" }}>
                      {row.score}/{row.total} ({row.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {result.showReview !== false ? (
            <>
              <button
                type="button"
                className="cq-pill-cta"
                onClick={() => setShowReview((v) => !v)}
                style={{ height: 50, marginBottom: 14 }}
              >
                {showReview ? "Hide Answer Review ▲" : `Review All ${result.total} Answers & Explanations ▼`}
              </button>

              {showReview && (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {(result.review || []).map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="cq-apple-card"
                      style={{
                        padding: "16px 16px",
                        borderLeft: `4px solid ${item.correct ? "#16684A" : "#C93B2B"}`,
                      }}
                    >
                      <div style={{ fontSize: 12, fontWeight: 800, color: item.correct ? "#16684A" : "#C93B2B", marginBottom: 4 }}>
                        Q{idx + 1} · {item.correct ? "Correct ✓" : `Missed (Picked ${item.picked || "None"} · Answer ${item.correctAnswer})`}
                      </div>
                      <div style={{ fontSize: 14.5, fontWeight: 700, color: "#0B4644", marginBottom: 8, lineHeight: 1.45 }}>
                        {item.question}
                      </div>
                      <div style={{ fontSize: 13.5, color: "#56645E", background: "#F7F9F7", borderRadius: 12, padding: "10px 12px", lineHeight: 1.45 }}>
                        <strong style={{ color: "#0B4644" }}>Why {item.correctAnswer}:</strong> {item.explanation}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="cq-apple-card" style={{ padding: "14px 16px", textAlign: "center", fontSize: 13.5, fontWeight: 600, color: "#56645E" }}>
              Your score has been sent to {testData?.creatorName || "your teacher"}. Answer review will be discussed in class.
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
}
