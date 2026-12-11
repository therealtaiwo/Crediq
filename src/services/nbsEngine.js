// ─── CREDIQ NBS v1.5 — RULE-BASED NEXT BEST SESSION & SMART ORCHESTRATION ──
// Source: CrediQ_NBS_v1_Implementation_Brief.docx + Product & Pedagogy Upgrades
// Pure, lightweight rule-based engine. No AI calls, no new tables, no mixed exam scores.
// Voiced directly in Q's personal first-person coaching voice.
//
// Priority Order:
//   1. CONTINUE_SESSION: Valid unfinished session (< 48h & relevant to configured exams)
//   2. REVIEW_TOPIC: Weak topic (recent topic accuracy < 55% with >= 2 attempts) -> Study / Guided fix
//   3. TEST_COURSE_UNIT: When a student has practised >= 2 topics in a course unit with >= 68% accuracy
//      and hasn't taken a Standard Test on that unit yet -> recommend a Course Unit Test (e.g. PHY 001 Test)
//   4. PRACTISE_THEORY (JUPEB): When a JUPEB subject has >= 2 MCQ sessions with >= 60% accuracy
//      and 0 Theory attempts -> Q recommends switching to JUPEB Theory Practice
//   5. SWITCH_SUBJECT: When the student has >= 2 sessions in one subject while another configured subject
//      has 0 sessions -> Q recommends balancing their readiness by starting the untouched subject
//   6. PRACTISE_TOPIC: Attempted topic with 55–74% accuracy or < 5 questions -> Guided Practice
//   7. START_NEXT_TOPIC: Current topic >= 75% accuracy -> advance to the next syllabus topic
//   8. START_STUDYING: First-time / insufficient history default

import { filterHistoryForTrack } from "./supabaseBridge.js";

const STALE_SESSION_MS = 48 * 60 * 60 * 1000; // 48 hours

// Sample starter topics per subject for step 4 / step 5 fallback
const STARTER_TOPICS = {
  Physics: [
    "Units, Measurements and Dimensions",
    "Scalars and Vectors",
    "Projectile Motion",
    "Circular Motion",
    "Newton's Laws and Linear Momentum",
  ],
  Chemistry: [
    "Atomic Structure and Bonding",
    "Mole and Chemical Combination",
    "Gas Laws and Kinetic Theory",
    "Acid-Base Neutralization",
    "Electrolysis",
  ],
  Biology: [
    "Plant and Animal Cell Structure",
    "Classification of Living Organisms",
    "Nutrition and Transport",
    "Inheritance and Genes",
    "Ecology",
  ],
  "Use of English": [
    "Comprehension and Summary",
    "Lexis and Structure",
    "Oral Forms and Phonetics",
    "The Lekki Headmaster",
  ],
  Mathematics: [
    "Sets, Operations and Venn Diagrams",
    "Indices and Logarithms",
    "Polynomials",
    "Differentiation",
    "Integration",
  ],
  Economics: [
    "Scarcity and Choice",
    "Demand, Supply and Price System",
    "Consumer Behaviour",
    "Production and Costs",
    "National Income",
  ],
  Government: [
    "Basic Political Concepts",
    "Constitution and Constitutionalism",
    "State Structure and Arms of Government",
    "Citizenship and Duties",
  ],
  Accounting: [
    "Bookkeeping and Trial Balance",
    "Bank Reconciliation",
    "Sole-Proprietor Financial Statements",
    "Manufacturing Accounts",
  ],
  "Principles of Accounts": [
    "Bookkeeping and Trial Balance",
    "Bank Reconciliation",
    "Sole-Proprietor Financial Statements",
  ],
  Commerce: ["Trade and Aids to Trade", "Business Units", "Money and Banking", "Marketing"],
  "Business Studies": [
    "Business and Its Environment",
    "Marketing Mix",
    "Management Functions",
    "Business Finance",
  ],
  "Literature in English": [
    "Drama Elements and Analysis",
    "Prose Fiction Analysis",
    "Poetic Devices and Forms",
    "Literary Appreciation",
  ],
  CRS: [
    "Creation and Covenant",
    "Monarchy in Israel",
    "Prophets and Social Justice",
    "The Synoptic Gospels",
  ],
  "Christian Religious Studies": [
    "Creation and Covenant",
    "Monarchy in Israel",
    "Prophets and Social Justice",
    "The Synoptic Gospels",
  ],
  Geography: [
    "Landforms and Rocks",
    "Weather and Climate",
    "Population and Settlement",
    "Map Reading",
  ],
  "Agricultural Science": [
    "Soil Science",
    "Crop Production",
    "Animal Husbandry",
    "Agricultural Economics",
  ],
};

