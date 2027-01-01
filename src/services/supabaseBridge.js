/**
 * CrediQ — Supabase Frontend Bridge (`src/services/supabaseBridge.js`)
 *
 * Connects the CrediQ UI directly to the existing CREDIQ Supabase database:
 *   - Auth & Identity: Supabase Auth + `learner_profiles` + `register_current_auth_identities()`
 *   - Multi-Exam Learning Paths: `learning_paths` (`JUPEB`, `JAMB`, or both under one account) + `ftux_journey_snapshots`
 *   - Entitlements: `entitlements` (active premium expiry validation) + founder auto-recognition
 *   - Question Bank: `get_published_questions_for_subject_v1` RPC (normalizing JAMB & JUPEB MCQs + JUPEB Structured Theory)
 *   - Per-Exam Sessions & Progress: `learning_sessions` (isolated by `examCode` / `learningPathId` in `provenance`)
 *   - Per-Exam Mastery: `student_mastery`
 *   - AI Tutor & Theory Caches: `ai_tutor_usage` (`increment_ai_tutor_usage_v1`), `question_ai_cache`, `topic_notes`
 *   - Referrals: `referrals` + `attribute_referral_signup_v1`
 */

import supabase from "../config/supabase.js";
import { resolveDiagramUrl, resolveDiagramRef } from "../data/diagramManifest.js";
import {
  SUPABASE_EXAM_IDS,
  EXAM_ID_TO_CODE,
  toCanonicalSubjectCode,
  isSubjectSupportedForExam,
  subjectNamesToSupabaseIds,
  supabaseIdsToSubjectNames,
  getExamConfig,
  getDaysUntilExam,
} from "../config/examConfig.js";

const FOUNDER_EMAILS = ["taiwooloyedewrites@gmail.com", "favourwrites@gmail.com"];
const ACTIVE_TRACK_STORAGE_KEY = "cq_active_exam_track_v1";

function isFounderEmail(email) {
  return Boolean(email && FOUNDER_EMAILS.includes(String(email).trim().toLowerCase()));
}

export function getStoredActiveTrack() {
  if (typeof window === "undefined") return null;
  try {
    const val = window.localStorage.getItem(ACTIVE_TRACK_STORAGE_KEY);
    return val === "JAMB" || val === "JUPEB" ? val : null;
  } catch {
    return null;
  }
}

export function setStoredActiveTrack(track) {
  if (typeof window === "undefined") return;
  try {
    if (track === "JAMB" || track === "JUPEB") {
      window.localStorage.setItem(ACTIVE_TRACK_STORAGE_KEY, track);
    }
  } catch {}
}

function stripHtmlTags(html) {
  if (!html) return "";
  return String(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/gi, "&")
    .replace(/&nbsp;/gi, " ")
    .replace(/&rarr;|&#8594;|&#x2192;/gi, "→")
    .replace(/&larr;|&#8592;|&#x2190;/gi, "←")
    .replace(/&harr;|&rlhar;|&rightleftharpoons;|&#8652;/gi, "⇌")
    .replace(/&deg;/gi, "°")
    .replace(/&times;/gi, "×")
    .replace(/&divide;/gi, "÷")
    .replace(/&plusmn;/gi, "±")
    .replace(/&le;/gi, "≤")
    .replace(/&ge;/gi, "≥")
    .replace(/&ne;/gi, "≠")
    .replace(/&asymp;/gi, "≈")
    .replace(/&infin;/gi, "∞")
    .replace(/&radic;/gi, "√")
    .replace(/&pi;/gi, "π")
    .replace(/&theta;/gi, "θ")
    .replace(/&alpha;/gi, "α")
    .replace(/&beta;/gi, "β")
    .replace(/&gamma;/gi, "γ")
    .replace(/&Delta;/g, "Δ")
    .replace(/&Omega;/g, "Ω")
    .replace(/&mu;/gi, "μ")
    .replace(/&lambda;/gi, "λ")
    .replace(/&mdash;/gi, "—")
    .replace(/&ndash;/gi, "–")
    .replace(/&rsquo;|&lsquo;|&#39;/gi, "'")
    .replace(/&ldquo;|&rdquo;|&quot;/gi, '"')
    .replace(/&hellip;/gi, "…")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\u00c2\u00a0/g, " ")
    .replace(/Â\s/g, " ")
    .replace(/Â(?=[&\\,;:\)\]\}])/g, "")
    .replace(/Â/g, "")
    .trim();
}

function getQuestionDiagramUrls(payload, row) {
  const fromRef = resolveDiagramRef(payload?.renderContent?.diagramRef);
  if (fromRef.length) return fromRef;
  const legacyUrl = resolveDiagramUrl(row?.assetPath) || row?.assetPath || null;
  return legacyUrl ? [legacyUrl] : [];
}

/**
 * Normalizes a canonical question row from `get_published_questions_for_subject_v1`
 * into the exact question shape expected by CrediQ's ExamScreen, DrillScreen, TutorScreen,
 * TheoryScreen, ResultsScreen, and MistakesScreen.
 */
