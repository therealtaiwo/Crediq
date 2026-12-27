import React, { useState, useMemo, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
  ChecklistPillIcon,
  GoldStarIcon,
  ArrowRightBoldIcon,
  SubjectIconBadge,
  QMascotImage,
  QScreenCoach,
  BrandBulbIcon,
  BrandSpeakerIcon,
  BrandShieldCheckIcon,
  BrandTargetIcon,
} from "./CrediQIcons";
import { getCurriculumForSubject } from "../data/studyCurriculum";
import { filterHistoryForTrack, recordMeaningfulActivityToSupabase } from "../services/supabaseBridge";
import TopicVisualDiagram from "./TopicVisualDiagram";
import { ClassroomSketchLoader } from "./MotionPrimitives";
import ContentRenderer, { InlineContent } from "./ContentRenderer";

// ─── CLASSIC SOLID GOLD PLAY BUTTON (Exact Match to Screenshot 1) ────────────
function ClassicGoldPlayButton({ onClick, label = "Start topic" }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      style={{
        width: "44px",
        height: "44px",
        borderRadius: "50%",
        background: "#FAB008",
        border: "none",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        cursor: "pointer",
        transition: "transform 120ms ease, background 150ms ease",
      }}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M8 5.6V18.4L18.2 12L8 5.6Z"
          fill="#0B4644"
          stroke="#0B4644"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

// Convert raw LaTeX & Markdown into natural spoken English for Q's voice
function prepareTextForQVoice(raw = "") {
  if (!raw) return "";
  let s = String(raw);
  // Remove display/inline math delimiters while keeping content
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, " $1 ").replace(/\$([^$\n]+?)\$/g, " $1 ");
  // Fractions: \frac{a}{b} -> a over b
  s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1 over $2");
  // Square roots
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, "square root of $1");
  // Powers
  s = s.replace(/\^\{2\}|\^2\b/g, " squared").replace(/\^\{3\}|\^3\b/g, " cubed");
  s = s.replace(/\^\{([^{}]+)\}/g, " to the power of $1");
  // Common LaTeX symbols & Greek letters
  const symMap = [
    [/\\Delta\s*/g, "change in "],
    [/\\theta\b/g, "theta"],
    [/\\lambda\b/g, "lambda"],
    [/\\pi\b/g, "pi"],
    [/\\mu\b/g, "mu"],
    [/\\omega\b/g, "omega"],
    [/\\alpha\b/g, "alpha"],
    [/\\beta\b/g, "beta"],
    [/\\gamma\b/g, "gamma"],
    [/\\times\b/g, " times "],
    [/\\cdot\b/g, " times "],
    [/\\div\b/g, " divided by "],
    [/\\approx\b/g, " is approximately "],
    [/\\leq\b/g, " is less than or equal to "],
    [/\\geq\b/g, " is greater than or equal to "],
    [/\\neq\b/g, " is not equal to "],
    [/\\rightarrow|\\to\b/g, " gives "],
    [/\\pm\b/g, " plus or minus "],
    [/\\infty\b/g, " infinity "],
    [/=/g, " equals "],
  ];
  for (const [re, rep] of symMap) s = s.replace(re, rep);
  // Clean remaining LaTeX commands, braces, tables, hashes, and markdown completely (never say "hash hash")
  s = s
    .replace(/\$\$/g, " ")
    .replace(/\$/g, " ")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[{}|`~]/g, " ")
    .replace(/#+/g, " ")
    .replace(/-{2,}/g, " ")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\*/g, " ")
    .replace(/_([^_]+)_/g, "$1")
    .replace(/[•▪▸★◆◇]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s;
}

function pickBestQVoice() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const en = voices.filter((v) => /^en/i.test(v.lang));
  // Strictly exclude known female voices (including Android's default female en-us-x-sfg / en-gb-x-gba / Google US English)
  const excludeFemale =
    /Female|Zira|Samantha|Victoria|Jenny|Aria|Sonia|Libby|Karen|Moira|Tessa|Fiona|Hazel|Susan|Catherine|Linda|Heera|Google US English$|en-us-x-sfg|en-us-x-iob|en-us-x-tpc|en-gb-x-gba|en-gb-x-gbc|en-au-x-aua/i;
  const malePool = en.filter((v) => !excludeFemale.test(v.name));
  const preferredMale = [
    /Google UK English Male/i,
    /en-gb-x-gbb|en-gb-x-rjs|en-us-x-tpd|en-us-x-iom|en-us-x-iol/i,
    /Ryan.*Natural|Guy.*Natural|Christopher.*Natural|Andrew.*Natural|Brian.*Natural|George.*Natural/i,
    /Ryan|George|Daniel|David|Guy|Christopher|Andrew|Liam|Aaron|Alex|Mark|Arthur|Oliver/i,
    /Male/i,
  ];
  for (const pat of preferredMale) {
    const match = malePool.find((v) => pat.test(v.name));
    if (match) return match;
  }
  return malePool[0] || en[0] || voices[0] || null;
}

// ─── SUBTLE COMPACT LISTEN PILL (Custom Brand Speaker SVG — Zero Emojis) ────
function QVoiceStudyPill({ textToRead = "", topicTitle = "" }) {
  const [speaking, setSpeaking] = useState(false);
  const utterRef = useRef(null);

  const supported = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    if (supported) {
      // Warm voices list on Android Chrome where getVoices() loads asynchronously
      window.speechSynthesis.getVoices();
    }
    return () => {
      if (supported) window.speechSynthesis.cancel();
    };
  }, [supported, topicTitle]);

  if (!supported) return null;

  const handleToggle = () => {
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    let rate = 1.0;
    try {
      rate = Number(localStorage.getItem("cq_voice_rate")) || 1.0;
    } catch {}
    window.speechSynthesis.cancel();
    const spokenText = prepareTextForQVoice(textToRead);
    const u = new SpeechSynthesisUtterance(spokenText);
    const bestVoice = pickBestQVoice();
    if (bestVoice) u.voice = bestVoice;
    u.rate = rate;
    u.pitch = 0.9; // Calm, warm male mentor tone (never high-pitched/feminine)
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    utterRef.current = u;
    window.speechSynthesis.speak(u);
    setSpeaking(true);
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      style={{
        height: "36px",
        borderRadius: "999px",
        background: speaking ? "#0B4644" : "#EFECE1",
        border: speaking ? "1px solid #0B4644" : "1px solid #DDD8C7",
        color: speaking ? "#FFFFFF" : "#0B4644",
        padding: "0 13px",
        fontSize: "13px",
        fontWeight: 700,
        display: "inline-flex",
        alignItems: "center",
        gap: "7px",
        cursor: "pointer",
        transition: "all 150ms ease",
      }}
    >
      <BrandSpeakerIcon
        size={16}
        color={speaking ? "#FAB008" : "#0B4644"}
        active={speaking}
      />
      <span>{speaking ? "Stop audio" : "Listen"}</span>
    </button>
  );
}

// ─── Compute Topic Status from Exam-Specific History ─────────────────────────
function computeTopicStatusMap(examHistory = [], subjectName = "") {
  const map = {};
  for (const sess of examHistory) {
    if (sess.subject !== subjectName) continue;
    for (const r of sess.questionResults || []) {
      if (!r?.topic) continue;
      const key = r.topic.toLowerCase();
      if (!map[key]) map[key] = { correct: 0, total: 0 };
      map[key].total += 1;
      if (r.correct) map[key].correct += 1;
    }
  }
  return map;
}

function getTopicStatusLabel(topicTitle, statusMap) {
  const key = (topicTitle || "").toLowerCase();
  let match = statusMap[key];
  if (!match) {
    for (const [k, v] of Object.entries(statusMap)) {
      if (key.includes(k) || k.includes(key)) {
        match = v;
        break;
      }
    }
  }
  if (!match || match.total === 0) {
    return { label: "Ready", bg: "#E6F4EC", fg: "#16684A", border: "#A7D7B9" };
  }
  const acc = Math.round((match.correct / match.total) * 100);
  if (acc >= 75 && match.total >= 4) {
    return { label: "Completed", bg: "#E3F2EA", fg: "#0B4644", border: "#8AC7A3" };
  }
  if (acc < 50 && match.total >= 2) {
    return { label: "Needs revision", bg: "#FDF3D7", fg: "#8C5800", border: "#F0C869" };
  }
  return { label: "In progress", bg: "#E5EFFA", fg: "#1E4D7B", border: "#ABC9EB" };
}

function renderInlineRichText(text, subject = "") {
  if (!text) return null;
  if (typeof text === "string" && (text.includes("|---") || /\n\|/.test(text))) {
    return <ContentRenderer content={text} subject={subject} validate={true} />;
  }
  return <InlineContent text={text} subject={subject} />;
}

function RichLessonBody({ text, subject = "" }) {
  if (!text) return null;
  return <ContentRenderer content={text} subject={subject} validate={true} />;
}

function parseNotesIntoSlides(aiNotesText, topic, activeTrack, explainSimply) {
  const cleanHeading = (str) =>
    String(str || "")
      .replace(/^#+\s*/gm, "")
      .replace(/\*\*/g, "")
      .replace(/`/g, "")
      .trim();

  if (aiNotesText && typeof aiNotesText === "string" && aiNotesText.trim().length > 80) {
    const normalized = aiNotesText
      .replace(/\r\n/g, "\n")
      .replace(/(\|[^\n]+)\n{2,}(?=\|)/g, "$1\n")
      .trim();

    // Split ONLY on top-level ## headings so ### Formula / Worked Examples stay with their parent concept!
    let rawSections = normalized
      .split(/\n(?=##\s+)/)
      .map((s) => s.trim())
      .filter((s) => s.length > 15 && !/^[-*_]{3,}$/.test(s));

    // If no ## headings exist, fall back to # headings or standalone **Section Titles**
    if (rawSections.length < 2) {
      rawSections = normalized
        .split(/\n(?=#\s+|\*\*[^*\n]{3,80}\*\*\s*\n)/)
        .map((s) => s.trim())
        .filter((s) => s.length > 15 && !/^[-*_]{3,}$/.test(s));
    }

    // Group consecutive "Common mistake:" sections into ONE organized "Common Mistakes to Avoid" slide,
    // and consecutive "Shortcut:" sections into ONE organized "Exam Shortcuts & Tricks" slide!
    const grouped = [];
    for (let i = 0; i < rawSections.length; i++) {
      const sec = rawSections[i];
      const firstLine = (sec.split("\n")[0] || "").replace(/^#+\s*/, "").replace(/\*\*/g, "").trim();
      const isMistake = /^common\s+mistake\s*:/i.test(firstLine);
      const isShortcut = /^shortcut\s*:/i.test(firstLine);

      if (isMistake || isShortcut) {
        const groupKind = isMistake ? "mistake" : "shortcut";
        const groupTitle = isMistake ? "Common Mistakes to Avoid" : "Exam Shortcuts & Tricks";
        const items = [];
        let j = i;
        while (j < rawSections.length) {
          const s = rawSections[j];
          const fl = (s.split("\n")[0] || "").replace(/^#+\s*/, "").replace(/\*\*/g, "").trim();
          const matches =
            groupKind === "mistake"
              ? /^common\s+mistake\s*:/i.test(fl)
              : /^shortcut\s*:/i.test(fl);
          if (!matches) break;
          const subTitle = fl.replace(/^(common\s+mistake|shortcut)\s*:\s*/i, "").trim();
          const subBody = s.split("\n").slice(1).join("\n").trim();
          items.push(`### ${subTitle}\n\n${subBody}`);
          j++;
        }
        grouped.push(`## ${groupTitle}\n\n${items.join("\n\n")}`);
        i = j - 1;
      } else {
        grouped.push(sec);
      }
    }
    rawSections = grouped;

    // Merge any stub/header-only section (< 160 chars) into the next section so no slide is ever empty or orphaned
    const merged = [];
    for (let i = 0; i < rawSections.length; i++) {
      const cur = rawSections[i];
      if (cur.length < 160 && i + 1 < rawSections.length) {
        rawSections[i + 1] = `${cur}\n\n${rawSections[i + 1]}`;
      } else {
        merged.push(cur);
      }
    }
    rawSections = merged;

    // If the model wrote continuous paragraphs without headings, chunk into rich ~950-char textbook slides
    if (rawSections.length < 2) {
      const paras = normalized.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
      const chunks = [];
      let buf = "";
      for (const p of paras) {
        if (buf && (buf.length + p.length) > 950) {
          chunks.push(buf);
          buf = p;
        } else {
          buf = buf ? `${buf}\n\n${p}` : p;
        }
      }
      if (buf) chunks.push(buf);
      if (chunks.length >= 1) rawSections = chunks;
    }

    if (rawSections.length >= 1) {
      return rawSections.map((sec, i) => {
        const lines = sec.split("\n").filter((l) => l.trim());
        const firstLine = lines[0] || "";
        const looksLikeHeading =
          /^#{1,3}\s+/.test(firstLine) ||
          (/^\*\*[^*\n]{3,90}\*\*$/.test(firstLine.trim())) ||
          (firstLine.length < 75 && lines.length > 1);
        const heading = looksLikeHeading
          ? cleanHeading(firstLine)
          : i === 0
          ? topic.title
          : `${topic.title} — Part ${i + 1}`;
        // Preserve single newlines so Markdown pipe tables (| Col | Col |\n| --- | --- |) stay contiguous!
        const rawLines = sec.split("\n");
        const firstNonEmptyIdx = rawLines.findIndex((l) => l.trim().length > 0);
        const body = looksLikeHeading && firstNonEmptyIdx >= 0
          ? rawLines.slice(firstNonEmptyIdx + 1).join("\n").trim() || sec
          : sec;

        return {
          eyebrow: explainSimply
            ? `Simple intuition · ${i + 1} of ${rawSections.length}`
            : i === 0
            ? "Let’s begin"
            : i === rawSections.length - 1
            ? "Exam mastery & summary"
            : `Part ${i + 1} of ${rawSections.length}`,
          title: heading,
          lead: i === 0 ? topic.keyIdea || topic.summary : "",
          body,
          showDiagram: i === 0,
          examTip: i === rawSections.length - 1 ? topic.examTrap : null,
        };
      });
    }
  }

  // Fallback structured 3-slide lesson (instant, zero extra loader)
  const coreLead = topic.keyIdea || topic.summary || `Master the core principles of ${topic.title}.`;
  const simpleText =
    topic.explainSimply ||
    `Think of ${topic.title} step by step: identify what stays constant, what changes, and how the examiner tests that exact link.`;
  const formalText =
    activeTrack === "JUPEB"
      ? `In JUPEB A-Level ${topic.title}, always state the governing law or definition first, define every symbol clearly, and show intermediate working—because JUPEB examiners award method marks for each logical step.`
      : `In JAMB UTME ${topic.title}, focus on recognizing the core formula or rule quickly, checking units, and eliminating distractor options.`;

  return [
    {
      eyebrow: explainSimply ? "Simple intuition" : "Let’s begin",
      title: topic.questionHeadline || `What happens in ${topic.title}?`,
      lead: coreLead,
      body: explainSimply ? simpleText : formalText,
      showDiagram: true,
      examTip: null,
    },
    {
      eyebrow: explainSimply ? "How it works" : "Core rules & steps",
      title: `Key principles of ${topic.title}`,
      lead: `Break ${topic.title.toLowerCase()} into clear, repeatable steps you can apply under exam timing.`,
      body: explainSimply
        ? `Whenever you see a ${topic.title} question, list the given values first, spot the relationship connecting them, and plug into the single rule that links your knowns to the unknown.`
        : `1. Identify the physical or conceptual system described in the question.\n\n2. Write the governing relationship or definition cleanly with standard units.\n\n3. Substitute known quantities carefully and verify the direction, sign, or magnitude of your final answer.`,
      showDiagram: false,
      examTip: null,
    },
    {
      eyebrow: "Exam mastery",
      title: `Common traps in ${topic.title}`,
      lead: `Avoid the mistakes that cost students easy marks in ${activeTrack}.`,
      body:
        (topic.examTrap
          ? topic.examTrap.replace(/^(JUPEB Exam Watch:|JAMB Trap Alert:)\s*/i, "")
          : `Students often rush past unit conversions or misread what the question is actually asking for in ${topic.title}. Slow down for 5 seconds to verify your final step.`),
      showDiagram: false,
      examTip: null,
    },
  ];
}

export default function StudyScreen({
  user,
  history = [],
  initialSubject = null,
  initialTopic = null,
  onStartGuidedPractice,
  onSwitchTrack,
  fetchTopicNotes,
  onLessonActiveChange,
  onRequireAuth,
  onUpgrade,
}) {
  const activeTrack = user?.examTrack || "JUPEB";
  const configuredTracks = user?.examTracks || [activeTrack];
  const trackSubjects = useMemo(() => {
    const byTrack = user?.subjectsByTrack?.[activeTrack];
    if (Array.isArray(byTrack) && byTrack.length > 0) return byTrack;
    if (Array.isArray(user?.subjects) && user.subjects.length > 0) return user.subjects;
    return activeTrack === "JAMB"
      ? ["Use of English", "Physics", "Chemistry", "Biology"]
      : ["Physics", "Chemistry", "Biology"];
  }, [user, activeTrack]);

  const [selectedSubject, setSelectedSubject] = useState(() => {
    if (initialSubject && trackSubjects.includes(initialSubject)) return initialSubject;
    return trackSubjects.includes("Physics") ? "Physics" : trackSubjects[0] || "Physics";
  });

  const [searchQuery, setSearchQuery] = useState("");
  // Clean 4-step lesson architecture:
  // null (main list) | { topic, courseCode, step: "preparing" | "entry" | "lesson" | "question" }
  const [activeTopicFlow, setActiveTopicFlow] = useState(() => {
    if (initialTopic) {
      const courses = getCurriculumForSubject(activeTrack, initialSubject || trackSubjects[0]);
      for (const c of courses) {
        const found = c.topics.find(
          (t) => t.title.toLowerCase() === initialTopic.toLowerCase()
        );
        if (found) return { topic: found, courseCode: c.courseCode, step: "entry" };
      }
    }
    return null;
  });

  // Top-right toggle on the Lesson screen: false = standard textbook, true = Explain Simply (fetched on demand!)
  const [explainSimply, setExplainSimply] = useState(false);
  const [simpleLoading, setSimpleLoading] = useState(false);
  // Top-right toggle on the Question Check screen: false = hidden, true = Hint revealed
  const [showHint, setShowHint] = useState(false);
  const [selectedPrediction, setSelectedPrediction] = useState(null);

  const getNotesCacheKey = (track, sub, topicId, style) =>
    `cq_notes_cache_v1_${track}_${sub}_${topicId}_${style}`;

  const handleToggleExplainSimply = async () => {
    if (explainSimply) {
      setExplainSimply(false);
      return;
    }
    setExplainSimply(true);
    if (!activeTopicFlow) return;
    const cacheKey = getNotesCacheKey(activeTrack, selectedSubject, activeTopicFlow.topic.id, "understanding");
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached && cached.length > 120) {
        setActiveTopicFlow((prev) =>
          prev ? { ...prev, simpleAiNotes: cached, slideIdx: 0 } : prev
        );
        return;
      }
    } catch {}

    if (!activeTopicFlow.simpleAiNotes && fetchTopicNotes) {
      setSimpleLoading(true);
      try {
        const res = await Promise.race([
          fetchTopicNotes({
            subject: selectedSubject,
            topic: activeTopicFlow.topic.title,
            courseCode: activeTopicFlow.courseCode,
            courseName: activeTopicFlow.topic.title,
            examTrack: activeTrack,
            studyStyle: "understanding",
            keywords: [],
          }),
          new Promise((resolve) => setTimeout(() => resolve({ text: null }), 22000)),
        ]);
        if (res?.text) {
          try {
            localStorage.setItem(cacheKey, res.text);
          } catch {}
          setActiveTopicFlow((prev) =>
            prev ? { ...prev, simpleAiNotes: res.text, slideIdx: 0 } : prev
          );
        }
      } catch {}
      setSimpleLoading(false);
    }
  };

  useEffect(() => {
    if (onLessonActiveChange) onLessonActiveChange(Boolean(activeTopicFlow));
    return () => {
      if (onLessonActiveChange) onLessonActiveChange(false);
    };
  }, [activeTopicFlow, onLessonActiveChange]);

  const examHistory = useMemo(
    () => filterHistoryForTrack(history, activeTrack),
    [history, activeTrack]
  );

  const statusMap = useMemo(
    () => computeTopicStatusMap(examHistory, selectedSubject),
    [examHistory, selectedSubject]
  );

  const curriculumCourses = useMemo(
    () => getCurriculumForSubject(activeTrack, selectedSubject),
    [activeTrack, selectedSubject]
  );

  // Gamified Subject Topic Mastery Summary for Header Pill & Filter Badges
  const studyMasteryStats = useMemo(() => {
    const allTopics = curriculumCourses.flatMap((c) => c.topics || []);
    let mastered = 0;
    let practiced = 0;
    for (const t of allTopics) {
      const st = statusMap[String(t.title || "").toLowerCase()];
      if (st && st.total > 0) {
        practiced += 1;
        if (Math.round((st.correct / st.total) * 100) >= 70 && st.total >= 2) {
          mastered += 1;
        }
      }
    }
    return { total: allTopics.length, mastered, practiced };
  }, [curriculumCourses, statusMap]);

  const recommendedTopic = useMemo(() => {
    for (const c of curriculumCourses) {
      const pm = c.topics.find((t) => t.title.toLowerCase().includes("projectile"));
      if (pm) return { topic: pm, courseCode: c.courseCode };
    }
    const firstCourse = curriculumCourses[0];
    const firstTopic = firstCourse?.topics?.[0];
    return firstTopic ? { topic: firstTopic, courseCode: firstCourse.courseCode } : null;
  }, [curriculumCourses]);

  const touchGestureRef = useRef({
    startX: null,
    startY: null,
    blocked: false,
  });
  const getSlideStorageKey = (track, sub, topicId) =>
    `cq_study_slide_${track}_${sub}_${topicId}`;

  const saveSlideProgress = (track, sub, topicId, idx) => {
    try {
      localStorage.setItem(getSlideStorageKey(track, sub, topicId), String(idx));
    } catch {}
  };

  const loadSavedSlideIdx = (track, sub, topicId) => {
    try {
      const raw = localStorage.getItem(getSlideStorageKey(track, sub, topicId));
      const n = Number(raw);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    } catch {
      return 0;
    }
  };

  const openTopicFlow = async (topic, courseCode, overrideSlideIdx = null) => {
    const isGuestUser = !user || user.isGuest || !user.uid || user.uid === "guest_preview";
    if (isGuestUser && onRequireAuth) {
      onRequireAuth("Create a free account or log in to open your study lesson and save your progress.");
      return;
    }

    // Free-tier rule: 1 free Study class per day (server-backed via Supabase auth metadata + local cache)
    if (!user?.isPremium) {
      try {
        const todayStr = new Date().toISOString().slice(0, 10);
        const quotaKey = `cq_free_study_day_${user.uid}`;
        const currentTopicKey = `${activeTrack}:${selectedSubject}:${topic.id}`;
        const raw = localStorage.getItem(quotaKey);
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed && parsed.date === todayStr && parsed.topicKey && parsed.topicKey !== currentTopicKey) {
          onUpgrade?.("study-notes");
          return;
        }
        const { supabase } = await import("../config/supabase");
        const { data: authData } = await supabase.auth.getUser();
        const meta = authData?.user?.user_metadata || {};
        if (meta.free_study_day === todayStr && meta.free_study_topic && meta.free_study_topic !== currentTopicKey) {
          localStorage.setItem(quotaKey, JSON.stringify({ date: todayStr, topicKey: meta.free_study_topic }));
          onUpgrade?.("study-notes");
          return;
        }
        localStorage.setItem(quotaKey, JSON.stringify({ date: todayStr, topicKey: currentTopicKey }));
        if (meta.free_study_day !== todayStr || meta.free_study_topic !== currentTopicKey) {
          supabase.auth.updateUser({ data: { free_study_day: todayStr, free_study_topic: currentTopicKey } }).catch(() => {});
        }
      } catch {}
    }
    setSelectedPrediction(null);
    setShowHint(false);
    setExplainSimply(false);
    const savedSlide =
      typeof overrideSlideIdx === "number" && overrideSlideIdx >= 0
        ? overrideSlideIdx
        : loadSavedSlideIdx(activeTrack, selectedSubject, topic.id);

    // Record unfinished study task immediately so NBS & Progress always remember where they stopped
    try {
      const { recordUnfinishedTask } = await import("../services/nbsEngine");
      recordUnfinishedTask({
        type: "study",
        exam: activeTrack,
        subject: selectedSubject,
        topicId: topic.id,
        topicTitle: topic.title,
        courseCode,
        slideIdx: savedSlide,
      });
    } catch {}

    // One-time cache bust for all JAMB & JUPEB topics so students get the latest curriculum & clean rendering
    try {
      if (!localStorage.getItem("cq_all_lessons_v3_cleared")) {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && (k.includes("notes") || k.includes("slide")) && (k.includes("JAMB") || k.includes("JUPEB"))) {
            localStorage.removeItem(k);
          }
        }
        localStorage.setItem("cq_all_lessons_v3_cleared", "1");
      }
    } catch {}

    // Instant 0ms open if notes are already cached locally!
    const cacheKey = getNotesCacheKey(activeTrack, selectedSubject, topic.id, "textbook");
    let cachedNotes = null;
    try {
      const rawCached = localStorage.getItem(cacheKey);
      if (rawCached && rawCached.length > 120) cachedNotes = rawCached;
    } catch {}

    if (cachedNotes) {
      setActiveTopicFlow({
        topic,
        courseCode,
        step: "entry",
        isResuming: savedSlide > 0 || overrideSlideIdx !== null,
        aiNotes: cachedNotes,
        slideIdx: savedSlide,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setActiveTopicFlow({
      topic,
      courseCode,
      step: "preparing",
      isResuming: savedSlide > 0 || overrideSlideIdx !== null,
      aiNotes: null,
      slideIdx: savedSlide,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });

    let loadedNotes = null;
    let blockedReason = null;
    const minDelay = new Promise((r) => setTimeout(r, 1000));
    const attemptFetch = async () => {
      const res = await Promise.race([
        fetchTopicNotes({
          subject: selectedSubject,
          topic: topic.title,
          courseCode,
          courseName: topic.title,
          examTrack: activeTrack,
          studyStyle: "textbook",
          keywords: [
            ...(Array.isArray(topic.subtopics) ? topic.subtopics : []),
            ...(Array.isArray(topic.objectives) ? topic.objectives : []),
          ],
          subtopics: topic.subtopics || [],
          objectives: topic.objectives || [],
        }),
        new Promise((resolve) => setTimeout(() => resolve({ text: null, blocked: "timeout" }), 25000)),
      ]);
      const validText = res?.text && res.text.trim().length > 120 ? res.text : null;
      return { text: validText, blocked: res?.blocked || null };
    };

    if (fetchTopicNotes) {
      try {
        const [firstTry] = await Promise.all([attemptFetch(), minDelay]);
        loadedNotes = firstTry.text;
        blockedReason = firstTry.blocked;
        if (blockedReason === "premium-required" || blockedReason === "limit" || blockedReason === "quota") {
          setActiveTopicFlow(null);
          onUpgrade?.("study-notes");
          return;
        }
        // Automatic silent retry once on transient rate-limit or network blip
        if (!loadedNotes) {
          await new Promise((r) => setTimeout(r, 1600));
          const secondTry = await attemptFetch();
          loadedNotes = secondTry.text;
          blockedReason = secondTry.blocked;
          if (blockedReason === "premium-required" || blockedReason === "limit" || blockedReason === "quota") {
            setActiveTopicFlow(null);
            onUpgrade?.("study-notes");
            return;
          }
        }
        if (loadedNotes) {
          try {
            localStorage.setItem(cacheKey, loadedNotes);
          } catch {}
        }
      } catch {}
    } else {
      await minDelay;
    }

    setActiveTopicFlow((prev) =>
      prev && prev.topic?.id === topic.id
        ? {
            ...prev,
            // Never silently dump the student into the generic 3-slide fallback template!
            step: loadedNotes ? "entry" : "retry",
            isResuming: savedSlide > 0 || overrideSlideIdx !== null,
            aiNotes: loadedNotes,
            slideIdx: savedSlide,
          }
        : prev
    );
  };

  // Auto-open exact topic when deep-linked from Home NBS or Practice "Open Notes"
  const lastAutoOpenedRef = useRef("");
  useEffect(() => {
    if (!initialTopic || !curriculumCourses.length) return;
    const key = `${activeTrack}::${selectedSubject}::${initialTopic}`;
    if (lastAutoOpenedRef.current === key) return;
    const needle = String(initialTopic).toLowerCase().trim();
    let found = null;
    for (const c of curriculumCourses) {
      const exact = c.topics.find(
        (t) =>
          t.title.toLowerCase() === needle ||
          t.title.toLowerCase().includes(needle) ||
          needle.includes(t.title.toLowerCase().split(" ")[0])
      );
      if (exact) {
        found = { topic: exact, courseCode: c.courseCode };
        break;
      }
    }
    if (!found && curriculumCourses[0]?.topics?.[0]) {
      found = { topic: curriculumCourses[0].topics[0], courseCode: curriculumCourses[0].courseCode };
    }
    if (found) {
      lastAutoOpenedRef.current = key;
      openTopicFlow(found.topic, found.courseCode, 0);
    }
  }, [initialTopic, selectedSubject, activeTrack, curriculumCourses]);

  // ── RETRY FULL LESSON STATE (replaces generic 3/4-slide fallback when offline/API error) ──
  if (activeTopicFlow && activeTopicFlow.step === "retry") {
    const { topic, courseCode, slideIdx } = activeTopicFlow;
    return (
      <div className="cq-page-shell">
        <div className="cq-container" style={{ paddingTop: "32px" }}>
          <div
            style={{
              background: "var(--cq-surface, #FFFFFF)",
              border: "1.5px solid var(--cq-border, #E2EAE4)",
              borderRadius: "24px",
              padding: "28px 22px",
              textAlign: "center",
              boxShadow: "0 14px 36px rgba(11, 70, 68, 0.08)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "center", marginBottom: "14px" }}>
              <QMascotImage pose="supportive" size={96} alt="Q ready to retry" />
            </div>
            <div
              style={{
                fontSize: "11px",
                fontWeight: 800,
                letterSpacing: "0.09em",
                textTransform: "uppercase",
                color: "#16684A",
                marginBottom: "8px",
              }}
            >
              {selectedSubject} · {courseCode}
            </div>
            <h2
              style={{
                fontSize: "22px",
                fontWeight: 800,
                color: "var(--cq-ink, #0B4644)",
                margin: "0 0 10px",
                lineHeight: 1.25,
              }}
            >
              Couldn’t load {topic.title} yet<span style={{ color: "#FAB008" }}>.</span>
            </h2>
            <p
              style={{
                fontSize: "14.5px",
                color: "var(--cq-muted, #56645E)",
                lineHeight: 1.55,
                margin: "0 0 22px",
              }}
            >
              Your connection blinked while Q was preparing the full lesson notes. Tap below to load the complete chapter — we never show filler templates.
            </p>
            <button
              type="button"
              onClick={() => openTopicFlow(topic, courseCode, slideIdx)}
              style={{
                width: "100%",
                height: "52px",
                borderRadius: "999px",
                background: "#FAB008",
                border: "none",
                color: "#0B4644",
                fontFamily: "var(--cq-font, 'Onest', sans-serif)",
                fontSize: "15.5px",
                fontWeight: 800,
                cursor: "pointer",
                marginBottom: "10px",
                boxShadow: "0 10px 24px rgba(250, 176, 8, 0.26)",
              }}
            >
              Retry full lesson →
            </button>
            <button
              type="button"
              onClick={() => setActiveTopicFlow(null)}
              style={{
                width: "100%",
                height: "42px",
                borderRadius: "12px",
                background: "transparent",
                border: "none",
                color: "var(--cq-muted, #56645E)",
                fontFamily: "var(--cq-font, 'Onest', sans-serif)",
                fontSize: "13.5px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              ← Back to Topics
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Q LIVE CHALKBOARD SKETCH LOADER (~2.65s Readable Pace) ────────────────
  if (activeTopicFlow && activeTopicFlow.step === "preparing") {
    const { topic, courseCode } = activeTopicFlow;
    return (
      <ClassroomSketchLoader
        courseLabel={`${activeTrack} · ${courseCode}`}
        topicTitle={topic.title}
        mascot={
          <QMascotImage
            pose="helpful"
            priority={true}
            size={256}
            alt="Q sketching your lesson on the board"
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        }
      />
    );
  }

  // ── SCREEN 01: TOPIC OVERVIEW ENTRY (Matches Reference Screenshot 10_00_58) ─
  if (activeTopicFlow && activeTopicFlow.step === "entry") {
    const { topic } = activeTopicFlow;
    return (
      <div className="cq-page-shell">
        <div className="cq-container" style={{ paddingTop: "16px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "20px",
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTopicFlow(null)}
              aria-label="Back to Study topics"
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "50%",
                background: "#FFFFFF",
                border: "1px solid #E4E8E3",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#0B4644",
                cursor: "pointer",
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M19 12H5M5 12L11 6M5 12L11 18"
                  stroke="#0B4644"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            <div
              style={{
                fontSize: "13px",
                fontWeight: 700,
                color: "#56645E",
                letterSpacing: "0.06em",
              }}
            >
              {activeTrack} · {topic.id}
            </div>
          </div>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "#EFECE1",
              borderRadius: "999px",
              padding: "6px 14px 6px 8px",
              marginBottom: "16px",
            }}
          >
            <SubjectIconBadge subject={selectedSubject} />
            <span
              style={{
                fontSize: "13px",
                fontWeight: 700,
                color: "#0B4644",
                letterSpacing: "0.05em",
                textTransform: "uppercase",
              }}
            >
              {selectedSubject}
            </span>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1.2fr 0.9fr",
              gap: "10px",
              alignItems: "start",
              marginBottom: "18px",
            }}
          >
            <div>
              <h1
                style={{
                  fontSize: "clamp(30px, 8vw, 36px)",
                  fontWeight: 800,
                  color: "#0B4644",
                  lineHeight: 1.08,
                  letterSpacing: "-0.025em",
                  marginBottom: "12px",
                }}
              >
                {topic.title}<span className="cq-gold-dot">.</span>
              </h1>

              <div
                style={{
                  width: "52px",
                  height: "4px",
                  borderRadius: "99px",
                  background: "#FAB008",
                  marginBottom: "14px",
                }}
              />

              <p
                style={{
                  fontSize: "15px",
                  color: "#0B4644",
                  lineHeight: 1.48,
                  marginBottom: "16px",
                }}
              >
                {topic.summary}
              </p>

              {Array.isArray(topic.objectives) && topic.objectives.length > 0 && (
                <div
                  style={{
                    background: "rgba(11, 70, 68, 0.045)",
                    borderRadius: "14px",
                    padding: "12px 14px",
                    marginBottom: "14px",
                  }}
                >
                  <div
                    style={{
                      fontSize: "11px",
                      fontWeight: 800,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      color: "#0B4644",
                      opacity: 0.75,
                      marginBottom: "6px",
                    }}
                  >
                    What you'll master
                  </div>
                  <ul
                    style={{
                      margin: 0,
                      paddingLeft: "18px",
                      fontSize: "13.5px",
                      color: "#0B4644",
                      lineHeight: 1.45,
                    }}
                  >
                    {topic.objectives.slice(0, 4).map((obj, idx) => (
                      <li key={idx} style={{ marginBottom: "3px" }}>
                        {obj}
                      </li>
                    ))}
                  </ul>
                  {Array.isArray(topic.subtopics) && topic.subtopics.length > 0 && (
                    <div
                      style={{
                        marginTop: "8px",
                        fontSize: "12px",
                        color: "#0B4644",
                        opacity: 0.8,
                      }}
                    >
                      <strong>Subtopics:</strong> {topic.subtopics.join(" • ")}
                    </div>
                  )}
                </div>
              )}

              <div
                style={{
                  background: "#EFECE1",
                  borderRadius: "16px",
                  padding: "12px 14px",
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                }}
              >
                <span
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "50%",
                    background: "#0B4644",
                    color: "#FFFFFF",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <BrandBulbIcon size={18} color="#FFFFFF" />
                </span>
                <div style={{ fontSize: "13.5px", lineHeight: 1.35, color: "#0B4644" }}>
                  <div style={{ fontWeight: 700 }}>Build the idea first.</div>
                  <div style={{ color: "#56645E" }}>Then use it.</div>
                </div>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                paddingTop: "12px",
              }}
            >
              <div style={{ width: "165px", height: "185px" }}>
                <QMascotImage
                  pose="proud"
                  size={384}
                  alt="Q mascot ready to study"
                  style={{ width: "100%", height: "100%", objectFit: "contain" }}
                />
              </div>
            </div>
          </div>

          <div style={{ marginBottom: "22px" }}>
            <TopicVisualDiagram
              diagramType={topic.diagramType}
              topicId={topic.id}
              showBranches={false}
              topicTitle={topic.title}
            />
          </div>

          <button
            type="button"
            className="cq-pill-cta"
            onClick={() => {
              setExplainSimply(false);
              setActiveTopicFlow((prev) => ({ ...prev, step: "lesson" }));
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            style={{
              height: "56px",
              fontSize: "17px",
              marginBottom: "16px",
            }}
          >
            <span>
              {(activeTopicFlow.slideIdx || 0) > 0 || activeTopicFlow.isResuming
                ? "Continue study"
                : "Start study"}
            </span>
            <ArrowRightBoldIcon size={19} />
          </button>

          <div
            style={{
              background: "#F5F2E7",
              border: "1px solid #E5E2D5",
              borderRadius: "16px",
              padding: "14px 16px",
              display: "flex",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <BrandShieldCheckIcon size={24} color="#0B4644" />
            <div style={{ fontSize: "13.5px", lineHeight: 1.4 }}>
              <div style={{ fontWeight: 700, color: "#0B4644" }}>
                We’ll guide you every step of the way.
              </div>
              <div style={{ color: "#56645E" }}>
                You focus on learning. We handle the rest.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── SCREEN 02: MULTI-SLIDE LESSON PAGE (Preloaded in Preparing Classroom, Zero Extra Loaders) ─
  if (activeTopicFlow && activeTopicFlow.step === "lesson") {
    const { topic, aiNotes, simpleAiNotes } = activeTopicFlow;
    const activeNotesSource = explainSimply ? (simpleAiNotes || aiNotes) : aiNotes;
    const slides = parseNotesIntoSlides(activeNotesSource, topic, activeTrack, explainSimply);
    const slideIdx = Math.min(activeTopicFlow.slideIdx || 0, slides.length - 1);
    const currentSlide = slides[slideIdx];
    const totalSegments = slides.length + 1; // lesson slides + final Quick Check slide
    const isLastSlide = slideIdx >= slides.length - 1;
    const voiceScript = `${currentSlide.title}. ${currentSlide.lead ? currentSlide.lead + " " : ""}${currentSlide.body}`;

    const goToSlide = (nextIdx) => {
      const clamped = Math.max(0, Math.min(slides.length - 1, nextIdx));
      saveSlideProgress(activeTrack, selectedSubject, topic.id, clamped);
      setActiveTopicFlow((prev) => ({ ...prev, slideIdx: clamped }));
      window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const shouldBlockSlideSwipe = (targetEl, boundaryEl) => {
      // 1. Block slide swipe whenever browser viewport is currently pinch-zoomed in
      if (typeof window !== "undefined" && (window.visualViewport?.scale || 1) > 1.05) {
        return true;
      }
      // 2. Walk up from touched element: block if inside a table, horizontal scroll container, diagram, or input
      let el = targetEl;
      while (el && el !== boundaryEl && el !== document.body) {
        if (el.dataset?.noSlideSwipe === "true") return true;
        const tag = (el.tagName || "").toUpperCase();
        if (tag === "TABLE" || tag === "PRE" || tag === "CODE" || tag === "INPUT" || tag === "TEXTAREA") {
          return true;
        }
        if (el.scrollWidth > el.clientWidth + 2) {
          const ox = typeof window !== "undefined" ? window.getComputedStyle(el).overflowX : "";
          if (ox === "auto" || ox === "scroll") return true;
        }
        el = el.parentElement;
      }
      return false;
    };

    return (
      <div
        className="cq-page-shell"
        onTouchStart={(e) => {
          // Multi-touch (pinch-to-zoom) or horizontally scrollable table/math -> block slide swipe
          if (!e.touches || e.touches.length !== 1 || shouldBlockSlideSwipe(e.target, e.currentTarget)) {
            touchGestureRef.current = { startX: null, startY: null, blocked: true };
            return;
          }
          touchGestureRef.current = {
            startX: e.touches[0].clientX,
            startY: e.touches[0].clientY,
            blocked: false,
          };
        }}
        onTouchMove={(e) => {
          // If a second finger touches down mid-gesture (pinch-zoom), cancel slide swipe immediately
          if ((e.touches && e.touches.length > 1) || (typeof window !== "undefined" && (window.visualViewport?.scale || 1) > 1.05)) {
            touchGestureRef.current.blocked = true;
          }
        }}
        onTouchCancel={() => {
          touchGestureRef.current = { startX: null, startY: null, blocked: false };
        }}
        onTouchEnd={(e) => {
          const { startX, startY, blocked } = touchGestureRef.current;
          touchGestureRef.current = { startX: null, startY: null, blocked: false };
          if (blocked || startX === null || startY === null) return;
          if (typeof window !== "undefined" && (window.visualViewport?.scale || 1) > 1.05) return;
          // Ignore if user selected text
          const sel = typeof window !== "undefined" ? window.getSelection?.()?.toString() : "";
          if (sel && sel.length > 0) return;

          const endX = e.changedTouches?.[0]?.clientX ?? null;
          const endY = e.changedTouches?.[0]?.clientY ?? null;
          if (endX === null || endY === null) return;

          const dx = endX - startX;
          const dy = endY - startY;
          // Require a clear, deliberate horizontal swipe (not a diagonal vertical scroll)
          if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.65) return;

          if (dx > 0 && slideIdx > 0) {
            goToSlide(slideIdx - 1);
          } else if (dx < 0) {
            if (!isLastSlide) {
              goToSlide(slideIdx + 1);
            } else {
              saveSlideProgress(activeTrack, selectedSubject, topic.id, slideIdx);
              if (user?.uid && !user?.isGuest) {
                const lagosDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
                recordMeaningfulActivityToSupabase(user.uid, {
                  activityType: "study_lesson_completed",
                  examTrack: activeTrack,
                  subject: selectedSubject,
                  topic: topic.title || topic.id,
                  dedupeKey: `study_lesson:${activeTrack}:${selectedSubject}:${topic.id}:${lagosDay}`,
                  metadata: { topicId: topic.id, slidesCount: slides.length },
                });
              }
              import("../services/nbsEngine")
                .then(({ recordCompletedStudyTopic }) =>
                  recordCompletedStudyTopic({
                    exam: activeTrack,
                    subject: selectedSubject,
                    topicId: topic.id,
                    topicTitle: topic.title,
                  })
                )
                .catch(() => {});
              setShowHint(false);
              setSelectedPrediction(null);
              setActiveTopicFlow((prev) => ({ ...prev, step: "question" }));
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
          }
        }}
      >
        <div className="cq-container" style={{ paddingTop: "16px" }}>
          {/* Top Bar: Back ← exits straight to Study Topics (saving current slide), Top-Right = "Explain Simply" */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "18px",
            }}
          >
            <button
              type="button"
              onClick={() => {
                saveSlideProgress(activeTrack, selectedSubject, topic.id, slideIdx);
                setActiveTopicFlow(null);
              }}
              aria-label="Back to Study topics"
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "50%",
                background: "#FFFFFF",
                border: "1px solid #E4E8E3",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#0B4644",
                cursor: "pointer",
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M19 12H5M5 12L11 6M5 12L11 18"
                  stroke="#0B4644"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            <button
              type="button"
              onClick={handleToggleExplainSimply}
              disabled={simpleLoading}
              style={{
                background: explainSimply ? "#FDF3D7" : "#FFFFFF",
                border: explainSimply ? "1.5px solid #FAB008" : "1px solid #E4E8E3",
                borderRadius: "999px",
                padding: "9px 16px",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "13.5px",
                fontWeight: 700,
                color: "#0B4644",
                cursor: simpleLoading ? "wait" : "pointer",
                transition: "all 150ms ease",
              }}
            >
              <BrandBulbIcon size={17} color="#0B4644" />
              <span>
                {simpleLoading
                  ? "Simplifying…"
                  : explainSimply
                  ? "Standard Depth"
                  : "Explain Simply"}
              </span>
            </button>
          </div>

          {/* Vertical Tick Slide Counter (Current Slide Boldened) + Compact Listen Pill */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              marginBottom: "20px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "5px",
                height: "24px",
              }}
              aria-label={`Slide ${slideIdx + 1} of ${totalSegments}`}
            >
              {Array.from({ length: totalSegments }).map((_, idx) => {
                const isCurrent = idx === slideIdx;
                const isDone = idx < slideIdx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      if (idx < slides.length) {
                        goToSlide(idx);
                      }
                    }}
                    aria-label={`Go to slide ${idx + 1}`}
                    style={{
                      width: isCurrent ? "5px" : "3px",
                      height: isCurrent ? "22px" : isDone ? "15px" : "12px",
                      borderRadius: "999px",
                      border: "none",
                      padding: 0,
                      cursor: idx < slides.length ? "pointer" : "default",
                      background: isCurrent
                        ? "#0B4644"
                        : isDone
                        ? "#16684A"
                        : "#D5DDD8",
                      boxShadow: isCurrent ? "0 0 0 2px rgba(250, 176, 8, 0.55)" : "none",
                      transition: "all 200ms ease",
                    }}
                  />
                );
              })}
            </div>

            <QVoiceStudyPill textToRead={voiceScript} topicTitle={topic.title} />
          </div>

          <div
            style={{
              fontSize: "15px",
              fontWeight: 600,
              color: "#16684A",
              marginBottom: "6px",
            }}
          >
            {currentSlide.eyebrow}
          </div>

          <h1
            style={{
              fontSize: "clamp(26px, 7vw, 32px)",
              fontWeight: 800,
              color: "#0B4644",
              lineHeight: 1.15,
              letterSpacing: "-0.02em",
              marginBottom: "12px",
            }}
          >
            {renderInlineRichText(currentSlide.title, selectedSubject)}
          </h1>

          <div
            style={{
              width: "48px",
              height: "4px",
              borderRadius: "99px",
              background: "#FAB008",
              marginBottom: "16px",
            }}
          />

          {currentSlide.lead && (
            <p
              style={{
                fontSize: "16px",
                color: "#0B4644",
                lineHeight: 1.55,
                marginBottom: "16px",
              }}
            >
              {renderInlineRichText(currentSlide.lead, selectedSubject)}
            </p>
          )}

          <div
            style={{
              background: explainSimply ? "#FFFDF6" : "#FFFFFF",
              border: explainSimply ? "1.5px solid #F2D794" : "1px solid #E4E8E3",
              borderRadius: "20px",
              padding: "18px",
              marginBottom: "18px",
            }}
          >
            <RichLessonBody text={currentSlide.body} subject={selectedSubject} />
          </div>

          {/* Visual Diagram on Slide 1 */}
          {currentSlide.showDiagram && (
            <div style={{ marginBottom: "20px" }}>
              <TopicVisualDiagram
                diagramType={topic.diagramType}
                topicId={topic.id}
                showBranches={true}
                topicTitle={topic.title}
              />
            </div>
          )}

          {/* Primary CTA -> Next Slide or Check Understanding */}
          <button
            type="button"
            onClick={() => {
              if (!isLastSlide) {
                goToSlide(slideIdx + 1);
              } else {
                saveSlideProgress(activeTrack, selectedSubject, topic.id, slideIdx);
                if (user?.uid && !user?.isGuest) {
                  const lagosDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
                  recordMeaningfulActivityToSupabase(user.uid, {
                    activityType: "study_lesson_completed",
                    examTrack: activeTrack,
                    subject: selectedSubject,
                    topic: topic.title || topic.id,
                    dedupeKey: `study_lesson:${activeTrack}:${selectedSubject}:${topic.id}:${lagosDay}`,
                    metadata: { topicId: topic.id, slidesCount: slides.length },
                  });
                }
                import("../services/nbsEngine")
                  .then(({ recordCompletedStudyTopic }) =>
                    recordCompletedStudyTopic({
                      exam: activeTrack,
                      subject: selectedSubject,
                      topicId: topic.id,
                      topicTitle: topic.title,
                    })
                  )
                  .catch(() => {});
                setShowHint(false);
                setSelectedPrediction(null);
                setActiveTopicFlow((prev) => ({ ...prev, step: "question" }));
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
            style={{
              width: "100%",
              height: "56px",
              borderRadius: "16px",
              background: "#0B4644",
              color: "#FFFFFF",
              border: "none",
              fontSize: "18px",
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "12px",
              cursor: "pointer",
            }}
          >
            <span>{isLastSlide ? "Check Understanding" : "Next"}</span>
            <ArrowRightBoldIcon size={20} />
          </button>
        </div>
      </div>
    );
  }

  // ── SCREEN 03: DEDICATED QUESTION CHECK PAGE (Top-Right Pill Changes Back to "Hint") ─
  if (activeTopicFlow && activeTopicFlow.step === "question") {
    const { topic } = activeTopicFlow;
    const predictionPrompt =
      topic.predictionPrompt ||
      `Predict how ${topic.title} behaves in a standard ${activeTrack} problem.`;
    const rawPredictionOptions = topic.predictionOptions || [
      "The core conservation / equilibrium principle holds",
      "The quantities vary randomly without constraint",
      "Only one component affects the outcome",
    ];
    const rawCorrectIndex = topic.predictionAnswer ?? 0;
    // Deterministically shuffle Quick Check options per topic so Option A isn't always the correct answer
    const seedNum = String(topic.id || topic.title || "")
      .split("")
      .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
    const indexedOpts = rawPredictionOptions.map((text, origIdx) => ({ text, origIdx }));
    for (let k = indexedOpts.length - 1; k > 0; k -= 1) {
      const swapIdx = (seedNum + k * 13) % (k + 1);
      const tmp = indexedOpts[k];
      indexedOpts[k] = indexedOpts[swapIdx];
      indexedOpts[swapIdx] = tmp;
    }
    const predictionOptions = indexedOpts.map((o) => o.text);
    const correctIndex = indexedOpts.findIndex((o) => o.origIdx === rawCorrectIndex);

    return (
      <div className="cq-page-shell">
        <div className="cq-container" style={{ paddingTop: "16px" }}>
          {/* Top Bar: Back ← to Lesson, Top-Right Pill = "Hint" */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "18px",
            }}
          >
            <button
              type="button"
              onClick={() =>
                setActiveTopicFlow((prev) => ({ ...prev, step: "lesson" }))
              }
              aria-label="Back to lesson"
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "50%",
                background: "#FFFFFF",
                border: "1px solid #E4E8E3",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#0B4644",
                cursor: "pointer",
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M19 12H5M5 12L11 6M5 12L11 18"
                  stroke="#0B4644"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            <button
              type="button"
              onClick={() => setShowHint((h) => !h)}
              style={{
                background: showHint ? "#FDF3D7" : "#FFFFFF",
                border: showHint ? "1.5px solid #FAB008" : "1px solid #E4E8E3",
                borderRadius: "999px",
                padding: "9px 16px",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "14px",
                fontWeight: 700,
                color: "#0B4644",
                cursor: "pointer",
              }}
            >
              <BrandBulbIcon size={17} color="#0B4644" />
              <span>Hint</span>
            </button>
          </div>

          {/* 4-Segment Progress Bar (Step 3 / 4) */}
          <div
            style={{
              display: "flex",
              gap: "8px",
              maxWidth: "180px",
              marginBottom: "20px",
            }}
          >
            <div style={{ flex: 1, height: "5px", borderRadius: "99px", background: "#0B4644" }} />
            <div style={{ flex: 1, height: "5px", borderRadius: "99px", background: "#0B4644" }} />
            <div style={{ flex: 1, height: "5px", borderRadius: "99px", background: "#0B4644" }} />
            <div
              style={{
                flex: 1,
                height: "5px",
                borderRadius: "99px",
                background: selectedPrediction !== null ? "#16684A" : "#E4E8E3",
              }}
            />
          </div>

          <div
            style={{
              fontSize: "14px",
              fontWeight: 700,
              color: "#16684A",
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              marginBottom: "6px",
            }}
          >
            Quick Check
          </div>

          <h1
            style={{
              fontSize: "clamp(24px, 6.8vw, 30px)",
              fontWeight: 800,
              color: "#0B4644",
              lineHeight: 1.18,
              letterSpacing: "-0.02em",
              marginBottom: "16px",
            }}
          >
            {predictionPrompt}
          </h1>

          {showHint && (
            <div
              style={{
                background: "#FDF3D7",
                border: "1px solid #F0C869",
                borderRadius: "16px",
                padding: "14px 16px",
                fontSize: "14px",
                color: "#0B4644",
                lineHeight: 1.48,
                marginBottom: "18px",
              }}
            >
              <strong>Q’s Hint:</strong> Isolate what stays constant from what changes in{" "}
              {topic.title.toLowerCase()}, then test which option respects that rule.
            </div>
          )}

          {/* Diagram + Q Attentive/Celebration Mascot */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1.45fr 0.75fr",
              gap: "10px",
              alignItems: "center",
              marginBottom: "20px",
            }}
          >
            <TopicVisualDiagram
              diagramType={topic.diagramType}
              topicId={topic.id}
              showBranches={true}
              topicTitle={topic.title}
            />
            <div style={{ width: "124px", height: "144px", margin: "0 auto" }}>
              <QMascotImage
                pose={selectedPrediction === correctIndex ? "celebration" : "attentive"}
                size={384}
                alt="Q mascot watching your answer"
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </div>
          </div>

          {/* Clean Answer Options */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              marginBottom: "22px",
            }}
          >
            {predictionOptions.map((opt, idx) => {
              const isPicked = selectedPrediction === idx;
              const isCorrect = idx === correctIndex;
              const showResult = selectedPrediction !== null;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedPrediction(idx)}
                  style={{
                    width: "100%",
                    background:
                      showResult && isCorrect
                        ? "#E6F4EC"
                        : showResult && isPicked && !isCorrect
                        ? "#FDECEC"
                        : "#FFFFFF",
                    border:
                      showResult && isCorrect
                        ? "2px solid #16684A"
                        : showResult && isPicked && !isCorrect
                        ? "2px solid #C93B2B"
                        : "1.5px solid #E4E8E3",
                    borderRadius: "16px",
                    padding: "15px 16px",
                    textAlign: "left",
                    fontSize: "15px",
                    fontWeight: 600,
                    color: "#0B4644",
                    cursor: "pointer",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <span>{opt}</span>
                  {showResult && isCorrect && (
                    <span
                      style={{
                        width: "24px",
                        height: "24px",
                        borderRadius: "50%",
                        background: "#16684A",
                        color: "#FFFFFF",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "13px",
                        fontWeight: 800,
                        flexShrink: 0,
                      }}
                    >
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Feedback message once answered */}
          {selectedPrediction !== null && (
            <div
              style={{
                background:
                  selectedPrediction === correctIndex ? "#E6F4EC" : "#FDF3D7",
                border:
                  selectedPrediction === correctIndex
                    ? "1px solid #A7D7B9"
                    : "1px solid #F2D794",
                borderRadius: "16px",
                padding: "13px 16px",
                fontSize: "14px",
                fontWeight: 600,
                color: "#0B4644",
                marginBottom: "18px",
                lineHeight: 1.45,
              }}
            >
              {selectedPrediction === correctIndex
                ? "Spot on! You’ve got the core principle—let’s lock it in with real exam questions."
                : "Good try! Look at the green option above—that’s the core rule examiners test."}
            </div>
          )}

          {/* Continue -> Launches Guided Practice */}
          <button
            type="button"
            className="cq-pill-cta"
            onClick={() => {
              if (onStartGuidedPractice) {
                onStartGuidedPractice({
                  subject: selectedSubject,
                  topic: topic.title,
                  examTrack: activeTrack,
                });
              } else {
                setActiveTopicFlow(null);
              }
            }}
            style={{
              height: "56px",
              fontSize: "17px",
            }}
          >
            <span>Practise questions on this topic</span>
            <ArrowRightBoldIcon size={19} />
          </button>
        </div>
      </div>
    );
  }

  // ── MAIN STUDY LANDING SCREEN (Matches 10_00_12.png & 10_00_21.png Verbatim) ─
  return (
    <div className="cq-page-shell">
      <div className="cq-container">
        <header style={{ marginBottom: "14px" }}>
          <div className="cq-greeting-sub">Build understanding,</div>
          <h1 className="cq-greeting-name">
            Study<span className="cq-gold-dot">.</span>
          </h1>
        </header>

        {/* Cinematic Spotlight Tour Overlay (Never imprinted on screen!) */}
        <QScreenCoach screenId="study" userName={user?.name} />

        {/* Exam Combination Pill + Gamified Live Subject Mastery Pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "10px",
            marginBottom: "10px",
          }}
        >
          <button
            type="button"
            className="cq-exam-pill"
            onClick={() => {
              if (configuredTracks.length > 1 && onSwitchTrack) {
                const next = activeTrack === "JAMB" ? "JUPEB" : "JAMB";
                onSwitchTrack(next);
              }
            }}
          >
            <ChecklistPillIcon size={18} />
            <span>
              {activeTrack} · {trackSubjects.length} subject
              {trackSubjects.length === 1 ? "" : "s"}
            </span>
          </button>

          <div
            className="cq-home-score-pill"
            style={{ cursor: "default" }}
            title={`${studyMasteryStats.mastered} of ${studyMasteryStats.total} topics mastered in ${selectedSubject}`}
          >
            <span style={{ color: "var(--cq-slate)", fontWeight: 600 }}>{selectedSubject}</span>
            <span className="cq-home-score-pill-val">
              {studyMasteryStats.mastered} / {studyMasteryStats.total} mastered
            </span>
          </div>

          {configuredTracks.length > 1 && (
            <div
              style={{
                display: "inline-flex",
                background: "#FFFFFF",
                border: "1px solid #E4E8E3",
                borderRadius: "999px",
                padding: "3px",
              }}
            >
              {["JUPEB", "JAMB"].map((tr) => {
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
                      background: on ? "#0B4644" : "transparent",
                      color: on ? "#FFFFFF" : "#56645E",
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

        {/* Q Mascot + Speech Bubble & Hero "RECOMMENDED FOR YOU" Card */}
        {recommendedTopic && (
          <section
            className="cq-nbs-stage"
            data-tour="study-recommended"
            style={{ marginBottom: "20px" }}
          >
            <div className="cq-mascot-perch">
              <div className="cq-speech-bubble" style={{ maxWidth: "205px", fontSize: "14px" }}>
                Pick up your
                <br />
                recommended
                <br />
                topic or explore a
                <br />
                subject.
              </div>
              <div className="cq-mascot-crop">
                <QMascotImage
                  pose="helpful"
                  size={384}
                  alt="Q mascot recommending a topic"
                />
              </div>
            </div>

            <div className="cq-nbs-card">
              <div className="cq-nbs-eyebrow">
                <GoldStarIcon size={16} />
                <span>RECOMMENDED FOR YOU</span>
              </div>

              <h2 className="cq-nbs-title" style={{ fontSize: "28px" }}>
                {recommendedTopic.topic.title}
              </h2>
              <p className="cq-nbs-desc">{recommendedTopic.topic.summary}</p>

              <button
                type="button"
                className="cq-nbs-cta"
                onClick={() =>
                  openTopicFlow(recommendedTopic.topic, recommendedTopic.courseCode)
                }
              >
                <span>
                  {loadSavedSlideIdx(activeTrack, selectedSubject, recommendedTopic.topic.id) > 0
                    ? "Continue study"
                    : "Start study"}
                </span>
                <ArrowRightBoldIcon size={20} />
              </button>
            </div>
          </section>
        )}

        {/* Search Bar */}
        <div
          style={{
            position: "relative",
            marginBottom: "18px",
          }}
        >
          <span
            style={{
              position: "absolute",
              left: "16px",
              top: "50%",
              transform: "translateY(-50%)",
              color: "#56645E",
              display: "flex",
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20L16.5 16.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search topics or concepts (e.g. trajectory)..."
            style={{
              width: "100%",
              height: "52px",
              borderRadius: "999px",
              background: "#FFFFFF",
              border: "1px solid rgba(11, 70, 68, 0.08)",
              padding: "0 18px 0 46px",
              fontSize: "15px",
              color: "#0B4644",
              outline: "none",
              boxShadow: "0 6px 18px rgba(11, 70, 68, 0.04)",
            }}
          />
        </div>

        {/* Subject Filter Pills */}
        <div
          style={{
            display: "flex",
            gap: "8px",
            overflowX: "auto",
            paddingBottom: "8px",
            marginBottom: "18px",
            scrollbarWidth: "none",
          }}
        >
          {trackSubjects.map((sub) => {
            const active = selectedSubject === sub;
            return (
              <button
                key={sub}
                type="button"
                onClick={() => setSelectedSubject(sub)}
                style={{
                  flexShrink: 0,
                  padding: "9px 18px",
                  borderRadius: "999px",
                  border: active ? "1.5px solid #0B4644" : "1px solid #E4E8E3",
                  background: active ? "#0B4644" : "#FFFFFF",
                  color: active ? "#FFFFFF" : "#0B4644",
                  fontSize: "14px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {sub}
              </button>
            );
          })}
        </div>

        {/* Structured Course & Topic List (Matches Screenshot 1 Verbatim) */}
        <div
          data-tour="study-topics"
          style={{ display: "flex", flexDirection: "column", gap: "28px" }}
        >
          {curriculumCourses.map((course) => {
            const filteredTopics = course.topics.filter((t) => {
              if (!searchQuery.trim()) return true;
              const q = searchQuery.toLowerCase();
              return (
                t.title.toLowerCase().includes(q) ||
                t.id.toLowerCase().includes(q) ||
                (t.summary || "").toLowerCase().includes(q) ||
                (t.keywords || "").includes(q)
              );
            });

            if (filteredTopics.length === 0) return null;

            return (
              <section key={course.courseCode}>
                <h2
                  style={{
                    fontSize: "22px",
                    fontWeight: 800,
                    color: "#0B4644",
                    lineHeight: 1.25,
                    letterSpacing: "-0.015em",
                    marginBottom: "14px",
                  }}
                >
                  {course.courseTitle}
                </h2>

                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {filteredTopics.map((topic) => {
                    const status = getTopicStatusLabel(topic.title, statusMap);
                    const savedSlideForTopic = loadSavedSlideIdx(activeTrack, selectedSubject, topic.id);
                    const isPausedTopic = savedSlideForTopic > 0;
                    const rawTopicStat = statusMap[String(topic.title || "").toLowerCase()];
                    const topicAcc =
                      rawTopicStat && rawTopicStat.total > 0
                        ? Math.round((rawTopicStat.correct / rawTopicStat.total) * 100)
                        : null;
                    const topicBarPct =
                      topicAcc !== null
                        ? Math.max(12, Math.min(100, topicAcc))
                        : isPausedTopic
                        ? Math.min(85, 22 + savedSlideForTopic * 20)
                        : 0;

                    return (
                      <div
                        key={topic.id}
                        className="cq-apple-card-interactive"
                        onClick={() => openTopicFlow(topic, course.courseCode)}
                        style={{
                          background: "#FFFFFF",
                          border: isPausedTopic
                            ? "1.5px solid #F2D794"
                            : "1px solid rgba(0, 0, 0, 0.04)",
                          borderRadius: "24px",
                          padding: "18px 18px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "14px",
                          cursor: "pointer",
                          boxShadow: "var(--cq-shadow-card)",
                          transition: "transform 140ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease, border-color 150ms ease",
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: "8px",
                              marginBottom: "8px",
                            }}
                          >
                            <span
                              style={{
                                fontSize: "13px",
                                fontWeight: 700,
                                color: "#56645E",
                                letterSpacing: "0.01em",
                              }}
                            >
                              {topic.id}
                            </span>

                            <span
                              style={{
                                background: isPausedTopic ? "#FDF3D7" : status.bg,
                                color: isPausedTopic ? "#0B4644" : status.fg,
                                border: `1px solid ${isPausedTopic ? "#F2D794" : status.border}`,
                                borderRadius: "999px",
                                padding: "2px 11px",
                                fontSize: "12px",
                                fontWeight: 800,
                              }}
                            >
                              {isPausedTopic ? `Paused · Slide ${savedSlideForTopic + 1}` : status.label}
                            </span>

                            {topicAcc !== null && (
                              <span
                                style={{
                                  fontSize: "12px",
                                  fontWeight: 800,
                                  color: topicAcc >= 70 ? "#16684A" : "#B45309",
                                }}
                              >
                                {topicAcc}%
                              </span>
                            )}
                          </div>

                          <div
                            style={{
                              fontSize: "17.5px",
                              fontWeight: 800,
                              color: "#0B4644",
                              lineHeight: 1.28,
                              letterSpacing: "-0.01em",
                            }}
                          >
                            {topic.title}
                          </div>

                          {/* Gamified Topic Mastery Micro-Bar */}
                          <div
                            aria-hidden="true"
                            style={{
                              width: "100%",
                              maxWidth: "240px",
                              height: "4.5px",
                              borderRadius: "999px",
                              background: "#ECF0EC",
                              overflow: "hidden",
                              marginTop: "10px",
                            }}
                          >
                            <div
                              style={{
                                width: `${topicBarPct}%`,
                                height: "100%",
                                borderRadius: "999px",
                                background:
                                  topicAcc !== null && topicAcc >= 70
                                    ? "linear-gradient(90deg, #16684A 0%, #229A6E 100%)"
                                    : "#FAB008",
                                transition: "width 300ms cubic-bezier(0.22, 1, 0.36, 1)",
                              }}
                            />
                          </div>
                        </div>

                        {/* Gold Pause Button when continuing an unfinished topic, else Play Button */}
                        {isPausedTopic ? (
                          <button
                            type="button"
                            aria-label={`Continue ${topic.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              openTopicFlow(topic, course.courseCode);
                            }}
                            style={{
                              width: "46px",
                              height: "46px",
                              borderRadius: "50%",
                              border: "none",
                              background: "#FAB008",
                              color: "#0B4644",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              cursor: "pointer",
                              flexShrink: 0,
                              boxShadow: "0 4px 12px rgba(250, 176, 8, 0.28)",
                            }}
                          >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                              <rect x="6" y="5" width="4.2" height="14" rx="1.6" fill="#0B4644" />
                              <rect x="13.8" y="5" width="4.2" height="14" rx="1.6" fill="#0B4644" />
                            </svg>
                          </button>
                        ) : (
                          <ClassicGoldPlayButton
                            label={`Study ${topic.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              openTopicFlow(topic, course.courseCode);
                            }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
