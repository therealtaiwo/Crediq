import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  ChecklistPillIcon,
  ArrowRightBoldIcon,
  SubjectIconBadge,
  QMascotImage,
  QScreenCoach,
  TestModeBrandIcon,
} from "./CrediQIcons";
import { getCurriculumForSubject } from "../data/studyCurriculum";
import { getFreshPracticeQuestions } from "../data/freshPracticeBank";
import { getDaysUntilExam } from "../config/examConfig";
import { filterHistoryForTrack } from "../services/supabaseBridge";
import { ExamDeskBriefLoader } from "./MotionPrimitives";

// ─── FOUR STUDENT-FACING MODES (Natural Student Copy, Gamified Score Impact) ─
const TEST_MODES = [
  {
    id: "guided",
    title: "Guided Practice",
    badge: "Learn as you go",
    impact: "Topic Mastery",
    desc: "Practise questions with step-by-step hints and clear explanations whenever you need help.",
    defaultCount: 15,
    defaultTimed: false,
  },
  {
    id: "test",
    title: "Standard Test",
    badge: "30 Questions",
    impact: "+Score Boost",
    desc: "Check what you know on your own in a focused 30-question timed test.",
    defaultCount: 30,
    defaultTimed: true,
    defaultTimeMins: 25,
  },
  {
    id: "mock",
    title: "Exam Mock",
    badge: "Full Exam Timing",
    impact: "Max Score Weight",
    desc: "Experience real exam-day timing and structure, then watch your projected score update live.",
    defaultCount: 50,
    defaultTimed: true,
  },
  {
    id: "custom",
    title: "Custom Practice",
    badge: "Your Rules",
    impact: "Targeted Fix",
    desc: "Pick a specific topic, choose how many questions you want, and set your own timer.",
    defaultCount: 20,
    defaultTimed: true,
    defaultTimeMins: 25,
  },
];

function extractQuestionsForSubject(QB, subject) {
  if (!QB || !QB[subject]) return [];
  const all = Object.values(QB[subject]).flat();
  return all.filter((q) => !(q.hasDiagram === true && !q.diagramUrl));
}