export function normalizeSupabaseQuestion(row, fallbackUiSubject = "") {
  if (!row) return null;
  const payload = row.contentPayload || {};
  const rawEv = row.rawEvidence || {};
  const examCode = row.examCode || "JUPEB";
  const uiSubject = fallbackUiSubject || row.subjectName || "";
  const isStructured = row.responseFormat === "STRUCTURED" || (Array.isArray(payload.structuredParts) && payload.structuredParts.length > 0);
  // Resolve diagrams for both Structured Theory and Objective questions.
  const diagramUrls = getQuestionDiagramUrls(payload, row);
  const primaryDiagramUrl = diagramUrls[0] || null;

  // Build stimulus passage prefix if linked (JAMB Comprehension / Cloze / Literary extract)
  let stimulusText = "";
  if (row.stimulus && row.stimulus.text) {
    stimulusText = stripHtmlTags(row.stimulus.text);
  }

  const rawPrompt = stripHtmlTags(payload.prompt || "");
  const fullQuestionText = stimulusText
    ? `${stimulusText}\n\n${rawPrompt}`
    : rawPrompt;

  if (isStructured) {
    // JUPEB Structured Theory question
    const rawParts = Array.isArray(payload.structuredParts) ? payload.structuredParts : [];
    const rubricArr = Array.isArray(row.canonicalAnswer?.value) ? row.canonicalAnswer.value : [];
    const subQuestions = rawParts.map((part, idx) => {
      const partLabel = part.responseConstraints?.part || rubricArr[idx]?.part || String.fromCharCode(97 + idx);
      const modelAns =
        part.responseConstraints?.modelAnswer ||
        rubricArr.find((r) => r.part === partLabel)?.answerGuide ||
        rubricArr[idx]?.answerGuide ||
        "";
      return {
        label: `(${partLabel})`,
        part: partLabel,
        question: stripHtmlTags(part.prompt || ""),
        marks: Number(part.marks) || 0,
        markingGuide: stripHtmlTags(modelAns),
        modelAnswer: stripHtmlTags(modelAns),
      };
    });

    const combinedGuide = subQuestions
      .map((sq) => `${sq.label} [${sq.marks} marks]: ${sq.markingGuide}`)
      .join("\n\n");

    const courseMatch = rawPrompt.match(/^([A-Z]{3}\s*\d{3})\s*[:\-–]\s*(.+)$/i);
    const courseCode = rawEv.paper || (courseMatch ? courseMatch[1].toUpperCase() : null);
    const topicLabel = row.topicName || rawEv.paperName || (courseMatch ? courseMatch[2].trim() : rawPrompt) || "Theory";

    return {
      id: row.id,
      revisionId: row.revisionId,
      examTrack: examCode,
      examType: "THEORY",
      type: "theory",
      subject: uiSubject,
      topic: topicLabel,
      courseCode,
      year: row.sourceYear || 2024,
      number: Number(row.sourceNumber) || 1,
      totalMarks: Number(row.marks) || subQuestions.reduce((acc, s) => acc + (s.marks || 0), 0) || 15,
      question: rawPrompt,
      subQuestions,
      markingGuide: combinedGuide || row.explanation || "",
      modelAnswer: combinedGuide || row.explanation || "",
      hasDiagram: Boolean(rawEv.hasDiagram || diagramUrls.length),
      diagramStatus: rawEv.diagramStatus || (diagramUrls.length ? "available" : "none"),
      imageUrl: primaryDiagramUrl,
      diagramUrl: primaryDiagramUrl,
      diagramUrls: diagramUrls.length > 1 ? diagramUrls : null,
    };
  }

  // Objective Multiple Choice Question (JAMB or JUPEB)
  const rawOptions = Array.isArray(payload.options)
    ? [...payload.options].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    : [];

  const optionsObj = {};
  const letterKeys = ["A", "B", "C", "D", "E"];
  const optionIdToLetter = {};

  rawOptions.forEach((opt, idx) => {
    const key = (opt.key && letterKeys.includes(String(opt.key).toUpperCase()))
      ? String(opt.key).toUpperCase()
      : letterKeys[idx] || String.fromCharCode(65 + idx);
    const cleanedOpt = stripHtmlTags(opt.content || "").trim();
    if (cleanedOpt) {
      optionsObj[key] = cleanedOpt;
    }
    if (opt.id) {
      optionIdToLetter[opt.id] = key;
    }
  });

  // Guard against malformed/corrupted database options (e.g. "A", ":", "C", ",")
  const optEntries = Object.entries(optionsObj);
  const garbageCount = optEntries.filter(([k, v]) => {
    const t = String(v || "").trim();
    return !t || t === k || /^[:;.,\-_]+$/.test(t);
  }).length;
  if (optEntries.length < 3 || garbageCount >= 2) {
    return null;
  }

  // Resolve canonical answer letter ("A" | "B" | "C" | "D")
  let answerLetter = "A";
  const ansVal = row.canonicalAnswer?.value;
  const ansKind = row.canonicalAnswer?.kind;
  if (Array.isArray(ansVal) && ansVal.length > 0) {
    const first = String(ansVal[0]);
    if (ansKind === "OPTION_IDS" || optionIdToLetter[first]) {
      answerLetter = optionIdToLetter[first] || "A";
    } else if (letterKeys.includes(first.toUpperCase())) {
      answerLetter = first.toUpperCase();
    }
  } else if (typeof ansVal === "string" && letterKeys.includes(ansVal.toUpperCase())) {
    answerLetter = ansVal.toUpperCase();
  }

  // Determine readable topic name
  let topic = row.topicName || "";
  if (!topic) {
    if (row.workTitle) {
      topic = row.workTitle;
    } else if (row.pedagogicalSubtype && !row.pedagogicalSubtype.endsWith("_GENERAL") && row.pedagogicalSubtype !== "JUPEB_OBJECTIVE") {
      topic = row.pedagogicalSubtype
        .replace(/_/g, " ")
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase());
    } else {
      topic = "General";
    }
  }

  return {
    id: row.id,
    revisionId: row.revisionId,
    examTrack: examCode,
    examType: "OBJ",
    subject: uiSubject,
    topic,
    year: row.sourceYear || 2024,
    question: fullQuestionText,
    passage: stimulusText || null,
    options: optionsObj,
    correctAnswer: answerLetter,
    answer: answerLetter,
    explanation: stripHtmlTags(row.explanation || `The correct answer is ${answerLetter}: ${optionsObj[answerLetter] || ""}`),
    difficulty: rawEv.legacyCleansing?.difficulty || "medium",
    hasDiagram: Boolean(rawEv.hasDiagram || diagramUrls.length),
    diagramStatus: rawEv.diagramStatus || (diagramUrls.length ? "available" : "none"),
    imageUrl: primaryDiagramUrl,
    diagramUrl: primaryDiagramUrl,
    diagramUrls: diagramUrls.length > 1 ? diagramUrls : null,
    workTitle: row.workTitle || null,
  };
}

// In-memory question cache per `${examTrack}:${subjectName}` for instant switching
const memoryQuestionCache = new Map();
// Share one pending RPC per exam + subject so overlapping screen loads do not
// fan out duplicate full-question-bank queries against Supabase.
const inFlightQuestionFetches = new Map();

/**
 * Submits a learner-reported question issue to the canonical Supabase content review queue.
 */