// Primary JUPEB Course Unit codes for unit certification recommendations
const JUPEB_LEAD_COURSE_CODE = {
  Physics: "PHY 001",
  Chemistry: "CHM 001",
  Biology: "BIO 001",
  Mathematics: "MTH 001",
  Economics: "ECO 001",
  Government: "GOV 001",
  Accounting: "ACC 001",
  "Business Studies": "BUS 001",
  "Literature in English": "LIT 001",
  CRS: "CRS 001",
  "Christian Religious Studies": "CRS 001",
  Geography: "GEO 001",
  "Agricultural Science": "AGR 001",
};

const UNFINISHED_TASKS_KEY = "cq_unfinished_tasks_v1";

export function readUnfinishedTasks() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(UNFINISHED_TASKS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    const now = Date.now();
    return list.filter((item) => item && item.subject && now - (Number(item.updatedAt) || 0) <= 7 * 86400000);
  } catch {
    return [];
  }
}

export function recordUnfinishedTask(task) {
  if (typeof window === "undefined" || !task || !task.subject) return;
  try {
    const key = task.key || `${task.type || "study"}::${task.exam || "JUPEB"}::${task.subject}::${task.topicId || task.topicTitle || "general"}`;
    const list = readUnfinishedTasks().filter((t) => t.key !== key);
    list.unshift({
      ...task,
      key,
      updatedAt: Date.now(),
    });
    window.localStorage.setItem(UNFINISHED_TASKS_KEY, JSON.stringify(list.slice(0, 10)));
  } catch {}
}

export function clearUnfinishedTask(keyOrMatch) {
  if (typeof window === "undefined" || !keyOrMatch) return;
  try {
    const list = readUnfinishedTasks().filter((t) => {
      if (typeof keyOrMatch === "string") return t.key !== keyOrMatch;
      return !(t.subject === keyOrMatch.subject && (t.topicId === keyOrMatch.topicId || t.topicTitle === keyOrMatch.topicTitle));
    });
    window.localStorage.setItem(UNFINISHED_TASKS_KEY, JSON.stringify(list));
  } catch {}
}

export function getConfiguredExams(user) {
  const prep = String(user?.preparationMode || "").toUpperCase();
  const byTrack = user?.subjectsByTrack || {};
  const hasJamb = Array.isArray(byTrack.JAMB) && byTrack.JAMB.length > 0;
  const hasJupeb = Array.isArray(byTrack.JUPEB) && byTrack.JUPEB.length > 0;

  if (prep === "JAMB") return ["JAMB"];
  if (prep === "JUPEB") return ["JUPEB"];
  if (prep === "BOTH" && hasJamb && hasJupeb) return ["JUPEB", "JAMB"];

  if (hasJamb && hasJupeb) return ["JUPEB", "JAMB"];
  if (hasJamb) return ["JAMB"];
  if (hasJupeb) return ["JUPEB"];

  if (Array.isArray(user?.examTracks) && user.examTracks.length === 1) {
    return user.examTracks;
  }
  return [user?.examTrack || "JUPEB"];
}

export function getSubjectsForExam(user, examCode) {
  const byTrack = user?.subjectsByTrack || {};
  if (Array.isArray(byTrack[examCode]) && byTrack[examCode].length > 0) {
    return byTrack[examCode];
  }
  if ((user?.examTrack || "JUPEB") === examCode && Array.isArray(user?.subjects)) {
    return user.subjects;
  }
  return [];
}