export default function TestsScreen({
  user,
  history = [],
  QB = {},
  onStartExam,
  onStartGuidedPractice,
  onStartDrill,
  onOpenTheory,
  onRetryLoad,
  onSwitchTrack,
}) {
  const activeTrack = user?.examTrack || "JAMB";
  const configuredTracks = user?.examTracks || [activeTrack];
  const trackSubjects = useMemo(() => {
    const byTrack = user?.subjectsByTrack?.[activeTrack];
    if (Array.isArray(byTrack) && byTrack.length > 0) return byTrack;
    if (Array.isArray(user?.subjects) && user.subjects.length > 0) return user.subjects;
    return activeTrack === "JAMB"
      ? ["Use of English", "Physics", "Chemistry", "Biology"]
      : ["Physics", "Chemistry", "Biology"];
  }, [user, activeTrack]);

  const [selectedMode, setSelectedMode] = useState("guided");
  const [paperFormat, setPaperFormat] = useState("objective");
  const [selectedSubject, setSelectedSubject] = useState(
    () => trackSubjects[0] || "Physics"
  );
  const [selectedTopic, setSelectedTopic] = useState("all");
  const [topicPickerOpen, setTopicPickerOpen] = useState(false);
  const [customCount, setCustomCount] = useState(20);
  const [customTimeMins, setCustomTimeMins] = useState(25);
  const [theoryCount, setTheoryCount] = useState(2);
  const [theoryYear, setTheoryYear] = useState("all");
  const [preparingHall, setPreparingHall] = useState(null);
  const launchTimerRef = useRef(null);
  const [mockScope, setMockScope] = useState(
    activeTrack === "JAMB" ? "full_utme" : "single_subject"
  );

  useEffect(() => {
    return () => {
      if (launchTimerRef.current) clearTimeout(launchTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!trackSubjects.includes(selectedSubject)) {
      setSelectedSubject(trackSubjects[0] || "Physics");
      setSelectedTopic("all");
    }
    if (activeTrack === "JAMB") {
      setPaperFormat("objective");
      setMockScope("full_utme");
    } else {
      setMockScope("single_subject");
    }
  }, [activeTrack, trackSubjects, selectedSubject]);

  const subjectCourses = useMemo(
    () => getCurriculumForSubject(activeTrack, selectedSubject),
    [activeTrack, selectedSubject]
  );

  // Per-subject live mastery % for Gamified Subject Bento Tiles inside Tests
  const testSubjectAccMap = useMemo(() => {
    const trackHist = filterHistoryForTrack(history, activeTrack).filter(
      (h) => h.subject && h.mode !== "Theory"
    );
    const map = {};
    for (const sub of trackSubjects) {
      const subSess = trackHist.filter((h) => h.subject === sub);
      if (subSess.length > 0) {
        const recent = subSess.slice(-6);
        const avg = Math.round(
          recent.reduce((sum, s) => sum + (Number(s.pct) || 0), 0) / recent.length
        );
        map[sub] = { accuracy: avg, sessions: subSess.length };
      }
    }
    return map;
  }, [history, activeTrack, trackSubjects]);

  const qbHasData = Object.keys(QB).length > 0;

  const buildQuestionSet = (subjectName, count, topicFilter = "all", { includeFreshPractice = false } = {}) => {
    let pool = extractQuestionsForSubject(QB, subjectName);
    if (includeFreshPractice) {
      const fresh = getFreshPracticeQuestions(subjectName);
      if (fresh.length > 0) {
        pool = [...fresh, ...pool];
      }
    }
    if (topicFilter && topicFilter !== "all") {
      const kw = topicFilter.toLowerCase().split(/\s+/)[0];
      const filtered = pool.filter(
        (q) =>
          (q.topic || "").toLowerCase().includes(kw) ||
          (q.question || "").toLowerCase().includes(kw)
      );
      if (filtered.length >= Math.min(5, count)) {
        pool = filtered;
      }
    }
    const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
    // Match real JAMB UTME Use of English blueprint (~17% / 10 of 60 questions from Prescribed Text: Wounds to Wings)
    if (subjectName === "Use of English" && (!topicFilter || topicFilter === "all")) {
      const isNovel = (q) => /prescribed text|wounds to wings/i.test(q.topic || "");
      const novelQs = shuffle(pool.filter(isNovel));
      const otherQs = shuffle(pool.filter((q) => !isNovel(q)));
      const novelQuota = Math.min(novelQs.length, Math.max(2, Math.round(count * (10 / 60))));
      const mixed = shuffle([
        ...novelQs.slice(0, novelQuota),
        ...otherQs.slice(0, Math.max(0, count - novelQuota)),
      ]);
      return mixed.slice(0, count).map((q) => ({ ...q, subject: subjectName }));
    }
    const shuffled = shuffle(pool);
    return shuffled.slice(0, count).map((q) => ({ ...q, subject: subjectName }));
  };

  const runLaunchNow = () => {
    if (activeTrack === "JUPEB" && paperFormat === "theory" && onOpenTheory) {
      onOpenTheory({
        subject: selectedSubject,
        sessionSize: theoryCount,
        year: theoryYear,
      });
      return;
    }

    if (!qbHasData) {
      if (onRetryLoad) onRetryLoad();
      return;
    }

    if (selectedMode === "guided") {
      if (onStartGuidedPractice) {
        onStartGuidedPractice({
          subject: selectedSubject,
          topic: selectedTopic !== "all" ? selectedTopic : null,
          examTrack: activeTrack,
        });
      }
      return;
    }

    if (selectedMode === "test") {
      const qs = buildQuestionSet(selectedSubject, 30, "all", { includeFreshPractice: true });
      if (!qs.length) {
        if (onRetryLoad) onRetryLoad();
        return;
      }
      onStartExam({
        questions: qs,
        subject: selectedSubject,
        year: "all",
        mode: "quick",
        modeLabel: "Standard Test (30 Qs)",
        timeLimit: activeTrack === "JAMB" ? 25 : 30,
        calculatorMode: "scientific",
        startTime: Date.now(),
      });
      return;
    }

    if (selectedMode === "mock") {
      if (activeTrack === "JAMB" && mockScope === "full_utme") {
        const orderedSubs = [
          "Use of English",
          ...trackSubjects.filter((s) => s !== "Use of English"),
        ].slice(0, 4);
        let combined = [];
        for (const sub of orderedSubs) {
          const targetCnt = sub === "Use of English" ? 60 : 40;
          combined = combined.concat(buildQuestionSet(sub, targetCnt));
        }
        if (!combined.length) {
          combined = buildQuestionSet(selectedSubject, 50);
        }
        onStartExam({
          questions: combined,
          subject: orderedSubs[0] || selectedSubject,
          year: "2026 UTME",
          mode: "full",
          modeLabel: "2026 UTME Full Mock",
          timeLimit: 120,
          calculatorMode: "basic",
          startTime: Date.now(),
        });
      } else {
        const targetCnt =
          activeTrack === "JAMB"
            ? selectedSubject === "Use of English"
              ? 60
              : 40
            : 50;
        const qs = buildQuestionSet(selectedSubject, targetCnt);
        if (!qs.length) return;
        onStartExam({
          questions: qs,
          subject: selectedSubject,
          year: "all",
          mode: "full",
          modeLabel: `${activeTrack} Mock`,
          timeLimit: activeTrack === "JAMB" ? 40 : 60,
          calculatorMode: "basic",
          startTime: Date.now(),
        });
      }
      return;
    }

    if (selectedMode === "custom") {
      const qs = buildQuestionSet(selectedSubject, customCount, selectedTopic, { includeFreshPractice: true });
      if (!qs.length) return;
      const mins = customTimeMins > 0 ? customTimeMins : 180;
      onStartExam({
        questions: qs,
        subject: selectedSubject,
        year: "all",
        mode: "custom",
        modeLabel:
          customTimeMins > 0
            ? `Custom (${customCount} Qs · ${customTimeMins}m)`
            : `Custom (${customCount} Qs · Untimed)`,
        timeLimit: mins,
        calculatorMode: "scientific",
        startTime: Date.now(),
      });
    }
  };

  const activeModeObj = TEST_MODES.find((m) => m.id === selectedMode) || TEST_MODES[0];

  const handleLaunchMode = () => {
    if (!qbHasData && !(activeTrack === "JUPEB" && paperFormat === "theory")) {
      if (onRetryLoad) onRetryLoad();
      return;
    }

    let briefMeta = {
      subject: selectedSubject,
      modeTitle: activeModeObj.title,
      questionCountLabel: "30",
      timeLabel: activeTrack === "JAMB" ? "25m" : "30m",
      paceLabel: activeTrack === "JAMB" ? "40s / Q" : "60s / Q",
    };

    if (paperFormat === "theory") {
      briefMeta = {
        subject: selectedSubject,
        modeTitle: theoryCount === 4 ? "Full Theory Paper" : "Quick Theory Paper",
        questionCountLabel: `${theoryCount} Written`,
        timeLabel: theoryCount === 4 ? "40m" : "20m",
        paceLabel: "Rubric Mark",
      };
    } else if (selectedMode === "guided") {
      briefMeta = {
        subject: selectedSubject,
        modeTitle: "Guided Practice",
        questionCountLabel: "15",
        timeLabel: "Untimed",
        paceLabel: "With Hints",
      };
    } else if (selectedMode === "mock") {
      const isFullUtme = activeTrack === "JAMB" && mockScope === "full_utme";
      briefMeta = {
        subject: isFullUtme ? "2026 UTME Full Mock" : selectedSubject,
        modeTitle: isFullUtme ? "4 Subjects Combined" : `${activeTrack} Exam Mock`,
        questionCountLabel: isFullUtme ? "180" : activeTrack === "JAMB" ? (selectedSubject === "Use of English" ? "60" : "40") : "50",
        timeLabel: isFullUtme ? "120m" : activeTrack === "JAMB" ? "40m" : "60m",
        paceLabel: activeTrack === "JAMB" ? "40s / Q" : "60s / Q",
      };
    } else if (selectedMode === "custom") {
      briefMeta = {
        subject: selectedSubject,
        modeTitle: selectedTopic === "all" ? "Custom Practice" : selectedTopic,
        questionCountLabel: String(customCount),
        timeLabel: customTimeMins > 0 ? `${customTimeMins}m` : "Untimed",
        paceLabel: customTimeMins > 0 ? `${Math.round((customTimeMins * 60) / customCount)}s / Q` : "Your Pace",
      };
    }

    setPreparingHall(briefMeta);
    window.scrollTo({ top: 0, behavior: "instant" });
    if (launchTimerRef.current) clearTimeout(launchTimerRef.current);
    launchTimerRef.current = setTimeout(() => {
      launchTimerRef.current = null;
      setPreparingHall(null);
      runLaunchNow();
    }, 2900);
  };

  const handleImmediateBriefStart = () => {
    if (launchTimerRef.current) {
      clearTimeout(launchTimerRef.current);
      launchTimerRef.current = null;
    }
    setPreparingHall(null);
    runLaunchNow();
  };

  if (preparingHall) {
    const trackDaysLeft = getDaysUntilExam(activeTrack);
    const isDual = configuredTracks.length > 1 || user?.preparationMode === "BOTH";
    const dailyMins = isDual
      ? trackDaysLeft < 100
        ? 55
        : 45
      : activeTrack === "JUPEB"
      ? trackDaysLeft < 110
        ? 50
        : trackDaysLeft < 180
        ? 40
        : 35
      : trackDaysLeft < 90
      ? 45
      : 30;

    return (
      <ExamDeskBriefLoader
        learnerName={user?.name || ""}
        examTrack={activeTrack}
        paperFormat={paperFormat}
        daysLeft={trackDaysLeft}
        dailyMins={dailyMins}
        subject={preparingHall.subject}
        modeTitle={preparingHall.modeTitle}
        questionCountLabel={preparingHall.questionCountLabel}
        timeLabel={preparingHall.timeLabel}
        paceLabel={preparingHall.paceLabel}
        onStartNow={handleImmediateBriefStart}
        mascot={
          <QMascotImage
            pose="attentive"
            priority={true}
            size={256}
            alt="Q briefing you before the exam"
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        }
      />
    );
  }

  return (
    <div className="cq-page-shell">
      <div className="cq-container">
        {/* 1. Header */}
        <header style={{ marginBottom: "14px" }}>
          <div className="cq-greeting-sub">Check your understanding,</div>
          <h1 className="cq-greeting-name">
            Tests<span className="cq-gold-dot">.</span>
          </h1>
        </header>

        {/* Cinematic Spotlight Tour Overlay (Never imprinted on screen!) */}
        <QScreenCoach screenId="tests" userName={user?.name} />

        {/* 2. Active Exam Context Pill & Switcher */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "10px",
            marginBottom: "18px",
          }}
        >
          <div className="cq-exam-pill">
            <ChecklistPillIcon size={18} />
            <span>
              {activeTrack} · {trackSubjects.length} subject
              {trackSubjects.length === 1 ? "" : "s"}
            </span>
          </div>

          {configuredTracks.length > 1 && (
            <div
              style={{
                display: "inline-flex",
                background: "#FFFFFF",
                border: "1px solid #ECE7DB",
                borderRadius: "999px",
                padding: "3px",
              }}
            >
              {["JAMB", "JUPEB"].map((tr) => {
                const on = activeTrack === tr;
                return (
                  <button
                    key={tr}
                    type="button"
                    onClick={() => onSwitchTrack && onSwitchTrack(tr)}
                    style={{
                      border: "none",
                      borderRadius: "999px",
                      padding: "6px 14px",
                      fontSize: "13px",
                      fontWeight: 700,
                      background: on ? "#083A38" : "transparent",
                      color: on ? "#FAF7F0" : "#5C5A54",
                      cursor: "pointer",
                    }}
                  >
                    {tr}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. Clean Paper Type Segmented Switcher for JUPEB */}
        {activeTrack === "JUPEB" && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              background: "#FFFFFF",
              border: "1px solid #ECE7DB",
              borderRadius: "16px",
              padding: "4px",
              marginBottom: "20px",
            }}
          >
            {[
              {
                id: "objective",
                label: "Objective",
                sub: "Multiple choice",
              },
              {
                id: "theory",
                label: "Theory",
                sub: "Written answers",
              },
            ].map((fmt) => {
              const active = paperFormat === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setPaperFormat(fmt.id)}
                  style={{
                    border: "none",
                    borderRadius: "12px",
                    padding: "10px 12px",
                    background: active ? "#083A38" : "transparent",
                    color: active ? "#FAF7F0" : "#5C5A54",
                    cursor: "pointer",
                    textAlign: "center",
                    transition: "all 150ms ease",
                  }}
                >
                  <div style={{ fontSize: "14.5px", fontWeight: 800 }}>
                    {fmt.label}
                  </div>
                  <div style={{ fontSize: "11.5px", opacity: active ? 0.78 : 0.72, marginTop: "1px" }}>
                    {fmt.sub}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* 4. Signature Perched Q + Gamified Mode Cards (Objective) or Theory Card */}
        {paperFormat === "objective" ? (
          <section data-tour="tests-modes" style={{ marginBottom: "22px" }}>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "10px", marginBottom: "14px" }}>
              <div>
                <h2
                  className="cq-section-title"
                  style={{ fontSize: "21px", marginBottom: "4px" }}
                >
                  Choose your arena
                </h2>
                <p
                  style={{
                    fontSize: "13.5px",
                    color: "#56645E",
                    margin: 0,
                    lineHeight: 1.4,
                  }}
                >
                  Every session updates your projected{" "}
                  {activeTrack === "JUPEB" ? "/16 score." : "/400 score."}
                </p>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                <div className="cq-speech-bubble" style={{ marginBottom: "4px", maxWidth: "142px", fontSize: "12.5px", padding: "8px 12px" }}>
                  <div>Ready to lift</div>
                  <div style={{ fontWeight: 800 }}>your score?</div>
                </div>
                <div style={{ width: "76px", height: "76px", flexShrink: 0 }}>
                  <QMascotImage pose="proud" size={256} alt="Q coaching your test" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                </div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {TEST_MODES.map((m) => {
                const isSelected = selectedMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMode(m.id)}
                    className="btn-press cq-apple-card-interactive"
                    style={{
                      width: "100%",
                      background: "#FFFFFF",
                      border: isSelected ? "2px solid #0B4644" : "1px solid rgba(0, 0, 0, 0.04)",
                      borderRadius: "24px",
                      padding: "17px 18px",
                      textAlign: "left",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                      gap: "14px",
                      boxShadow: isSelected
                        ? "0 14px 30px rgba(8, 58, 56, 0.11)"
                        : "var(--cq-shadow-card)",
                      transition: "all 150ms ease",
                    }}
                  >
                    <TestModeBrandIcon modeId={m.id} active={isSelected} />

                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: "7px",
                          marginBottom: "5px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "17px",
                            fontWeight: 800,
                            color: "#083A38",
                            letterSpacing: "-0.015em",
                          }}
                        >
                          {m.title}
                        </span>
                        <span
                          style={{
                            background: isSelected ? "#083A38" : "#F3F5F2",
                            color: isSelected ? "#FAB008" : "#56645E",
                            borderRadius: "999px",
                            padding: "2px 10px",
                            fontSize: "11px",
                            fontWeight: 800,
                          }}
                        >
                          {m.badge}
                        </span>
                        {m.impact && (
                          <span
                            style={{
                              background: "#E6F4EC",
                              color: "#16684A",
                              borderRadius: "999px",
                              padding: "2px 9px",
                              fontSize: "11px",
                              fontWeight: 800,
                            }}
                          >
                            {m.impact}
                          </span>
                        )}
                      </div>
                      <p
                        style={{
                          fontSize: "13.5px",
                          color: "#5C5A54",
                          lineHeight: 1.44,
                          margin: 0,
                        }}
                      >
                        {m.desc}
                      </p>
                    </div>

                    {/* Spring-Popping Selection Check */}
                    <span
                      className={isSelected ? "cq-check-pop" : ""}
                      style={{
                        width: "25px",
                        height: "25px",
                        borderRadius: "50%",
                        background: isSelected ? "#16684A" : "transparent",
                        border: isSelected ? "none" : "1.5px solid #CFD8D3",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                        marginTop: "2px",
                      }}
                    >
                      {isSelected && (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                          <path
                            d="M5 12.5L10 17.5L19.5 7.5"
                            stroke="#FFFFFF"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : (
          <section className="cq-nbs-stage" style={{ marginBottom: "20px" }}>
            <div className="cq-mascot-perch" style={{ paddingRight: "8px", marginBottom: "-14px" }}>
              <div className="cq-speech-bubble" style={{ maxWidth: "185px", fontSize: "13.5px" }}>
                <div>Let’s sharpen your</div>
                <div style={{ fontWeight: 800 }}>written theory.</div>
              </div>
              <div className="cq-mascot-crop" style={{ width: "112px", height: "104px" }}>
                <QMascotImage pose="attentive" size={256} alt="Q theory guide" />
              </div>
            </div>
            <div className="cq-nbs-card" style={{ padding: "22px 20px" }}>
              <div className="cq-nbs-eyebrow" style={{ marginBottom: "6px" }}>
                <span>WRITTEN PRACTICE · PAPER II</span>
              </div>
              <h3 className="cq-nbs-title" style={{ fontSize: "24px", marginBottom: "8px" }}>
                Theory Questions
              </h3>
              <p className="cq-nbs-desc" style={{ marginBottom: 0, fontSize: "14px" }}>
                Practise real JUPEB essay and structured questions, see where you earn or lose marks, and get step-by-step rubric feedback from Q.
              </p>
            </div>
          </section>
        )}

        {/* 5. Clean Configuration Panel (Warm Ivory & Hairline Borders) */}
        <section
          data-tour="tests-config"
          style={{
            background: "#FFFFFF",
            border: "1px solid rgba(11, 70, 68, 0.07)",
            borderRadius: "26px",
            padding: "22px 20px",
            marginBottom: "22px",
            boxShadow: "var(--cq-shadow-card)",
          }}
        >
          {/* Mock Scope Toggle for JAMB */}
          {paperFormat === "objective" &&
            selectedMode === "mock" &&
            activeTrack === "JAMB" && (
              <div style={{ marginBottom: "18px" }}>
                <div
                  style={{
                    fontSize: "11.5px",
                    fontWeight: 800,
                    color: "#5C5A54",
                    letterSpacing: "0.07em",
                    textTransform: "uppercase",
                    marginBottom: "10px",
                  }}
                >
                  Mock Type
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  {[
                    {
                      id: "full_utme",
                      label: "Full 2026 UTME",
                      sub: "180 Qs · 4 subjects · 2 hrs",
                    },
                    {
                      id: "single_subject",
                      label: "Single Subject",
                      sub: "40–60 Qs · 40 mins",
                    },
                  ].map((opt) => {
                    const on = mockScope === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMockScope(opt.id)}
                        style={{
                          background: on ? "#083A38" : "#FAF7F0",
                          border: on ? "1.5px solid #083A38" : "1px solid #ECE7DB",
                          borderRadius: "14px",
                          padding: "12px",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        <div style={{ fontSize: "14px", fontWeight: 800, color: on ? "#FAF7F0" : "#083A38" }}>
                          {opt.label}
                        </div>
                        <div style={{ fontSize: "11.5px", color: on ? "rgba(250,247,240,0.75)" : "#5C5A54", marginTop: "3px" }}>
                          {opt.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

          {/* Subject Selector */}
          {!(
            paperFormat === "objective" &&
            selectedMode === "mock" &&
            activeTrack === "JAMB" &&
            mockScope === "full_utme"
          ) && (
            <div
              style={{
                marginBottom:
                  paperFormat === "theory" ||
                  (paperFormat === "objective" &&
                    (selectedMode === "custom" || selectedMode === "guided"))
                    ? "18px"
                    : "2px",
              }}
            >
              <div
                style={{
                  fontSize: "11.5px",
                  fontWeight: 800,
                  color: "#5C5A54",
                  letterSpacing: "0.07em",
                  textTransform: "uppercase",
                  marginBottom: "10px",
                }}
              >
                Subject
              </div>
              <div className="cq-subjects-grid" style={{ gap: "10px" }}>
                {trackSubjects.map((sub) => {
                  const isSel = selectedSubject === sub;
                  const subStat = testSubjectAccMap[sub];
                  const hasAcc = Boolean(subStat && typeof subStat.accuracy === "number");
                  const barPct = hasAcc ? Math.max(10, Math.min(100, subStat.accuracy)) : 0;
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => {
                        setSelectedSubject(sub);
                        setSelectedTopic("all");
                      }}
                      className="cq-subject-card cq-subject-bento"
                      style={{
                        background: isSel ? "#FFFFFF" : "#FAF9F4",
                        border: isSel ? "2px solid #16684A" : "1px solid rgba(0, 0, 0, 0.04)",
                        boxShadow: isSel
                          ? "0 10px 24px rgba(22, 104, 74, 0.12)"
                          : "var(--cq-shadow-card)",
                        padding: "13px 13px 12px",
                        gap: "10px",
                        minHeight: "104px",
                        overflow: "hidden",
                        minWidth: 0,
                      }}
                    >
                      <div className="cq-subject-bento-top">
                        <div style={{ transform: "scale(0.88)", transformOrigin: "left top", flexShrink: 0 }}>
                          <SubjectIconBadge subject={sub} />
                        </div>
                        <span className={`cq-subject-bento-stat${hasAcc ? "" : " is-new"}`}>
                          {hasAcc ? `${subStat.accuracy}%` : isSel ? "Active" : "New"}
                        </span>
                      </div>

                      <div style={{ width: "100%", minWidth: 0 }}>
                        <div
                          className="cq-subject-name"
                          style={{
                            color: "#083A38",
                            fontSize: "clamp(12.5px, 3.2vw, 14.5px)",
                            fontWeight: 800,
                            lineHeight: 1.2,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {sub}
                        </div>
                        <div className="cq-subject-bento-track" aria-hidden="true">
                          <div
                            className="cq-subject-bento-fill"
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* CUSTOM BRAND TOPIC PICKER TRIGGER */}
          {paperFormat === "objective" &&
            (selectedMode === "custom" || selectedMode === "guided") && (
              <div style={{ marginBottom: selectedMode === "custom" ? "18px" : "2px" }}>
                <div
                  style={{
                    fontSize: "11.5px",
                    fontWeight: 800,
                    color: "#5C5A54",
                    letterSpacing: "0.07em",
                    textTransform: "uppercase",
                    marginBottom: "8px",
                  }}
                >
                  Topic Focus
                </div>
                <button
                  type="button"
                  onClick={() => setTopicPickerOpen(true)}
                  style={{
                    width: "100%",
                    minHeight: "50px",
                    borderRadius: "14px",
                    border: "1px solid #ECE7DB",
                    background: "#FAF7F0",
                    padding: "12px 16px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    textAlign: "left",
                    cursor: "pointer",
                  }}
                >
                  <span
                    style={{
                      fontSize: "14.5px",
                      fontWeight: 700,
                      color: "#083A38",
                      lineHeight: 1.3,
                    }}
                  >
                    {selectedTopic === "all"
                      ? `All topics in ${selectedSubject}`
                      : selectedTopic}
                  </span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
                    <path
                      d="M6 9L12 15L18 9"
                      stroke="#083A38"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </div>
            )}

          {/* Custom Controls: Question Count & Timeframe */}
          {paperFormat === "objective" && selectedMode === "custom" && (
            <>
              <div style={{ marginBottom: "16px" }}>
                <div
                  style={{
                    fontSize: "11.5px",
                    fontWeight: 800,
                    color: "#5C5A54",
                    letterSpacing: "0.07em",
                    textTransform: "uppercase",
                    marginBottom: "8px",
                  }}
                >
                  Questions
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px" }}>
                  {[10, 20, 30, 50].map((cnt) => {
                    const on = customCount === cnt;
                    return (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setCustomCount(cnt)}
                        style={{
                          height: "44px",
                          borderRadius: "12px",
                          border: on ? "1.5px solid #083A38" : "1px solid #ECE7DB",
                          background: on ? "#083A38" : "#FAF7F0",
                          color: on ? "#FAF7F0" : "#083A38",
                          fontSize: "14.5px",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {cnt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div
                  style={{
                    fontSize: "11.5px",
                    fontWeight: 800,
                    color: "#5C5A54",
                    letterSpacing: "0.07em",
                    textTransform: "uppercase",
                    marginBottom: "8px",
                  }}
                >
                  Timer
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "6px" }}>
                  {[
                    { mins: 15, label: "15m" },
                    { mins: 25, label: "25m" },
                    { mins: 45, label: "45m" },
                    { mins: 60, label: "60m" },
                    { mins: 0, label: "No timer" },
                  ].map((tf) => {
                    const on = customTimeMins === tf.mins;
                    return (
                      <button
                        key={tf.mins}
                        type="button"
                        onClick={() => setCustomTimeMins(tf.mins)}
                        style={{
                          height: "42px",
                          borderRadius: "12px",
                          border: on ? "1.5px solid #083A38" : "1px solid #ECE7DB",
                          background: on ? "#083A38" : "#FAF7F0",
                          color: on ? "#FAF7F0" : "#5C5A54",
                          fontSize: "12.5px",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {tf.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Theory Controls: Paper Length & Past Year */}
          {paperFormat === "theory" && (
            <>
              <div style={{ marginBottom: "18px" }}>
                <div
                  style={{
                    fontSize: "11.5px",
                    fontWeight: 800,
                    color: "#5C5A54",
                    letterSpacing: "0.07em",
                    textTransform: "uppercase",
                    marginBottom: "10px",
                  }}
                >
                  Paper Length
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  {[
                    { cnt: 2, label: "Quick Practice", sub: "2 questions · ~15 mins" },
                    { cnt: 4, label: "Full Paper", sub: "4 questions · ~40 mins" },
                  ].map((opt) => {
                    const on = theoryCount === opt.cnt;
                    return (
                      <button
                        key={opt.cnt}
                        type="button"
                        onClick={() => setTheoryCount(opt.cnt)}
                        style={{
                          background: on ? "#083A38" : "#FAF7F0",
                          border: on ? "1.5px solid #083A38" : "1px solid #ECE7DB",
                          borderRadius: "14px",
                          padding: "12px",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        <div style={{ fontSize: "14px", fontWeight: 800, color: on ? "#FAF7F0" : "#083A38" }}>
                          {opt.label}
                        </div>
                        <div style={{ fontSize: "11.5px", color: on ? "rgba(250,247,240,0.75)" : "#5C5A54", marginTop: "3px" }}>
                          {opt.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div
                  style={{
                    fontSize: "11.5px",
                    fontWeight: 800,
                    color: "#5C5A54",
                    letterSpacing: "0.07em",
                    textTransform: "uppercase",
                    marginBottom: "8px",
                  }}
                >
                  Exam Year
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "7px" }}>
                  {["all", 2025, 2024, 2022, 2021, 2020, 2019].map((yr) => {
                    const on = String(theoryYear) === String(yr);
                    return (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => setTheoryYear(String(yr))}
                        style={{
                          height: "38px",
                          padding: "0 14px",
                          borderRadius: "999px",
                          border: on ? "1.5px solid #083A38" : "1px solid #ECE7DB",
                          background: on ? "#083A38" : "#FAF7F0",
                          color: on ? "#FAF7F0" : "#083A38",
                          fontSize: "13px",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {yr === "all" ? "All Years" : yr}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </section>

        {/* 6. Primary Start Button (Full-Stadium Pill CrediQ Deep Forest CTA) */}
        <button
          type="button"
          onClick={handleLaunchMode}
          className="cq-pill-cta btn-press"
          style={{
            height: "58px",
            fontSize: "16.5px",
          }}
        >
          <span>
            {paperFormat === "theory"
              ? `Start ${selectedSubject} Theory`
              : !qbHasData
              ? `Load ${activeTrack} questions & start`
              : `Start ${activeModeObj.title}`}
          </span>
          <span style={{ color: "#FAB008", display: "inline-flex" }}>
            <ArrowRightBoldIcon size={19} />
          </span>
        </button>
      </div>

      {/* ── CUSTOM BRANDED TOPIC PICKER SHEET MODAL ───────────────────────── */}
      {topicPickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose a topic"
          onClick={() => setTopicPickerOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(6, 43, 41, 0.54)",
            backdropFilter: "blur(5px)",
            zIndex: 400,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            padding: "14px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "480px",
              maxHeight: "80dvh",
              overflowY: "auto",
              background: "#FAF7F0",
              borderRadius: "24px",
              border: "1px solid #ECE7DB",
              padding: "20px 18px 24px",
              boxShadow: "0 20px 48px rgba(6, 43, 41, 0.28)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "14px",
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: 800,
                    color: "#5C5A54",
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                  }}
                >
                  {selectedSubject}
                </div>
                <h3 style={{ fontSize: "20px", fontWeight: 800, color: "#083A38" }}>
                  Choose topic focus
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTopicPickerOpen(false)}
                style={{
                  width: "34px",
                  height: "34px",
                  borderRadius: "50%",
                  background: "#FFFFFF",
                  border: "1px solid #ECE7DB",
                  color: "#083A38",
                  fontSize: "15px",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </div>

            {/* All Topics Option */}
            <button
              type="button"
              onClick={() => {
                setSelectedTopic("all");
                setTopicPickerOpen(false);
              }}
              style={{
                width: "100%",
                background: selectedTopic === "all" ? "#083A38" : "#FFFFFF",
                border:
                  selectedTopic === "all" ? "1.5px solid #083A38" : "1px solid #ECE7DB",
                borderRadius: "15px",
                padding: "14px 16px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "16px",
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <span style={{ fontSize: "15px", fontWeight: 700, color: selectedTopic === "all" ? "#FAF7F0" : "#083A38" }}>
                All topics in {selectedSubject}
              </span>
              {selectedTopic === "all" && (
                <span style={{ color: "#FAB008", fontWeight: 800 }}>✓</span>
              )}
            </button>

            {/* Grouped Syllabus Courses & Topics */}
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {subjectCourses.map((course) => (
                <div key={course.courseCode}>
                  <div
                    style={{
                      fontSize: "12px",
                      fontWeight: 800,
                      color: "#5C5A54",
                      marginBottom: "8px",
                    }}
                  >
                    {course.courseTitle}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {course.topics.map((t) => {
                      const isSel = selectedTopic === t.title;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setSelectedTopic(t.title);
                            setTopicPickerOpen(false);
                          }}
                          style={{
                            width: "100%",
                            background: isSel ? "#083A38" : "#FFFFFF",
                            border: isSel ? "1.5px solid #083A38" : "1px solid #ECE7DB",
                            borderRadius: "14px",
                            padding: "12px 14px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "10px",
                            textAlign: "left",
                            cursor: "pointer",
                          }}
                        >
                          <div>
                            <div
                              style={{
                                fontSize: "11px",
                                fontWeight: 700,
                                color: isSel ? "rgba(250,247,240,0.72)" : "#5C5A54",
                                marginBottom: "2px",
                              }}
                            >
                              {t.id}
                            </div>
                            <div
                              style={{
                                fontSize: "14.5px",
                                fontWeight: 700,
                                color: isSel ? "#FAF7F0" : "#083A38",
                                lineHeight: 1.3,
                              }}
                            >
                              {t.title}
                            </div>
                          </div>
                          {isSel && (
                            <span style={{ color: "#FAB008", fontWeight: 800 }}>✓</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