export async function submitQuestionIssueToSupabase(question, user, report) {
  if (!question?.revisionId) {
    throw new Error("This question is missing its revision reference. Please report this question from the question screen.");
  }
  const { data, error } = await supabase.rpc("submit_question_issue_v1", {
    p_question_revision_id: question.revisionId,
    p_external_content_id: question.id ? String(question.id) : "",
    p_reason: report?.reason || "Other",
    p_note: report?.note || "",
    p_question_text: question.question || question.q || "",
    p_subject: question.subject || "",
    p_topic: question.topic || "",
    p_exam_track: question.examTrack || user?.activeExamTrack || "",
  });
  if (error) {
    console.error("[Supabase question report]", error.message);
    throw new Error(error.message || "Could not submit your report. Please try again.");
  }
  if (!data) throw new Error("Supabase did not confirm the report. Please try again.");
  return data;
}

export async function fetchQuestionsFromSupabase(uiSubject, examTrack = "JUPEB") {
  const track = examTrack === "JAMB" ? "JAMB" : "JUPEB";
  const canonicalCode = toCanonicalSubjectCode(uiSubject);
  if (!canonicalCode) return [];
  if (!isSubjectSupportedForExam(uiSubject, track)) {
    const unsupportedError = new Error(String(uiSubject) + " is not currently supported for " + track);
    unsupportedError.name = "UnsupportedExamSubjectError";
    unsupportedError.code = "UNSUPPORTED_EXAM_SUBJECT";
    unsupportedError.examTrack = track;
    unsupportedError.subjectCode = canonicalCode;
    throw unsupportedError;
  }

  const cacheKey = `${track}:${uiSubject}`;
  if (memoryQuestionCache.has(cacheKey)) {
    return memoryQuestionCache.get(cacheKey);
  }
  if (inFlightQuestionFetches.has(cacheKey)) {
    return inFlightQuestionFetches.get(cacheKey);
  }

  const fetchPromise = (async () => {
  let rpcRes = await supabase.rpc("get_published_questions_for_subject_v1", {
    p_exam_code: track,
    p_subject_code: canonicalCode,
  });

  // One automatic retry after 1.2s for transient Nigerian mobile data drops ("Failed to fetch")
  if (rpcRes.error && /failed to fetch|network|load failed|timeout/i.test(String(rpcRes.error.message || ""))) {
    await new Promise((r) => setTimeout(r, 1200));
    rpcRes = await supabase.rpc("get_published_questions_for_subject_v1", {
      p_exam_code: track,
      p_subject_code: canonicalCode,
    });
  }
  const { data, error } = rpcRes;

  // Do not turn transport/RPC failures into an empty question bank. The caller
  // needs the original error so monitoring can distinguish a failed fetch from
  // a genuinely empty or malformed response.
  if (error) {
    const fetchError = new Error(error.message || `Question RPC failed for ${track} ${canonicalCode}`);
    fetchError.name = "QuestionRpcError";
    fetchError.code = error.code || "QUESTION_RPC_ERROR";
    fetchError.details = error.details || null;
    fetchError.hint = error.hint || null;
    fetchError.examTrack = track;
    fetchError.subjectCode = canonicalCode;
    throw fetchError;
  }

  // PostgREST should return the JSONB array produced by this RPC. If its shape
  // changes, fail loudly with safe shape metadata instead of silently caching [].
  if (!Array.isArray(data)) {
    const responseType = data === null ? "null" : Array.isArray(data) ? "array" : typeof data;
    const responseKeys = data && typeof data === "object" ? Object.keys(data).slice(0, 12) : [];
    const shapeError = new Error(`Unexpected question RPC response: expected array, received ${responseType}`);
    shapeError.name = "QuestionResponseShapeError";
    shapeError.code = "QUESTION_RESPONSE_NOT_ARRAY";
    shapeError.examTrack = track;
    shapeError.subjectCode = canonicalCode;
    shapeError.responseType = responseType;
    shapeError.responseKeys = responseKeys;
    throw shapeError;
  }

  const normalized = [];
  let rejectedCount = 0;
  for (const row of data) {
    try {
      const question = normalizeSupabaseQuestion(row, uiSubject);
      if (question) normalized.push(question);
      else rejectedCount += 1;
    } catch (normalizationError) {
      rejectedCount += 1;
      console.warn("[Supabase Question Normalize] A question row could not be normalized:", normalizationError);
    }
  }

  if (data.length > 0 && normalized.length === 0) {
    const normalizeError = new Error(`All ${data.length} returned question rows were rejected during normalization`);
    normalizeError.name = "QuestionNormalizationError";
    normalizeError.code = "ALL_QUESTIONS_REJECTED";
    normalizeError.examTrack = track;
    normalizeError.subjectCode = canonicalCode;
    normalizeError.rawCount = data.length;
    normalizeError.rejectedCount = rejectedCount;
    throw normalizeError;
  }

  if (normalized.length > 0) {
    memoryQuestionCache.set(cacheKey, normalized);
  }
  return normalized;
  })();

  inFlightQuestionFetches.set(cacheKey, fetchPromise);
  try {
    return await fetchPromise;
  } finally {
    if (inFlightQuestionFetches.get(cacheKey) === fetchPromise) {
      inFlightQuestionFetches.delete(cacheKey);
    }
  }
}

/**
 * Loads a learner's full multi-exam profile, active entitlements, learning paths,
 * mastery states, and session history from Supabase and returns the exact user object
 * shape expected by CrediQ's screens.
 */