/**
 * Computes the single Next Best Session recommendation across all configured exams.
 * Keeps JAMB and JUPEB academic evidence strictly separated while returning 1 winner.
 */
export function computeNextBestSession({ user, history = [], resumeSession = null }) {
  const configuredExams = getConfiguredExams(user);

  // ── 1. Check for a valid, non-stale unfinished session ────────────────────
  if (resumeSession && resumeSession.subject) {
    const savedAt = resumeSession.savedAt || resumeSession.timestamp || Date.now();
    const isFresh = Date.now() - Number(savedAt) <= STALE_SESSION_MS;
    const sessionExam =
      resumeSession.examTrack || user?.examTrack || configuredExams[0] || "JUPEB";
    if (isFresh && configuredExams.includes(sessionExam)) {
      const answeredCount =
        resumeSession.answeredCount || Object.keys(resumeSession.answers || {}).length || 0;
      const totalCount = resumeSession.total || resumeSession.questions?.length || 0;
      return {
        action: "CONTINUE_SESSION",
        exam: sessionExam,
        subject: resumeSession.subject,
        topic: resumeSession.topic || null,
        title: `Continue your ${resumeSession.subject} session`,
        reason: totalCount
          ? `${sessionExam} · ${resumeSession.subject} · You answered ${answeredCount} of ${totalCount}. Let's finish strong.`
          : `I saved your spot in ${sessionExam} ${resumeSession.subject} so you can finish right now.`,
        ctaLabel: "CONTINUE SESSION",
        speechText: "Let's finish\nwhat you started.",
        qPose: "helpful",
        targetId: resumeSession.id || "resume",
      };
    }
  }

  // ── 1b. Check for an unfinished Study topic (< 48h) so NBS resumes the exact slide ──
  const unfinishedList = readUnfinishedTasks().filter((t) => {
    const isFresh = Date.now() - (Number(t.updatedAt) || 0) <= STALE_SESSION_MS;
    return isFresh && (!t.exam || configuredExams.includes(t.exam));
  });
  if (unfinishedList.length > 0) {
    const latest = unfinishedList[0];
    const slideLabel =
      typeof latest.slideIdx === "number" && latest.slideIdx > 0
        ? `Slide ${latest.slideIdx + 1}${latest.totalSlides ? ` of ${latest.totalSlides}` : ""}`
        : "where you paused";
    return {
      action: "REVIEW_TOPIC",
      exam: latest.exam || configuredExams[0] || "JUPEB",
      subject: latest.subject,
      topic: latest.topicTitle || latest.topicId || null,
      slideIdx: typeof latest.slideIdx === "number" ? latest.slideIdx : 0,
      title: `Continue ${latest.topicTitle || latest.subject}`,
      reason: `${latest.exam || configuredExams[0]} · ${latest.subject} · Pick up right at ${slideLabel} so you finish this lesson cleanly.`,
      ctaLabel: "CONTINUE LESSON",
      speechText: "Pick up right\nwhere you left off.",
      qPose: "helpful",
      targetId: latest.key,
    };
  }

  // ── Gather per-exam topic & subject evidence strictly separated by exam ───
  const weakCandidates = [];
  const unitTestCandidates = [];
  const theoryCandidates = [];
  const neglectedSubjectCandidates = [];
  const practiceCandidates = [];
  const nextTopicCandidates = [];

  for (const examCode of configuredExams) {
    const examHistory = filterHistoryForTrack(history, examCode);
    const examSubjects = getSubjectsForExam(user, examCode);
    if (!examHistory.length) continue;

    const topicStats = {};
    const subjectStats = {};

    for (const sub of examSubjects) {
      subjectStats[sub] = {
        exam: examCode,
        subject: sub,
        sessions: 0,
        mcqSessions: 0,
        theorySessions: 0,
        standardTestSessions: 0,
        correct: 0,
        total: 0,
        solidTopicsCount: 0,
      };
    }

    for (const sess of examHistory) {
      const sub = sess.subject;
      if (!sub || (examSubjects.length > 0 && !examSubjects.includes(sub))) continue;
      if (!subjectStats[sub]) {
        subjectStats[sub] = {
          exam: examCode,
          subject: sub,
          sessions: 0,
          mcqSessions: 0,
          theorySessions: 0,
          standardTestSessions: 0,
          correct: 0,
          total: 0,
          solidTopicsCount: 0,
        };
      }
      subjectStats[sub].sessions += 1;
      if (sess.mode === "theory") {
        subjectStats[sub].theorySessions += 1;
      } else {
        subjectStats[sub].mcqSessions += 1;
      }
      if (sess.mode === "quick" || sess.mode === "full") {
        subjectStats[sub].standardTestSessions += 1;
      }
      subjectStats[sub].correct += Number(sess.score || 0);
      subjectStats[sub].total += Number(sess.total || 0);

      const qResults = Array.isArray(sess.questionResults) ? sess.questionResults : [];
      for (const r of qResults) {
        if (!r?.topic) continue;
        const key = `${examCode}::${sub}::${r.topic}`;
        if (!topicStats[key]) {
          topicStats[key] = {
            exam: examCode,
            subject: sub,
            topic: r.topic,
            correct: 0,
            total: 0,
            lastDate: sess.date || new Date().toISOString(),
          };
        }
        topicStats[key].total += 1;
        if (r.correct) topicStats[key].correct += 1;
      }
    }

    for (const stat of Object.values(topicStats)) {
      const acc = Math.round((stat.correct / stat.total) * 100);
      if (stat.total >= 2 && acc < 55) {
        weakCandidates.push({
          ...stat,
          accuracy: acc,
          priorityScore: (55 - acc) * Math.log(stat.total + 1),
        });
      } else if (acc < 75 || stat.total < 5) {
        practiceCandidates.push({
          ...stat,
          accuracy: acc,
          priorityScore: 75 - acc + (5 - Math.min(5, stat.total)) * 5,
        });
      } else {
        if (subjectStats[stat.subject]) {
          subjectStats[stat.subject].solidTopicsCount += 1;
        }
        const starterList = STARTER_TOPICS[stat.subject] || [];
        const idx = starterList.findIndex(
          (t) => t.toLowerCase() === stat.topic.toLowerCase()
        );
        const nextTopic =
          idx >= 0 && idx + 1 < starterList.length
            ? starterList[idx + 1]
            : starterList[0] || null;
        if (nextTopic && nextTopic.toLowerCase() !== stat.topic.toLowerCase()) {
          nextTopicCandidates.push({
            exam: examCode,
            subject: stat.subject,
            topic: nextTopic,
            completedTopic: stat.topic,
            accuracy: acc,
          });
        }
      }
    }

    // Smart Orchestration Checks per Subject in this Exam
    const activeSubjectsWithWork = Object.values(subjectStats).filter((s) => s.sessions > 0);
    const untouchedSubjects = Object.values(subjectStats).filter((s) => s.sessions === 0);

    for (const sStat of activeSubjectsWithWork) {
      const subAcc =
        sStat.total > 0 ? Math.round((sStat.correct / sStat.total) * 100) : 0;

      // Course Unit Test Trigger: >= 2 solid topics or >= 2 practice sessions with >= 68% accuracy & 0 standard tests
      if (
        (sStat.solidTopicsCount >= 2 || sStat.mcqSessions >= 2) &&
        subAcc >= 68 &&
        sStat.standardTestSessions === 0
      ) {
        const unitLabel =
          examCode === "JUPEB"
            ? JUPEB_LEAD_COURSE_CODE[sStat.subject] || `${sStat.subject} Unit 1`
            : `${sStat.subject} Section 1`;
        unitTestCandidates.push({
          exam: examCode,
          subject: sStat.subject,
          unitLabel,
          accuracy: subAcc,
        });
      }

      // JUPEB Theory Switch Trigger: JUPEB student has >= 2 MCQ sessions with >= 60% accuracy, 0 theory sessions
      if (
        examCode === "JUPEB" &&
        sStat.mcqSessions >= 2 &&
        subAcc >= 60 &&
        sStat.theorySessions === 0
      ) {
        theoryCandidates.push({
          exam: "JUPEB",
          subject: sStat.subject,
          accuracy: subAcc,
        });
      }
    }

    // Subject Rotation Balance Trigger: student has done >= 2 sessions in this exam, but left a configured subject untouched
    if (examHistory.length >= 2 && untouchedSubjects.length > 0) {
      const targetSub = untouchedSubjects[0].subject;
      neglectedSubjectCandidates.push({
        exam: examCode,
        subject: targetSub,
        topic: (STARTER_TOPICS[targetSub] || [])[0] || null,
      });
    }
  }

  // ── 2. Review a weak topic (< 55% accuracy) ───────────────────────────────
  if (weakCandidates.length > 0) {
    weakCandidates.sort((a, b) => b.priorityScore - a.priorityScore);
    const w = weakCandidates[0];
    return {
      action: "REVIEW_TOPIC",
      exam: w.exam,
      subject: w.subject,
      topic: w.topic,
      title: `Fix ${w.topic}`,
      reason: `${w.exam} · ${w.subject} · You scored ${w.accuracy}% here recently. Let's review the core concept together so it stops costing you marks.`,
      ctaLabel: "REVIEW WITH Q",
      speechText: "Let's fix this\ntopic together.",
      qPose: "supportive",
      targetId: `${w.exam}-${w.subject}-${w.topic}`,
    };
  }

  // ── 3. Certify a Course Unit with a Standard Test ─────────────────────────
  if (unitTestCandidates.length > 0) {
    const u = unitTestCandidates[0];
    return {
      action: "TEST_COURSE_UNIT",
      exam: u.exam,
      subject: u.subject,
      topic: null,
      title: `Take ${u.unitLabel} Test`,
      reason: `${u.exam} · ${u.subject} · You're averaging ${u.accuracy}% in practice! Let's run a timed Standard Test on ${u.unitLabel} to lock in your readiness.`,
      ctaLabel: "START UNIT TEST",
      speechText: "You're ready to\ntest this unit!",
      qPose: "proud",
      targetId: `${u.exam}-${u.subject}-unittest`,
    };
  }

  // ── 4. Switch to JUPEB Theory Practice when MCQs are solid ────────────────
  if (theoryCandidates.length > 0) {
    const t = theoryCandidates[0];
    return {
      action: "PRACTISE_THEORY",
      exam: "JUPEB",
      subject: t.subject,
      topic: null,
      title: `Try ${t.subject} Theory`,
      reason: `JUPEB · ${t.subject} · Your objective accuracy (${t.accuracy}%) is solid. Since JUPEB grades heavily on written derivations and essays, let's practise a Theory question.`,
      ctaLabel: "PRACTISE THEORY",
      speechText: "Time to sharpen\nyour written theory.",
      qPose: "attentive",
      targetId: `JUPEB-${t.subject}-theory`,
    };
  }

  // ── 5. Rotate to an untouched configured subject ──────────────────────────
  if (neglectedSubjectCandidates.length > 0) {
    const neg = neglectedSubjectCandidates[0];
    return {
      action: "SWITCH_SUBJECT",
      exam: neg.exam,
      subject: neg.subject,
      topic: neg.topic,
      title: `Start ${neg.subject}`,
      reason: `${neg.exam} · I noticed we haven't touched ${neg.subject} yet. Let's cover ${neg.topic || "the first topic"} today so all your subjects grow evenly.`,
      ctaLabel: "START SUBJECT",
      speechText: `Let's give ${neg.subject}\nsome love today.`,
      qPose: "helpful",
      targetId: `${neg.exam}-${neg.subject}`,
    };
  }

  // ── 6. Practise a topic that needs more question practice (55–74%) ────────
  if (practiceCandidates.length > 0) {
    practiceCandidates.sort((a, b) => b.priorityScore - a.priorityScore);
    const p = practiceCandidates[0];
    return {
      action: "PRACTISE_TOPIC",
      exam: p.exam,
      subject: p.subject,
      topic: p.topic,
      title: `Practise ${p.topic}`,
      reason: `${p.exam} · ${p.subject} · You're at ${p.accuracy}% here. A quick guided practice session with my hints will push this past 75%.`,
      ctaLabel: "START PRACTICE",
      speechText: "A quick practice\nwill lock this in.",
      qPose: "helpful",
      targetId: `${p.exam}-${p.subject}-${p.topic}`,
    };
  }

  // ── 7. Start the next topic when current topic is completed (>= 75%) ──────
  if (nextTopicCandidates.length > 0) {
    const n = nextTopicCandidates[0];
    return {
      action: "START_NEXT_TOPIC",
      exam: n.exam,
      subject: n.subject,
      topic: n.topic,
      title: `Start ${n.topic}`,
      reason: `${n.exam} · ${n.subject} · You mastered ${n.completedTopic} (${n.accuracy}%). I've queued up the next syllabus topic for you.`,
      ctaLabel: "START STUDYING",
      speechText: "You're ready for\nthe next topic.",
      qPose: "proud",
      targetId: `${n.exam}-${n.subject}-${n.topic}`,
    };
  }

  // ── 8. Default / Insufficient history: matches Home screenshot verbatim ────
  const defaultExam = user?.examTrack || configuredExams[0] || "JAMB";
  const defaultSubjects = getSubjectsForExam(user, defaultExam);
  const firstSubject = defaultSubjects[0] || "Physics";

  return {
    action: "START_STUDYING",
    exam: defaultExam,
    subject: firstSubject,
    topic: (STARTER_TOPICS[firstSubject] || [])[0] || null,
    title: "Start studying",
    reason: "Choose a subject and we’ll take it from there.",
    ctaLabel: "START STUDYING",
    speechText: "Ready when\nyou are.",
    qPose: "helpful",
    targetId: `${defaultExam}-${firstSubject}`,
  };
}