export async function loadLearnerFullState(authUser) {
  if (!authUser || !authUser.id) return null;
  const uid = authUser.id;
  const email = authUser.email || "";

  // Fetch profile, learning_paths, entitlements, mastery, and sessions in parallel
  const [profileRes, pathsRes, entRes, masteryRes, sessionsRes, aiUsageRes] = await Promise.all([
    supabase.from("learner_profiles").select("*").eq("id", uid).maybeSingle(),
    supabase.from("learning_paths").select("*").eq("learner_id", uid).eq("status", "ACTIVE").order("created_at", { ascending: true }),
    supabase.from("entitlements").select("*").eq("learner_id", uid).eq("status", "active").order("created_at", { ascending: false }),
    supabase.from("student_mastery").select("*").eq("learner_id", uid),
    supabase.from("learning_sessions").select("*").eq("learner_id", uid).order("started_at", { ascending: false }).limit(250),
    supabase
      .from("ai_tutor_usage")
      .select("usage_count")
      .eq("learner_id", uid)
      .eq("usage_date", new Date().toISOString().slice(0, 10))
      .maybeSingle(),
  ]);

  const profile = profileRes.data;
  if (!profile) {
    return null; // Signals caller to run createLearnerDoc
  }

  // Ensure auth identities are registered (non-blocking)
  supabase.rpc("register_current_auth_identities").catch(() => {});

  // 1. Resolve learning paths (JUPEB, JAMB, or BOTH)
  const activePaths = Array.isArray(pathsRes.data) ? pathsRes.data : [];
  const subjectsByTrack = { JUPEB: [], JAMB: [] };
  const learningPathIds = { JUPEB: null, JAMB: null };
  const trackOrder = [];

  for (const lp of activePaths) {
    const code = EXAM_ID_TO_CODE[lp.exam_id] || (lp.exam_id === SUPABASE_EXAM_IDS.JAMB ? "JAMB" : "JUPEB");
    if (code === "JUPEB" || code === "JAMB") {
      if (!trackOrder.includes(code)) trackOrder.push(code);
      learningPathIds[code] = lp.id;
      const mappedNames = supabaseIdsToSubjectNames(lp.subject_ids || [], code);
      if (mappedNames.length > 0) {
        subjectsByTrack[code] = mappedNames;
      }
    }
  }

  // Fallback to learner_profiles.subjects JSONB ONLY if learning_paths wasn't populated yet
  // (never resurrect a PAUSED/unselected track's old subjects when activePaths already defines the user's tracks!)
  const rawProfileSubjects = profile.subjects;
  const hasActivePaths = activePaths.length > 0;
  if (rawProfileSubjects && typeof rawProfileSubjects === "object" && !Array.isArray(rawProfileSubjects)) {
    if (Array.isArray(rawProfileSubjects.JUPEB) && subjectsByTrack.JUPEB.length === 0 && (!hasActivePaths || trackOrder.includes("JUPEB"))) {
      subjectsByTrack.JUPEB = rawProfileSubjects.JUPEB;
      if (!trackOrder.includes("JUPEB") && subjectsByTrack.JUPEB.length > 0) trackOrder.push("JUPEB");
    }
    if (Array.isArray(rawProfileSubjects.JAMB) && subjectsByTrack.JAMB.length === 0 && (!hasActivePaths || trackOrder.includes("JAMB"))) {
      subjectsByTrack.JAMB = rawProfileSubjects.JAMB;
      if (!trackOrder.includes("JAMB") && subjectsByTrack.JAMB.length > 0) trackOrder.push("JAMB");
    }
  } else if (Array.isArray(rawProfileSubjects) && rawProfileSubjects.length > 0) {
    if (trackOrder.length === 0) {
      const inferredTrack = rawProfileSubjects.includes("Use of English") && rawProfileSubjects.length === 4 ? "JAMB" : "JUPEB";
      trackOrder.push(inferredTrack);
      subjectsByTrack[inferredTrack] = rawProfileSubjects;
    } else if (subjectsByTrack[trackOrder[0]].length === 0) {
      subjectsByTrack[trackOrder[0]] = rawProfileSubjects;
    }
  }

  const examTracks = trackOrder.length > 0 ? trackOrder : ["JUPEB"];
  const storedTrack = getStoredActiveTrack();
  const activeExamTrack = storedTrack && examTracks.includes(storedTrack) ? storedTrack : examTracks[0];
  const activeSubjects = subjectsByTrack[activeExamTrack]?.length > 0
    ? subjectsByTrack[activeExamTrack]
    : (Array.isArray(rawProfileSubjects) ? rawProfileSubjects : []);

  // 2. Resolve active entitlements (fail-closed expiry check)
  const nowMs = Date.now();
  const entitlements = Array.isArray(entRes.data) ? entRes.data : [];
  const activePremiumEnt = entitlements.find((e) => {
    if (e.entitlement_type !== "premium" || e.status !== "active") return false;
    if (!e.expires_at) return true; // Permanent grant
    const expMs = new Date(e.expires_at).getTime();
    return !Number.isNaN(expMs) && expMs > nowMs;
  });

  const founderFlag = isFounderEmail(email) || profile.user_role === "founder";
  // Paid Mode LIVE by default (set VITE_FREE_LAUNCH_MODE=true only for free promo events).
  const freeLaunchMode = (typeof import.meta !== "undefined" && import.meta.env?.VITE_FREE_LAUNCH_MODE) === "true";
  const isPremium = Boolean(freeLaunchMode || founderFlag || activePremiumEnt);
  const isLaunchFree = Boolean(freeLaunchMode && !founderFlag && !activePremiumEnt);
  const premiumExpiry = activePremiumEnt?.expires_at || null;

  // 3. Resolve completed sessions across tracks
  const rawSessions = Array.isArray(sessionsRes.data) ? sessionsRes.data : [];
  const allHistory = rawSessions
    .filter((s) => s.status === "completed" || (s.provenance && typeof s.provenance.score === "number"))
    .map((s) => {
      const p = s.provenance || {};
      const sessionExamTrack =
        p.examTrack ||
        p.examCode ||
        (p.learningPathId && p.learningPathId === learningPathIds.JAMB ? "JAMB" : "JUPEB");
      return {
        id: s.id,
        examTrack: sessionExamTrack,
        learningPathId: p.learningPathId || null,
        subject: p.subject || "Practice",
        mode: p.mode || "practice",
        score: Number(p.score) || 0,
        total: Number(p.total) || 0,
        duration: Number(p.duration) || 0,
        topicBreakdown: p.topicBreakdown || {},
        cognitiveSignals: p.cognitiveSignals || null,
        promiseFulfilled: Boolean(p.promiseFulfilled),
        date: s.ended_at || s.started_at || s.created_at || new Date().toISOString(),
      };
    });

  // 4. Resolve per-track mastery map
  const masteryByTrack = { JUPEB: {}, JAMB: {} };
  const masteryRows = Array.isArray(masteryRes.data) ? masteryRes.data : [];
  for (const row of masteryRows) {
    if (row.target_kind === "SUBJECT" && row.state_payload) {
      const track = row.state_payload.examTrack || "JUPEB";
      const subjName = row.state_payload.subject || row.target_ref;
      if (masteryByTrack[track]) {
        masteryByTrack[track][subjName] = row.state_payload;
      }
    }
  }

  // Read extra user preferences saved in localStorage / profile metadata
  const extraMeta = readLocalProfileExtras(uid);

  const onboarded = Boolean(
    activePaths.length > 0 ||
    (Array.isArray(activeSubjects) && activeSubjects.length >= (activeExamTrack === "JAMB" ? 4 : 3))
  );

  return {
    uid,
    id: uid,
    name: profile.display_name || authUser.user_metadata?.full_name || authUser.user_metadata?.name || email.split("@")[0] || "Scholar",
    email,
    course: profile.course || "",
    group: profile.learner_group || "Science",
    examTrack: activeExamTrack,
    examTracks,
    preparationMode: examTracks.length > 1 ? "BOTH" : examTracks[0],
    subjectsByTrack,
    learningPathIds,
    subjects: activeSubjects,
    targetPoints: Number(profile.target_points) || (activeExamTrack === "JAMB" ? 280 : 12),
    targetUniversity: profile.target_university || "",
    requiredPoints: Number(profile.required_points) || 10,
    referralSource: profile.referral_source || "",
    whatsapp: profile.whatsapp || "",
    referralCode: profile.referral_code || "",
    referredBy: profile.referred_by || null,
    role: founderFlag ? "founder" : (profile.user_role || "student"),
    isTestAccount: Boolean(profile.is_test_account),
    isAmbassador: Boolean(profile.is_ambassador),
    isPremium,
    isLaunchFree,
    premiumExpiry,
    onboarded,
    mastery: masteryByTrack[activeExamTrack] || {},
    masteryByTrack,
    allHistory,
    aiTutorTodayCount: aiUsageRes.data?.usage_count || 0,
    ...extraMeta,
  };
}

function getExtrasStorageKey(uid) {
  return `cq_profile_extras_${uid}`;
}

export function readLocalProfileExtras(uid) {
  if (typeof window === "undefined" || !uid) return {};
  try {
    const raw = window.localStorage.getItem(getExtrasStorageKey(uid));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function writeLocalProfileExtras(uid, updates = {}) {
  if (typeof window === "undefined" || !uid) return;
  try {
    const current = readLocalProfileExtras(uid);
    const merged = { ...current, ...updates };
    window.localStorage.setItem(getExtrasStorageKey(uid), JSON.stringify(merged));
  } catch {}
}

/**
 * Filters a user's full session history down to the currently active exam track
 * so JAMB progress and JUPEB progress remain completely separate.
 */
export function filterHistoryForTrack(allHistory = [], examTrack = "JUPEB") {
  const track = examTrack === "JAMB" ? "JAMB" : "JUPEB";
  return (allHistory || []).filter((h) => (h.examTrack || "JUPEB") === track);
}

/**
 * Creates a new learner_profiles row in Supabase upon sign-up / first login.
 */
export async function createLearnerProfileInSupabase(authUser, displayName, makeRefFn, referredByCode = null) {
  if (!authUser || !authUser.id) return null;
  const uid = authUser.id;
  const email = authUser.email || "";
  const founderFlag = isFounderEmail(email);
  const name =
    displayName ||
    authUser.user_metadata?.full_name ||
    authUser.user_metadata?.name ||
    email.split("@")[0] ||
    "Scholar";
  const referralCode = typeof makeRefFn === "function" ? makeRefFn(name, uid) : `CQ${uid.slice(0, 6).toUpperCase()}`;

  const cleanRef = referredByCode ? String(referredByCode).trim().toUpperCase() : null;

  const row = {
    id: uid,
    display_name: name,
    email,
    course: "",
    learner_group: "Science",
    subjects: [],
    target_points: 12,
    target_university: "",
    required_points: 10,
    referral_code: referralCode,
    referred_by: cleanRef && cleanRef !== referralCode ? cleanRef : null,
    user_role: founderFlag ? "founder" : "student",
    is_test_account: founderFlag,
    is_ambassador: false,
  };

  await supabase.from("learner_profiles").upsert(row, { onConflict: "id" });
  await supabase.rpc("register_current_auth_identities").catch(() => {});

  if (row.referred_by) {
    await supabase.rpc("attribute_referral_signup_v1", { p_referral_code: row.referred_by }).catch(() => {});
  }

  return loadLearnerFullState(authUser);
}

/**
 * Saves multi-exam onboarding or profile updates to `learner_profiles`,
 * `learning_paths` (supporting JUPEB-only, JAMB-only, or BOTH), and `ftux_journey_snapshots`.
 */
export async function saveLearnerOnboardingAndPaths(uid, payload) {
  if (!uid) throw new Error("User ID is required");

  const {
    name,
    course,
    group,
    preparationMode, // "JUPEB" | "JAMB" | "BOTH"
    activeExamTrack,
    jupebSubjects = [],
    jambSubjects = [],
    subjects = [],
    targetPoints,
    targetUniversity,
    requiredPoints,
    referralSource,
    whatsapp,
    referredByInput,
  } = payload;

  // Determine which tracks are active
  const mode = preparationMode || activeExamTrack || "JUPEB";
  const tracks = mode === "BOTH" ? ["JUPEB", "JAMB"] : [mode === "JAMB" ? "JAMB" : "JUPEB"];

  const resolvedJupebSubjects = !tracks.includes("JUPEB")
    ? []
    : jupebSubjects.length > 0
    ? jupebSubjects
    : subjects.filter((s) => s !== "Use of English").slice(0, 3);

  const resolvedJambSubjects = !tracks.includes("JAMB")
    ? []
    : jambSubjects.length > 0
    ? jambSubjects
    : (subjects.includes("Use of English") ? subjects : ["Use of English", ...subjects]).slice(0, 4);

  const subjectsByTrack = {
    JUPEB: resolvedJupebSubjects,
    JAMB: resolvedJambSubjects,
  };

  const primaryTrack = activeExamTrack && tracks.includes(activeExamTrack) ? activeExamTrack : tracks[0];
  setStoredActiveTrack(primaryTrack);

  // 1. Update learner_profiles
  const profileUpdate = {
    updated_at: new Date().toISOString(),
    subjects: subjectsByTrack,
  };
  if (name !== undefined) profileUpdate.display_name = name;
  if (course !== undefined) profileUpdate.course = course;
  if (group !== undefined) profileUpdate.learner_group = group;
  if (targetPoints !== undefined) profileUpdate.target_points = Number(targetPoints) || 12;
  if (targetUniversity !== undefined) profileUpdate.target_university = targetUniversity;
  if (requiredPoints !== undefined) profileUpdate.required_points = Number(requiredPoints) || 10;
  if (referralSource !== undefined) profileUpdate.referral_source = referralSource;
  if (whatsapp !== undefined) profileUpdate.whatsapp = whatsapp;
  if (referredByInput) profileUpdate.referred_by = String(referredByInput).trim().toUpperCase();

  await supabase.from("learner_profiles").update(profileUpdate).eq("id", uid);

  if (referredByInput) {
    await supabase
      .rpc("attribute_referral_signup_v1", { p_referral_code: String(referredByInput).trim().toUpperCase() })
      .catch(() => {});
  }

  // 2. Sync public.learning_paths for each track
  const { data: existingPaths } = await supabase
    .from("learning_paths")
    .select("*")
    .eq("learner_id", uid);

  const pathList = Array.isArray(existingPaths) ? existingPaths : [];
  const learningPathIds = { JUPEB: null, JAMB: null };

  for (const track of ["JUPEB", "JAMB"]) {
    const examId = SUPABASE_EXAM_IDS[track];
    const trackSubjects = subjectsByTrack[track] || [];
    const subjectIds = subjectNamesToSupabaseIds(track, trackSubjects);
    const isTrackEnabled = tracks.includes(track) && subjectIds.length > 0;
    const existing = pathList.find((p) => p.exam_id === examId || p.exam_id === track);

    if (isTrackEnabled) {
      if (existing) {
        await supabase
          .from("learning_paths")
          .update({
            exam_id: examId,
            subject_ids: subjectIds,
            status: "ACTIVE",
            goal: course || existing.goal || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id);
        learningPathIds[track] = existing.id;
      } else {
        const { data: inserted } = await supabase
          .from("learning_paths")
          .insert({
            learner_id: uid,
            exam_id: examId,
            subject_ids: subjectIds,
            status: "ACTIVE",
            goal: course || null,
            provenance: { source: "CREDIQ_WEB_ONBOARDING", track },
          })
          .select("*")
          .maybeSingle();
        if (inserted) learningPathIds[track] = inserted.id;
      }
    } else if (existing && existing.status === "ACTIVE" && !tracks.includes(track)) {
      await supabase
        .from("learning_paths")
        .update({ status: "PAUSED", updated_at: new Date().toISOString() })
        .eq("id", existing.id);
    }
  }

  return {
    examTracks: tracks,
    preparationMode: tracks.length > 1 ? "BOTH" : tracks[0],
    examTrack: primaryTrack,
    subjectsByTrack,
    subjects: subjectsByTrack[primaryTrack] || [],
    learningPathIds,
  };
}

/**
 * Updates general profile fields or local extras without overwriting learning paths.
 */
export async function updateLearnerProfileFields(uid, fields = {}) {
  if (!uid) return;
  const dbCols = {};
  const localExtras = {};

  const colMap = {
    name: "display_name",
    display_name: "display_name",
    email: "email",
    course: "course",
    group: "learner_group",
    learner_group: "learner_group",
    targetPoints: "target_points",
    target_points: "target_points",
    targetUniversity: "target_university",
    target_university: "target_university",
    requiredPoints: "required_points",
    required_points: "required_points",
    referralSource: "referral_source",
     whatsapp: "whatsapp",
    referralCode: "referral_code",
    referredBy: "referred_by",
    isAmbassador: "is_ambassador",
  };

  for (const [k, v] of Object.entries(fields)) {
    // Never allow client-side writes to isPremium / premiumExpiry
    if (k === "isPremium" || k === "premiumExpiry" || k === "premiumActivatedAt" || k === "lastPaystackRef") {
      continue;
    }
    if (colMap[k]) {
      dbCols[colMap[k]] = v;
    } else {
      localExtras[k] = v;
    }
  }

  if (Object.keys(localExtras).length > 0) {
    writeLocalProfileExtras(uid, localExtras);
  }

  if (Object.keys(dbCols).length > 0) {
    dbCols.updated_at = new Date().toISOString();
    await supabase.from("learner_profiles").update(dbCols).eq("id", uid);
  }
}

/**
 * Persists a completed exam/practice/drill/theory session into `public.learning_sessions`
 * scoped to the active exam track (`JUPEB` or `JAMB`).
 */
export async function saveCompletedSessionToSupabase(uid, sessionData, examTrack = "JUPEB", learningPathId = null) {
  if (!uid || !sessionData) return null;
  const track = examTrack === "JAMB" ? "JAMB" : "JUPEB";
  const nowIso = sessionData.date || new Date().toISOString();
  const endedMs = new Date(nowIso).getTime() || Date.now();
  const durationSec = Number(sessionData.duration) || 0;
  const startedIso = new Date(endedMs - durationSec * 1000).toISOString();
  const modeStr = String(sessionData.mode || "practice").toLowerCase();
  const subjStr = String(sessionData.subject || "Practice");
  const scoreNum = Number(sessionData.score) || 0;
  const totalNum = Number(sessionData.total) || 0;

  // Deterministic recovery_key prevents offline-sync or reopen retries from
  // inserting duplicate rows for the same completed session.
  const recoveryKey =
    sessionData.recoveryKey ||
    `sess:${track}:${modeStr}:${subjStr}:${scoreNum}/${totalNum}:${durationSec}:${Math.floor(endedMs / 60000)}`;

  const provenance = {
    domain: modeStr === "mock" || modeStr === "exam" ? "ASSESSMENT" : "STUDY",
    examTrack: track,
    examCode: track,
    learningPathId: learningPathId || null,
    subject: subjStr,
    mode: sessionData.mode || "practice",
    score: scoreNum,
    total: totalNum,
    duration: durationSec,
    topicBreakdown: sessionData.topicBreakdown || {},
    cognitiveSignals: sessionData.cognitiveSignals || null,
  };

  const { data, error } = await supabase
    .from("learning_sessions")
    .upsert(
      {
        learner_id: uid,
        status: "completed",
        started_at: startedIso,
        ended_at: nowIso,
        recovery_key: recoveryKey,
        provenance,
      },
      { onConflict: "learner_id,recovery_key", ignoreDuplicates: true }
    )
    .select("*")
    .maybeSingle();

  if (error) {
    console.warn("[Supabase saveCompletedSession Error]", error.message);
    throw new Error(error.message);
  }

  return {
    id: data?.id || `local_${endedMs}`,
    examTrack: track,
    learningPathId,
    subject: provenance.subject,
    mode: provenance.mode,
    score: provenance.score,
    total: provenance.total,
    duration: provenance.duration,
    topicBreakdown: provenance.topicBreakdown,
    cognitiveSignals: provenance.cognitiveSignals,
    date: nowIso,
  };
}

/**
 * Records a deduplicated meaningful learning activity (e.g., completed Study lesson,
 * study check, or class test) into `public.learner_activity_events`.
 * Never called on passive app opens/logins; `dedupeKey` prevents double-counting.
 */
export async function recordMeaningfulActivityToSupabase(
  uid,
  { activityType, examTrack = null, subject = null, topic = null, dedupeKey, metadata = {} } = {}
) {
  if (!uid || !activityType || !dedupeKey) return false;
  const cleanTrack = examTrack === "JAMB" || examTrack === "JUPEB" ? examTrack : null;
  try {
    const { error } = await supabase
      .from("learner_activity_events")
      .upsert(
        {
          learner_id: uid,
          activity_type: activityType,
          is_meaningful: true,
          exam_track: cleanTrack,
          subject: subject ? String(subject).slice(0, 120) : null,
          topic: topic ? String(topic).slice(0, 160) : null,
          dedupe_key: String(dedupeKey).slice(0, 200),
          metadata: metadata && typeof metadata === "object" ? metadata : {},
          occurred_at: new Date().toISOString(),
        },
        { onConflict: "learner_id,dedupe_key", ignoreDuplicates: true }
      );
    if (error) return false;
    return true;
  } catch {
    return false;
  }
}

const VISITOR_ID_KEY = "cq_visitor_id_v1";
const recordedFunnelStepsInMem = new Set();

function getOrCreateVisitorId() {
  if (typeof window === "undefined") return null;
  try {
    let vid = window.localStorage.getItem(VISITOR_ID_KEY);
    if (!vid || vid.length < 8) {
      vid = (typeof crypto !== "undefined" && crypto.randomUUID)
        ? `v_${crypto.randomUUID()}`
        : `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(VISITOR_ID_KEY, vid);
    }
    return vid;
  } catch {
    return null;
  }
}

const BOT_UA_PATTERN = /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|facebot|whatsapp|telegrambot|twitterbot|linkedinbot|discordbot|slackbot|bingpreview|googleother|google-inspectiontool|lighthouse|pagespeed|headlesschrome|phantomjs|playwright|puppeteer|curl\/|wget\/|python-requests|go-http-client|prerender|safelinks|barracuda|proofpoint|mimecast|urlscan|ahrefs|semrush|mj12bot|dotbot|bytespider|petalbot|yandex|duckduckbot|applebot|oai-searchbot|gptbot|claudebot|perplexitybot/i;

function isLikelyBotClient() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return true;
  try {
    if (navigator.webdriver) return true;
    const ua = String(navigator.userAgent || "");
    if (!ua || BOT_UA_PATTERN.test(ua)) return true;
    if (typeof document !== "undefined" && document.visibilityState === "prerender") return true;
  } catch {
    return false;
  }
  return false;
}

/**
 * Records a privacy-safe anonymous/authenticated funnel step into `public.funnel_events`.
 * Deduplicated per (visitor_id, step_name, Africa/Lagos day) so refreshes never inflate counts.
 * Excludes search crawlers, link-preview fetchers, and email security scanners from analytics
 * while still allowing them to crawl and render pages normally.
 */
export function recordFunnelStepToSupabase(
  stepName,
  { learnerId = null, refCode = null, examTrack = null, metadata = {} } = {}
) {
  if (!stepName || typeof window === "undefined") return;
  if (isLikelyBotClient()) return;
  const visitorId = getOrCreateVisitorId();
  if (!visitorId) return;

  const lagosDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  const memKey = `${visitorId}:${stepName}:${lagosDay}`;
  if (recordedFunnelStepsInMem.has(memKey)) return;
  // Mark as pending to prevent duplicate in-flight submissions. If the request
  // fails for a transport/auth reason, remove the key so a later page event can retry.
  recordedFunnelStepsInMem.add(memKey);

  let resolvedRef = refCode;
  if (!resolvedRef) {
    try {
      const urlRef = new URLSearchParams(window.location.search).get("ref");
      const storedRef = window.localStorage.getItem("cq_ref");
      let autoSrc = window.localStorage.getItem("cq_auto_src");
      if (!urlRef && !storedRef && !autoSrc && typeof document !== "undefined" && document.referrer) {
        const refHost = new URL(document.referrer).hostname.toLowerCase();
        if (refHost.includes("chatgpt.com") || refHost.includes("openai.com")) autoSrc = "AI_CHATGPT";
        else if (refHost.includes("perplexity.ai")) autoSrc = "AI_PERPLEXITY";
        else if (refHost.includes("gemini.google.com")) autoSrc = "AI_GEMINI";
        else if (refHost.includes("claude.ai")) autoSrc = "AI_CLAUDE";
        else if (refHost.includes("copilot.microsoft.com")) autoSrc = "AI_COPILOT";
        else if (refHost.includes("deepseek.com")) autoSrc = "AI_DEEPSEEK";
        else if (refHost.includes("google.")) autoSrc = "ORGANIC_GOOGLE";
        else if (refHost.includes("bing.com")) autoSrc = "ORGANIC_BING";
        else if (refHost.includes("youtube.com") || refHost.includes("youtu.be")) autoSrc = "SOCIAL_YOUTUBE";
        else if (refHost.includes("tiktok.com")) autoSrc = "SOCIAL_TIKTOK";
        else if (refHost === "t.co" || refHost.includes("x.com") || refHost.includes("twitter.com")) autoSrc = "SOCIAL_X";
        else if (refHost.includes("nairaland.com")) autoSrc = "COMMUNITY_NAIRALAND";
        else if (refHost.includes("reddit.com")) autoSrc = "COMMUNITY_REDDIT";
        if (autoSrc) window.localStorage.setItem("cq_auto_src", autoSrc);
      }
      resolvedRef = urlRef || storedRef || autoSrc || null;
    } catch {}
  }

  // Use SECURITY DEFINER RPC so anonymous/authenticated funnel tracking deduplicates
  // cleanly server-side without RLS or 409 duplicate noise.
  supabase
    .rpc("record_funnel_event_v1", {
      p_visitor_id: visitorId,
      p_step_name: stepName,
      p_ref_code: resolvedRef ? String(resolvedRef).trim().toUpperCase().slice(0, 40) : null,
      p_exam_track: examTrack === "JAMB" || examTrack === "JUPEB" ? examTrack : null,
      p_event_day: lagosDay,
      p_metadata: metadata && typeof metadata === "object" ? metadata : {},
    })
    .then(({ error }) => {
      if (error) {
        recordedFunnelStepsInMem.delete(memKey);
        console.warn("[CrediQ funnel tracking]", error.code || "RPC_FAILED", error.message || "Funnel event RPC failed");
      }
    })
    .catch((error) => {
      recordedFunnelStepsInMem.delete(memKey);
      console.warn("[CrediQ funnel tracking] Network failure", error?.message || "Funnel event RPC failed");
    });
}

/**
 * Updates per-subject mastery in `public.student_mastery` scoped to the active exam track.
 */
export async function upsertSubjectMasteryInSupabase(uid, subject, score, total, calcMasteryFn, curMastery = {}, examTrack = "JUPEB") {
  const track = examTrack === "JAMB" ? "JAMB" : "JUPEB";
  const canonicalCode = toCanonicalSubjectCode(subject) || subject;
  const targetRef = `${track}:${canonicalCode}`;
  const prev = curMastery?.[subject] || { sessions: 0, totalQ: 0, correctQ: 0, score: 0 };
  const s = prev.sessions + 1;
  const tq = prev.totalQ + total;
  const cq = prev.correctQ + score;
  const m = typeof calcMasteryFn === "function" ? calcMasteryFn(cq, tq, s) : Math.round((cq / Math.max(1, tq)) * 100);
  const nextState = {
    examTrack: track,
    subject,
    sessions: s,
    totalQ: tq,
    correctQ: cq,
    score: m,
    lastPracticed: new Date().toISOString(),
  };

  if (uid) {
    await supabase
      .from("student_mastery")
      .upsert(
        {
          learner_id: uid,
          target_kind: "SUBJECT",
          target_ref: targetRef,
          state_payload: nextState,
          projection_version: s,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "learner_id,target_kind,target_ref" }
      )
      .catch(() => {});
  }

  return { ...(curMastery || {}), [subject]: nextState };
}

/**
 * Reads/writes AI Tutor explanations in `public.question_ai_cache`.
 */
export async function getCachedQuestionAiExplanation(questionId, style = "step_by_step", promptVersion = "v3") {
  if (!questionId) return null;
  const { data } = await supabase
    .from("question_ai_cache")
    .select("generated_content")
    .eq("external_content_id", String(questionId))
    .eq("style", style)
    .eq("prompt_version", promptVersion)
    .maybeSingle();
  return data?.generated_content?.explanation || null;
}

export async function setCachedQuestionAiExplanation(questionId, style, promptVersion, explanation, meta = {}) {
  if (!questionId || !explanation) return;
  await supabase
    .from("question_ai_cache")
    .upsert(
      {
        external_content_id: String(questionId),
        style: style || "step_by_step",
        prompt_version: promptVersion || "v3",
        generated_content: { explanation, ...meta },
        generated_at: new Date().toISOString(),
      },
      { onConflict: "external_content_id,style,prompt_version" }
    )
    .catch(() => {});
}

/**
 * Reads/writes Topic Notes in `public.topic_notes`.
 */
export async function getCachedTopicNotes(subject, topicSlug) {
  if (!subject || !topicSlug) return null;
  const { data } = await supabase
    .from("topic_notes")
    .select("content")
    .eq("subject", subject)
    .eq("topic_slug", topicSlug)
    .maybeSingle();
  return data?.content?.notes || null;
}

export async function setCachedTopicNotes(subject, topicSlug, topic, courseCode, notes) {
  if (!subject || !topicSlug || !notes) return;
  await supabase
    .from("topic_notes")
    .upsert(
      {
        subject,
        topic_slug: topicSlug,
        topic: topic || topicSlug,
        course_code: courseCode || null,
        content: { notes },
        generated_at: new Date().toISOString(),
        ai_tutor_prompt_version: "v1",
      },
      { onConflict: "subject,topic_slug" }
    )
    .catch(() => {});
}

/**
 * Gets remaining daily AI Tutor explanations for the current learner from `public.ai_tutor_usage`.
 */
export async function getAiTutorRemainingFromSupabase(uid, isPremium = false, freeCap = 3, premiumCap = 60) {
  const cap = isPremium ? premiumCap : freeCap;
  if (!uid) return cap;
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await supabase
    .from("ai_tutor_usage")
    .select("usage_count")
    .eq("learner_id", uid)
    .eq("usage_date", today)
    .maybeSingle();
  const used = Number(data?.usage_count) || 0;
  return Math.max(0, cap - used);
}

export async function incrementAiTutorUsageInSupabase() {
  const { data } = await supabase.rpc("increment_ai_tutor_usage_v1");
  return Number(data) || 1;
}

/**
 * Loads referral stats from `public.referrals` for the current learner.
 */
export async function getReferralStatsFromSupabase(uid, referralCode) {
  if (!uid && !referralCode) return { signups: 0, conversions: 0, earnings: 0 };
  let query = supabase.from("referrals").select("signups,conversions,earnings,clicks");
  if (uid) {
    query = query.eq("referrer_learner_id", uid);
  } else {
    query = query.eq("referral_code", referralCode);
  }
  const { data } = await query.maybeSingle();
  return {
    clicks: Number(data?.clicks) || 0,
    signups: Number(data?.signups) || 0,
    conversions: Number(data?.conversions) || 0,
    earnings: Number(data?.earnings) || 0,
  };
}