/**
 * Generates live, personalized Q notifications for the Home Notification Bell Drawer.
 */
export function buildQNotifications({ user, history = [], nbs = null }) {
  const configured = getConfiguredExams(user);
  const activeExam = user?.examTrack || configured[0] || "JAMB";
  const subjects = getSubjectsForExam(user, activeExam);
  const examHistory = filterHistoryForTrack(history, activeExam);
  const firstName =
    user?.name && user.name !== "Learner" && user.name !== "Student"
      ? user.name.split(" ")[0]
      : "Scholar";

  const items = [];

  // 1. Primary NBS Action Notification
  if (nbs) {
    items.push({
      id: "nbs-today",
      tag: "Q’S NEXT MOVE",
      tagColor: "#FAB008",
      title: nbs.title,
      body: nbs.reason,
      ctaLabel: nbs.ctaLabel || "Start Now",
      actionType: "NBS",
      unread: true,
      timeLabel: "Just now",
    });
  }

  // 2. Untouched subjects check
  const practicedSubs = new Set(examHistory.map((h) => h.subject));
  const untouched = subjects.filter((s) => !practicedSubs.has(s));
  if (untouched.length > 0 && examHistory.length > 0) {
    items.push({
      id: "untouched-sub",
      tag: "SUBJECT BALANCE",
      tagColor: "#16684A",
      title: `Don't leave ${untouched[0]} behind`,
      body: `Hey ${firstName}, you haven't recorded a ${activeExam} session in ${untouched.slice(0, 2).join(" or ")} yet. Starting early prevents exam-week panic.`,
      ctaLabel: `Open ${untouched[0]}`,
      subject: untouched[0],
      actionType: "STUDY_SUBJECT",
      unread: true,
      timeLabel: "Today",
    });
  }

  // 3. Streak & habit nudge
  const streakDays = Number(user?.streak || 0);
  items.push({
    id: "streak-nudge",
    tag: "DAILY MOMENTUM",
    tagColor: "#0B4644",
    title:
      streakDays > 0
        ? `Keep your ${streakDays}-day streak alive!`
        : `Start your Day 1 study streak, ${firstName}`,
    body:
      "Students who complete just one 15-minute Guided Practice or Study lesson daily score up to 34% higher on exam day.",
    ctaLabel: "Go to Tests",
    actionType: "OPEN_TESTS",
    unread: false,
    timeLabel: "Daily reminder",
  });

  // 4. Dual-exam reminder if preparing for both
  if (configured.length > 1) {
    items.push({
      id: "dual-track-sync",
      tag: "SHARED FOUNDATION",
      tagColor: "#16684A",
      title: "Your JAMB & JUPEB tracks are protected",
      body: "I keep your UTME 400-scale scores and JUPEB 15-point A-Level grades completely separate while linking shared concepts in Study.",
      ctaLabel: "Check Progress",
      actionType: "OPEN_PROGRESS",
      unread: false,
      timeLabel: "System active",
    });
  }

  return items;
}

/**
 * Formats the exam combination pill label on Home to match the reference screenshots:
 * - Single exam: "JAMB · 4 subjects" or "JUPEB · 3 subjects"
 * - Both exams: "JUPEB + JAMB · 4 subjects" or "JAMB + JUPEB · 5 subjects"
 */
export function formatHomeExamPill(user) {
  const byTrack = user?.subjectsByTrack || {};
  const jambSubs = Array.isArray(byTrack.JAMB) ? byTrack.JAMB : [];
  const jupebSubs = Array.isArray(byTrack.JUPEB) ? byTrack.JUPEB : [];
  const configured = getConfiguredExams(user);
  const hasJamb = configured.includes("JAMB") || jambSubs.length > 0;
  const hasJupeb = configured.includes("JUPEB") || jupebSubs.length > 0;

  if (hasJamb && hasJupeb) {
    const uniqueSubjects = getUniqueConfiguredSubjects(user);
    const count = uniqueSubjects.length || 4;
    const orderLabel = user?.examTrack === "JAMB" ? "JAMB + JUPEB" : "JUPEB + JAMB";
    return `${orderLabel} · ${count} subject${count === 1 ? "" : "s"}`;
  }

  const singleExam = hasJamb ? "JAMB" : "JUPEB";
  const subs = getSubjectsForExam(user, singleExam);
  const count = subs.length || (singleExam === "JAMB" ? 4 : 3);
  return `${singleExam} · ${count} subject${count === 1 ? "" : "s"}`;
}

/**
 * Returns the unique ordered list of subjects configured across the user's exam(s)
 * for display in the "Your subjects" 2-column grid on Home.
 */
export function getUniqueConfiguredSubjects(user) {
  const byTrack = user?.subjectsByTrack || {};
  const configured = getConfiguredExams(user);
  const activeTrack = user?.examTrack || configured[0] || "JAMB";

  const orderedTracks =
    activeTrack === "JAMB"
      ? ["JAMB", "JUPEB"].filter((t) => configured.includes(t) || byTrack[t]?.length > 0)
      : ["JUPEB", "JAMB"].filter((t) => configured.includes(t) || byTrack[t]?.length > 0);

  const seen = new Set();
  const result = [];

  for (const tr of orderedTracks) {
    const list =
      Array.isArray(byTrack[tr]) && byTrack[tr].length > 0
        ? byTrack[tr]
        : tr === activeTrack && Array.isArray(user?.subjects)
        ? user.subjects
        : [];
    for (const s of list) {
      if (s && !seen.has(s)) {
        seen.add(s);
        result.push(s);
      }
    }
  }

  if (result.length === 0 && Array.isArray(user?.subjects)) {
    return user.subjects;
  }

  return result;
}
