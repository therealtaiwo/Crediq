// ─── CREDIQ STUDENT CHALLENGES & QUESTION SHARING API ────────────────────────
// Unified, server-scored backend for:
//   1. Hosted Group Challenges (Live Waiting Room + Open/Async Mode)
//   2. Share a Question (direct interactive /q/:token links — answers hidden until attempt)
// Zero login required to join or attempt; hosting requires a free CrediQ account.

import crypto from "node:crypto";
import {
  SUPABASE_URL,
  verifySupabaseBearerToken,
  getSupabaseServiceRoleKey,
} from "./_lib/supabaseAdmin.js";
import { checkBurstRateLimit, getClientIp } from "./_lib/securityWatchdog.js";

const MAX_PARTICIPANTS_PER_ROOM = 200;

const UI_SUBJECT_TO_CANONICAL = {
  "Use of English": "USE_OF_ENGLISH",
  Physics: "PHYSICS",
  Chemistry: "CHEMISTRY",
  Biology: "BIOLOGY",
  Mathematics: "MATHEMATICS",
  Economics: "ECONOMICS",
  Government: "GOVERNMENT",
  Accounting: "ACCOUNTING",
  "Financial Accounting": "ACCOUNTING",
  "Principles of Accounts": "ACCOUNTING",
  "Business Studies": "BUSINESS_STUDIES",
  Commerce: "COMMERCE",
  CRS: "CHRISTIAN_RELIGIOUS_STUDIES",
  "Christian Religious Studies": "CHRISTIAN_RELIGIOUS_STUDIES",
  IRS: "ISLAMIC_RELIGIOUS_STUDIES",
  "Islamic Religious Studies": "ISLAMIC_RELIGIOUS_STUDIES",
  Geography: "GEOGRAPHY",
  "Agricultural Science": "AGRICULTURAL_SCIENCE",
  "Literature in English": "LITERATURE_IN_ENGLISH",
  "Literature-in-English": "LITERATURE_IN_ENGLISH",
  History: "HISTORY",
};

function sbHeaders(serviceKey, extra = {}) {
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

async function sbRest(serviceKey, path, options = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: sbHeaders(serviceKey, options.headers || {}),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Supabase ${path} failed (${res.status}): ${txt.slice(0, 160)}`);
  }
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) return res.json();
  return null;
}

function stripHtml(html) {
  if (!html) return "";
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
    .replace(/<\/?p[^>]*>/gi, "\n")
    .replace(/<(?:strong|b)[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, "**$1**")
    .replace(/<(?:em|i)[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, "*$1*")
    .replace(/<sup[^>]*>([\s\S]*?)<\/sup>/gi, (_, inner) => `^{${inner.trim()}}`)
    .replace(/<sub[^>]*>([\s\S]*?)<\/sub>/gi, (_, inner) => `_{${inner.trim()}}`)
    .replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_, tableInner) => {
      const rows = [];
      const rowMatches = tableInner.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
      for (const r of rowMatches) {
        const cells = (r.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/gi) || []).map((c) =>
          c.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()
        );
        if (cells.length > 0) rows.push(`| ${cells.join(" | ")} |`);
      }
      if (rows.length >= 2) {
        const colCount = rows[0].split("|").filter((x) => x.trim() !== "").length;
        const sep = `| ${Array(colCount).fill("---").join(" | ")} |`;
        return `\n${rows[0]}\n${sep}\n${rows.slice(1).join("\n")}\n`;
      }
      return rows.join("\n");
    })
    .replace(/<li[^>]*>/gi, "\n- ")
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
    .replace(/â€™/g, "'")
    .replace(/â€“|â€”/g, "-")
    .replace(/âˆ’/g, "-")
    .replace(/Ã—/g, "×")
    .replace(/Ã·/g, "÷")
    .trim();
}

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function randomCode(prefix) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(6);
  let tail = "";
  for (let i = 0; i < 6; i += 1) tail += chars[bytes[i] % chars.length];
  const clean = String(prefix || "CQ").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3) || "CQ";
  return `${clean}-${tail}`;
}

function sanitizeNickname(raw) {
  const s = String(raw || "").replace(/[<>]/g, "").trim().slice(0, 28);
  return s || "Student";
}

function normalizeServerObjectiveQuestion(row, fallbackSubject) {
  if (!row) return null;
  const payload = row.contentPayload || {};
  const isStructured =
    row.responseFormat === "STRUCTURED" ||
    (Array.isArray(payload.structuredParts) && payload.structuredParts.length > 0);
  if (isStructured) return null;

  const rawOptions = Array.isArray(payload.options) ? payload.options : [];
  if (rawOptions.length < 4) return null;

  const letters = ["A", "B", "C", "D"];
  const options = {};
  const idToLetter = {};
  for (let i = 0; i < 4; i += 1) {
    const opt = rawOptions[i];
    const text = stripHtml(typeof opt === "string" ? opt : opt?.content || opt?.text || opt?.label || "");
    if (!text) return null;
    const ltr = (opt && typeof opt.key === "string" && letters.includes(opt.key.toUpperCase()))
      ? opt.key.toUpperCase()
      : letters[i];
    options[ltr] = text;
    if (opt && opt.id) idToLetter[String(opt.id)] = ltr;
  }

  let answerLetter = "A";
  const ansVal = row.canonicalAnswer?.value;
  if (Array.isArray(ansVal) && ansVal.length > 0) {
    const first = String(ansVal[0]);
    if (idToLetter[first]) answerLetter = idToLetter[first];
    else if (letters.includes(first.toUpperCase())) answerLetter = first.toUpperCase();
  } else if (typeof ansVal === "string" && letters.includes(ansVal.toUpperCase())) {
    answerLetter = ansVal.toUpperCase();
  }

  const stimulus = row.stimulus?.text ? stripHtml(row.stimulus.text) : "";
  const prompt = stripHtml(payload.prompt || "");
  if (!prompt || prompt.length < 8) return null;
  const question = stimulus ? `${stimulus}\n\n${prompt}` : prompt;

  const topic =
    row.topicName ||
    row.workTitle ||
    (row.pedagogicalSubtype && !row.pedagogicalSubtype.endsWith("_GENERAL")
      ? row.pedagogicalSubtype.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
      : fallbackSubject || "General");

  const explanation = stripHtml(
    row.explanation || `The correct answer is ${answerLetter}: ${options[answerLetter] || ""}`
  );

  return {
    id: String(row.id || crypto.randomUUID()),
    revisionId: row.revisionId ? String(row.revisionId) : null,
    question,
    options,
    correctAnswer: answerLetter,
    explanation,
    topic: String(topic).trim() || "General",
  };
}

function stripAnswers(questions) {
  return (Array.isArray(questions) ? questions : []).map((q) => ({
    id: q.id,
    revisionId: q.revisionId || null,
    question: q.question,
    options: q.options,
    topic: q.topic || "General",
  }));
}

function computeHostAnalytics(questions, participants) {
  const submitted = participants.filter((p) => p.status === "submitted");
  const totalJoined = participants.filter((p) => p.status !== "removed").length;
  const avgAccuracy =
    submitted.length > 0
      ? Math.round(submitted.reduce((acc, p) => acc + Number(p.accuracy_pct || 0), 0) / submitted.length)
      : 0;

  const missCounts = {};
  for (const p of submitted) {
    const ansList = Array.isArray(p.answers_json) ? p.answers_json : [];
    for (const a of ansList) {
      if (!a.isCorrect && a.questionId) {
        missCounts[a.questionId] = (missCounts[a.questionId] || 0) + 1;
      }
    }
  }
  const hardestQuestions = (Array.isArray(questions) ? questions : [])
    .map((q, idx) => ({
      index: idx + 1,
      question: q.question.slice(0, 110),
      topic: q.topic || "General",
      missedBy: missCounts[q.id] || 0,
    }))
    .filter((x) => x.missedBy > 0)
    .sort((a, b) => b.missedBy - a.missedBy)
    .slice(0, 3);

  return {
    totalJoined,
    totalSubmitted: submitted.length,
    averageAccuracyPct: avgAccuracy,
    hardestQuestions,
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method === "OPTIONS") return res.status(200).end();

  const serviceKey = getSupabaseServiceRoleKey();
  if (!serviceKey) {
    return res.status(500).json({ error: "Server configuration missing" });
  }

  try {
    // ── GET ──────────────────────────────────────────────────────────────────
    if (req.method === "GET") {
      // 1. Fetch Shared Question (/api/challenges?q=<token>)
      const qToken = String(req.query?.q || "").trim();
      if (qToken) {
        if (!/^[A-Za-z0-9_-]{6,32}$/.test(qToken)) {
          return res.status(400).json({ error: "Invalid question link." });
        }
        const rows = await sbRest(
          serviceKey,
          `shared_questions?token=eq.${encodeURIComponent(qToken)}&limit=1`
        );
        const row = Array.isArray(rows) && rows[0] ? rows[0] : null;
        if (!row) {
          return res.status(404).json({ error: "This shared question could not be found." });
        }
        // Increment views (non-blocking)
        sbRest(serviceKey, `shared_questions?token=eq.${encodeURIComponent(qToken)}`, {
          method: "PATCH",
          body: JSON.stringify({ views_count: Number(row.views_count || 0) + 1 }),
        }).catch(() => {});

        // NEVER include correct_answer or explanation before recipient submits!
        return res.status(200).json({
          ok: true,
          question: {
            token: row.token,
            examTrack: row.exam_track,
            subject: row.subject,
            topic: row.topic,
            question: row.question_text,
            options: row.options_json,
            attemptsCount: Number(row.attempts_count || 0),
            correctCount: Number(row.correct_count || 0),
          },
        });
      }

      // 2. Host's own challenges list (/api/challenges?mine=1)
      if (String(req.query?.mine || "") === "1") {
        const { user, error: authErr } = await verifySupabaseBearerToken(req);
        if (authErr || !user?.id) {
          return res.status(401).json({ error: "Sign in to view your hosted challenges." });
        }
        const rows = await sbRest(
          serviceKey,
          `student_challenges?host_user_id=eq.${encodeURIComponent(user.id)}&order=created_at.desc&limit=20&select=id,code,title,exam_track,subject,start_mode,status,leaderboard_public,duration_seconds,created_at`
        );
        const list = Array.isArray(rows) ? rows : [];
        return res.status(200).json({ ok: true, challenges: list });
      }

      // 3. Fetch Challenge State (/api/challenges?code=<code>[&participantToken=...])
      const rawCode = String(req.query?.code || "").trim().toUpperCase();
      if (!rawCode || !/^[A-Z0-9-]{4,20}$/.test(rawCode)) {
        return res.status(400).json({ error: "Invalid challenge code." });
      }
      const pToken = String(req.query?.participantToken || "").trim();

      const cRows = await sbRest(
        serviceKey,
        `student_challenges?code=eq.${encodeURIComponent(rawCode)}&limit=1`
      );
      const challenge = Array.isArray(cRows) && cRows[0] ? cRows[0] : null;
      if (!challenge) {
        return res.status(404).json({ error: "Challenge not found. Double-check the code or link." });
      }

      const isExpired = new Date(challenge.expires_at).getTime() <= Date.now();
      const effectiveStatus =
        isExpired && challenge.status !== "completed" ? "expired" : challenge.status;

      // Optional auth check to detect if caller is the host
      let isHost = false;
      if (req.headers?.authorization) {
        const { user } = await verifySupabaseBearerToken(req);
        if (user?.id && user.id === challenge.host_user_id) isHost = true;
      }

      const participants = await sbRest(
        serviceKey,
        `challenge_participants?challenge_id=eq.${encodeURIComponent(challenge.id)}&status=neq.removed&order=score.desc,elapsed_seconds.asc,joined_at.asc&limit=250`
      );
      const pList = Array.isArray(participants) ? participants : [];

      const myParticipant = pToken
        ? pList.find((p) => p.participant_token === pToken) || null
        : null;

      const fullQuestions = Array.isArray(challenge.questions_json) ? challenge.questions_json : [];
      const canSeeQuestions =
        effectiveStatus === "live" ||
        challenge.start_mode === "open" ||
        (myParticipant && myParticipant.status === "submitted");

      const showLeaderboard = challenge.leaderboard_public || isHost;
      const leaderboard = showLeaderboard
        ? pList
            .filter((p) => p.status === "submitted")
            .map((p, i) => ({
              rank: i + 1,
              nickname: p.nickname,
              score: p.score,
              total: p.total_questions,
              accuracyPct: p.accuracy_pct,
              elapsedSeconds: p.elapsed_seconds,
              isMe: Boolean(myParticipant && myParticipant.id === p.id),
            }))
        : [];

      let myReview = null;
      if (myParticipant && myParticipant.status === "submitted") {
        const ansMap = {};
        for (const a of Array.isArray(myParticipant.answers_json) ? myParticipant.answers_json : []) {
          ansMap[a.questionId] = a.selected;
        }
        myReview = fullQuestions.map((q) => {
          const sel = ansMap[q.id] || null;
          return {
            id: q.id,
            revisionId: q.revisionId || null,
            question: q.question,
            options: q.options,
            topic: q.topic,
            selected: sel,
            correctAnswer: q.correctAnswer,
            isCorrect: sel === q.correctAnswer,
            explanation: q.explanation,
          };
        });
      }

      return res.status(200).json({
        ok: true,
        isHost,
        challenge: {
          code: challenge.code,
          title: challenge.title,
          hostName: challenge.host_name,
          examTrack: challenge.exam_track,
          subject: challenge.subject,
          startMode: challenge.start_mode,
          status: effectiveStatus,
          leaderboardPublic: Boolean(challenge.leaderboard_public),
          allowLateJoin: Boolean(challenge.allow_late_join),
          durationSeconds: challenge.duration_seconds,
          questionCount: fullQuestions.length,
          participantCount: pList.length,
          waitingNames: pList.slice(0, 40).map((p) => ({
            nickname: p.nickname,
            status: p.status,
          })),
          startedAt: challenge.started_at,
          endedAt: challenge.ended_at,
        },
        questions: canSeeQuestions ? stripAnswers(fullQuestions) : [],
        myParticipant: myParticipant
          ? {
              nickname: myParticipant.nickname,
              status: myParticipant.status,
              score: myParticipant.score,
              total: myParticipant.total_questions,
              accuracyPct: myParticipant.accuracy_pct,
              elapsedSeconds: myParticipant.elapsed_seconds,
            }
          : null,
        myReview,
        leaderboard,
        hostAnalytics: isHost ? computeHostAnalytics(fullQuestions, pList) : null,
      });
    }

    // ── POST ─────────────────────────────────────────────────────────────────
    if (req.method !== "POST") {
      return res.status(405).json({ error: "Method not allowed" });
    }

    const body = req.body || {};
    const action = String(body.action || "").trim().toLowerCase();
    const clientIp = getClientIp(req);

    // 0. WILL I GET IN? 2027 — Live 60-Second 4-Subject JAMB Question Sampler (No login required!)
    if (action === "admission_check") {
      const burst = checkBurstRateLimit(`adm_check:${clientIp}`, 30, 10 * 60 * 1000);
      if (burst.limited) {
        return res.status(429).json({ error: "Too many checks right now. Give it a minute and try again." });
      }
      const rawSubjects = Array.isArray(body.subjects) ? body.subjects.slice(0, 4) : [];
      const subjects = rawSubjects
        .map((s) => String(s || "").trim())
        .filter((s) => Boolean(UI_SUBJECT_TO_CANONICAL[s]));
      if (subjects.length < 1) {
        return res.status(400).json({ error: "Please provide valid JAMB subjects." });
      }
      const perSubject = Number(body.perSubject) === 1 ? 1 : 2;

      const fetchedPerSubject = await Promise.all(
        subjects.map(async (subName) => {
          const canonicalCode = UI_SUBJECT_TO_CANONICAL[subName];
          const rpcRows = await sbRest(serviceKey, "rpc/get_published_questions_for_subject_v1", {
            method: "POST",
            body: JSON.stringify({
              p_exam_code: "JAMB",
              p_subject_code: canonicalCode,
            }),
          }).catch(() => []);

          const rawList = Array.isArray(rpcRows) ? rpcRows : [];
          // Prefer crisp, self-contained text questions (no diagrams, no long reading passages)
          const normalized = rawList
            .filter((r) => !r?.assetPath)
            .map((r) => normalizeServerObjectiveQuestion(r, subName))
            .filter(Boolean);

          const snappy = normalized.filter(
            (q) =>
              q.question.length >= 18 &&
              q.question.length <= 260 &&
              !q.question.includes("| ---") &&
              Object.values(q.options).every((o) => o && o.length <= 120)
          );
          const pool = snappy.length >= perSubject ? snappy : normalized;
          if (!pool.length) return [];

          const picked = shuffleArray(pool).slice(0, perSubject);
          return picked.map((q) => ({
            id: q.id,
            subject: subName,
            topic: q.topic || subName,
            question: q.question,
            options: q.options,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
          }));
        })
      );

      const questions = fetchedPerSubject.flat();
      return res.status(200).json({ ok: true, questions });
    }

    // 1. SHARE A QUESTION (No login required!)
    if (action === "share_question") {
      const burst = checkBurstRateLimit(`share_q:${clientIp}`, 30, 10 * 60 * 1000);
      if (burst.limited) {
        return res.status(429).json({ error: "Too many shared questions. Please wait a moment." });
      }

      const questionText = stripHtml(body.question || "");
      const opts = body.options || {};
      const correct = String(body.correctAnswer || "").trim().toUpperCase();
      if (!questionText || questionText.length < 6 || !["A", "B", "C", "D"].includes(correct)) {
        return res.status(400).json({ error: "Incomplete question data." });
      }
      const cleanOpts = {
        A: stripHtml(opts.A || opts[0] || ""),
        B: stripHtml(opts.B || opts[1] || ""),
        C: stripHtml(opts.C || opts[2] || ""),
        D: stripHtml(opts.D || opts[3] || ""),
      };
      if (!cleanOpts.A || !cleanOpts.B) {
        return res.status(400).json({ error: "Question options are required." });
      }

      let sharedByUserId = null;
      if (req.headers?.authorization) {
        const { user } = await verifySupabaseBearerToken(req);
        if (user?.id) sharedByUserId = user.id;
      }

      const token = crypto.randomBytes(8).toString("base64url");
      const examTrack = String(body.examTrack || "JAMB").toUpperCase() === "JUPEB" ? "JUPEB" : "JAMB";
      const subject = String(body.subject || "General").trim().slice(0, 60);
      const topic = String(body.topic || subject).trim().slice(0, 80);
      const explanation = stripHtml(
        body.explanation || `The correct answer is ${correct}: ${cleanOpts[correct] || ""}`
      );

      await sbRest(serviceKey, "shared_questions", {
        method: "POST",
        body: JSON.stringify({
          token,
          shared_by_user_id: sharedByUserId,
          exam_track: examTrack,
          subject,
          topic,
          question_text: questionText,
          options_json: cleanOpts,
          correct_answer: correct,
          explanation,
        }),
      });

      return res.status(200).json({
        ok: true,
        token,
        url: `https://crediq.com.ng/q/${token}`,
      });
    }

    // 2. ATTEMPT A SHARED QUESTION (Server-side answer reveal!)
    if (action === "attempt_question") {
      const token = String(body.token || "").trim();
      const selected = String(body.selected || "").trim().toUpperCase();
      if (!/^[A-Za-z0-9_-]{6,32}$/.test(token) || !["A", "B", "C", "D"].includes(selected)) {
        return res.status(400).json({ error: "Select an option (A, B, C, or D)." });
      }
      const rows = await sbRest(
        serviceKey,
        `shared_questions?token=eq.${encodeURIComponent(token)}&limit=1`
      );
      const row = Array.isArray(rows) && rows[0] ? rows[0] : null;
      if (!row) return res.status(404).json({ error: "Question not found." });

      const isCorrect = selected === String(row.correct_answer || "").toUpperCase();
      const nextAttempts = Number(row.attempts_count || 0) + 1;
      const nextCorrect = Number(row.correct_count || 0) + (isCorrect ? 1 : 0);

      sbRest(serviceKey, `shared_questions?token=eq.${encodeURIComponent(token)}`, {
        method: "PATCH",
        body: JSON.stringify({ attempts_count: nextAttempts, correct_count: nextCorrect }),
      }).catch(() => {});

      return res.status(200).json({
        ok: true,
        selected,
        isCorrect,
        correctAnswer: row.correct_answer,
        explanation: row.explanation,
        stats: { attemptsCount: nextAttempts, correctCount: nextCorrect },
      });
    }

    // 3. CREATE A HOSTED CHALLENGE (Authenticated student host)
    if (action === "create") {
      const { user, error: authErr } = await verifySupabaseBearerToken(req);
      if (authErr || !user?.id) {
        return res.status(401).json({
          error: "Please sign in free to host a challenge and view group results.",
          code: "AUTH_REQUIRED",
        });
      }
      const burst = checkBurstRateLimit(`create_ch:${user.id}`, 10, 10 * 60 * 1000);
      if (burst.limited) {
        return res.status(429).json({ error: "Too many challenges created recently. Please wait a few minutes." });
      }

      const examTrack = String(body.examTrack || "JAMB").toUpperCase() === "JUPEB" ? "JUPEB" : "JAMB";
      const subject = String(body.subject || (examTrack === "JAMB" ? "Use of English" : "Biology")).trim();
      const canonicalCode = UI_SUBJECT_TO_CANONICAL[subject];
      if (!canonicalCode) {
        return res.status(400).json({ error: `Unsupported subject: ${subject}` });
      }

      const questionCount = [5, 10, 15].includes(Number(body.questionCount)) ? Number(body.questionCount) : 10;
      const startMode = body.startMode === "open" ? "open" : "live";
      const leaderboardPublic = body.leaderboardPublic !== false;
      const allowLateJoin = body.allowLateJoin !== false;
      const durationSeconds = questionCount * 35; // ~35s per question

      // Pull published objective questions from CrediQ's verified question bank RPC
      const rpcRows = await sbRest(serviceKey, "rpc/get_published_questions_for_subject_v1", {
        method: "POST",
        body: JSON.stringify({
          p_exam_code: examTrack,
          p_subject_code: canonicalCode,
        }),
      }).catch(() => []);

      const rawList = Array.isArray(rpcRows) ? rpcRows : [];
      // Prefer self-contained text questions (no external diagram dependency) first
      const textOnlyPool = rawList
        .filter((r) => !r?.assetPath)
        .map((r) => normalizeServerObjectiveQuestion(r, subject))
        .filter(Boolean);
      const pool = textOnlyPool.length >= questionCount
        ? textOnlyPool
        : rawList.map((r) => normalizeServerObjectiveQuestion(r, subject)).filter(Boolean);

      if (pool.length < 3) {
        return res.status(400).json({
          error: `Not enough published ${examTrack} ${subject} questions available yet. Try another subject.`,
        });
      }

      const selectedQs = shuffleArray(pool).slice(0, Math.min(questionCount, pool.length));
      const hostName = sanitizeNickname(
        body.hostName || user.user_metadata?.full_name || user.user_metadata?.name || "Host"
      ).split(/\s+/)[0];
      const title =
        String(body.title || "").replace(/[<>]/g, "").trim().slice(0, 72) ||
        `${examTrack} ${subject} Challenge`;

      const code = randomCode(subject);
      const initialStatus = startMode === "open" ? "live" : "waiting";

      const inserted = await sbRest(serviceKey, "student_challenges", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          code,
          host_user_id: user.id,
          host_name: hostName,
          title,
          exam_track: examTrack,
          subject,
          start_mode: startMode,
          leaderboard_public: leaderboardPublic,
          allow_late_join: allowLateJoin,
          duration_seconds: durationSeconds,
          questions_json: selectedQs,
          status: initialStatus,
          started_at: initialStatus === "live" ? new Date().toISOString() : null,
        }),
      });

      const created = Array.isArray(inserted) ? inserted[0] : inserted;
      return res.status(200).json({
        ok: true,
        code: created.code,
        url: `https://crediq.com.ng/challenge/${created.code}`,
        challenge: {
          code: created.code,
          title: created.title,
          examTrack: created.exam_track,
          subject: created.subject,
          startMode: created.start_mode,
          status: created.status,
          questionCount: selectedQs.length,
          durationSeconds: created.duration_seconds,
          leaderboardPublic: created.leaderboard_public,
        },
      });
    }

    // 4. JOIN A CHALLENGE (No login required — nickname only!)
    if (action === "join") {
      const burst = checkBurstRateLimit(`join_ch:${clientIp}`, 30, 10 * 60 * 1000);
      if (burst.limited) {
        return res.status(429).json({ error: "Too many join attempts. Please wait a minute." });
      }
      const code = String(body.code || "").trim().toUpperCase();
      const nickname = sanitizeNickname(body.nickname);
      if (!code || nickname.length < 2) {
        return res.status(400).json({ error: "Enter a nickname (at least 2 characters)." });
      }

      const cRows = await sbRest(
        serviceKey,
        `student_challenges?code=eq.${encodeURIComponent(code)}&limit=1`
      );
      const challenge = Array.isArray(cRows) && cRows[0] ? cRows[0] : null;
      if (!challenge) return res.status(404).json({ error: "Challenge not found." });

      if (challenge.status === "cancelled") {
        return res.status(410).json({ error: "This challenge was cancelled by the host." });
      }
      if (challenge.status === "completed") {
        return res.status(410).json({ error: "This challenge has already ended." });
      }
      if (new Date(challenge.expires_at).getTime() <= Date.now()) {
        return res.status(410).json({ error: "This challenge link has expired." });
      }
      if (challenge.status === "live" && challenge.start_mode === "live" && !challenge.allow_late_join) {
        return res.status(409).json({ error: "This live challenge has already started and joining is closed." });
      }

      const existing = await sbRest(
        serviceKey,
        `challenge_participants?challenge_id=eq.${encodeURIComponent(challenge.id)}&status=neq.removed&select=id`
      );
      if (Array.isArray(existing) && existing.length >= MAX_PARTICIPANTS_PER_ROOM) {
        return res.status(429).json({
          error: "This challenge room has reached its current capacity. Ask the host to start a fresh room.",
        });
      }

      let userId = null;
      if (req.headers?.authorization) {
        const { user } = await verifySupabaseBearerToken(req);
        if (user?.id) userId = user.id;
      }

      const participantToken = crypto.randomBytes(16).toString("base64url");
      const fullQuestions = Array.isArray(challenge.questions_json) ? challenge.questions_json : [];

      await sbRest(serviceKey, "challenge_participants", {
        method: "POST",
        body: JSON.stringify({
          challenge_id: challenge.id,
          participant_token: participantToken,
          user_id: userId,
          nickname,
          status: "joined",
          total_questions: fullQuestions.length,
        }),
      });

      return res.status(200).json({
        ok: true,
        participantToken,
        nickname,
        status: challenge.status,
      });
    }

    // 5. HOST CONTROLS (Start / End / Cancel / Toggle Leaderboard)
    if (action === "host_control") {
      const { user, error: authErr } = await verifySupabaseBearerToken(req);
      if (authErr || !user?.id) {
        return res.status(401).json({ error: "Host authentication required." });
      }
      const code = String(body.code || "").trim().toUpperCase();
      const command = String(body.command || "").trim().toLowerCase();

      const cRows = await sbRest(
        serviceKey,
        `student_challenges?code=eq.${encodeURIComponent(code)}&limit=1`
      );
      const challenge = Array.isArray(cRows) && cRows[0] ? cRows[0] : null;
      if (!challenge) return res.status(404).json({ error: "Challenge not found." });
      if (challenge.host_user_id !== user.id) {
        return res.status(403).json({ error: "Only the host can control this challenge." });
      }

      const patch = {};
      if (command === "start") {
        patch.status = "live";
        patch.started_at = new Date().toISOString();
      } else if (command === "end") {
        patch.status = "completed";
        patch.ended_at = new Date().toISOString();
      } else if (command === "cancel") {
        patch.status = "cancelled";
        patch.ended_at = new Date().toISOString();
      } else if (command === "toggle_leaderboard") {
        patch.leaderboard_public = !challenge.leaderboard_public;
      } else if (command === "toggle_late_join") {
        patch.allow_late_join = !challenge.allow_late_join;
      } else {
        return res.status(400).json({ error: "Unknown host command." });
      }

      await sbRest(serviceKey, `student_challenges?id=eq.${encodeURIComponent(challenge.id)}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });

      return res.status(200).json({ ok: true, updated: patch });
    }

    // 6. SUBMIT ANSWERS (100% Server-Side Scoring!)
    if (action === "submit") {
      const code = String(body.code || "").trim().toUpperCase();
      const pToken = String(body.participantToken || "").trim();
      const answersMap = body.answers && typeof body.answers === "object" ? body.answers : {};
      const elapsedSeconds = Math.max(1, Math.min(7200, Math.round(Number(body.elapsedSeconds) || 60)));

      if (!code || !pToken) {
        return res.status(400).json({ error: "Missing challenge session." });
      }

      const cRows = await sbRest(
        serviceKey,
        `student_challenges?code=eq.${encodeURIComponent(code)}&limit=1`
      );
      const challenge = Array.isArray(cRows) && cRows[0] ? cRows[0] : null;
      if (!challenge) return res.status(404).json({ error: "Challenge not found." });

      const pRows = await sbRest(
        serviceKey,
        `challenge_participants?challenge_id=eq.${encodeURIComponent(challenge.id)}&participant_token=eq.${encodeURIComponent(pToken)}&limit=1`
      );
      const participant = Array.isArray(pRows) && pRows[0] ? pRows[0] : null;
      if (!participant) return res.status(403).json({ error: "Participant session not found." });

      const fullQuestions = Array.isArray(challenge.questions_json) ? challenge.questions_json : [];

      // Idempotent guard: never allow double-submission overwriting
      if (participant.status !== "submitted") {
        let score = 0;
        const graded = fullQuestions.map((q) => {
          const sel = String(answersMap[q.id] || "").trim().toUpperCase();
          const validSel = ["A", "B", "C", "D"].includes(sel) ? sel : null;
          const isCorrect = validSel === q.correctAnswer;
          if (isCorrect) score += 1;
          return {
            questionId: q.id,
            selected: validSel,
            correct: q.correctAnswer,
            isCorrect,
            topic: q.topic || "General",
          };
        });
        const total = Math.max(1, fullQuestions.length);
        const accuracyPct = Math.round((score / total) * 100);

        await sbRest(serviceKey, `challenge_participants?id=eq.${encodeURIComponent(participant.id)}`, {
          method: "PATCH",
          body: JSON.stringify({
            status: "submitted",
            score,
            total_questions: total,
            accuracy_pct: accuracyPct,
            elapsed_seconds: elapsedSeconds,
            answers_json: graded,
            submitted_at: new Date().toISOString(),
          }),
        });
      }

      return res.status(200).json({ ok: true, submitted: true });
    }

    // 7. REPORT A WRONG OR CONFUSING QUESTION (No login required!)
    if (action === "report_question") {
      const burst = checkBurstRateLimit(`ch_report:${clientIp}`, 15, 10 * 60 * 1000);
      if (burst.limited) {
        return res.status(429).json({ error: "Too many reports. Please wait a moment." });
      }
      const reason = String(body.reason || "Unclear or confusing question").trim().slice(0, 120);
      const note = String(body.note || "").trim().slice(0, 400);
      const questionText = String(body.questionText || "").trim().slice(0, 1000);
      const questionId = String(body.questionId || "").trim().slice(0, 120);
      const subject = String(body.subject || "").trim().slice(0, 80);
      const examTrack = String(body.examTrack || "JAMB").trim().slice(0, 20);
      const code = String(body.code || "").trim().toUpperCase().slice(0, 24);
      const nickname = sanitizeNickname(body.nickname || "ChallengeGuest");
      let revId = String(body.revisionId || "").trim();

      const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRe.test(revId) && uuidRe.test(questionId)) {
        try {
          const found = await sbRest(
            serviceKey,
            `question_revisions?question_id=eq.${encodeURIComponent(questionId)}&select=id&order=created_at.desc&limit=1`
          );
          if (Array.isArray(found) && found[0]?.id && uuidRe.test(found[0].id)) {
            revId = found[0].id;
          }
        } catch {}
      }

      const issueType =
        reason === "Missing diagram or image"
          ? "ASSET_MISSING"
          : reason === "Wrong answer key"
          ? "ANSWER_CONFLICT"
          : reason === "Confusing or typo" || reason === "Question has errors or typo"
          ? "MALFORMED"
          : reason === "Out of syllabus"
          ? "SYLLABUS_UNCERTAIN"
          : "REVIEW_REQUIRED";

      if (uuidRe.test(revId)) {
        try {
          await sbRest(serviceKey, "content_issues", {
            method: "POST",
            body: JSON.stringify({
              question_revision_id: revId,
              issue_type: issueType,
              status: "OPEN",
              details: {
                source: "CHALLENGE_REPORT",
                reason,
                note,
                external_content_id: questionId,
                question_text: questionText,
                subject,
                exam_track: examTrack,
                challenge_code: code,
                reporter_nickname: nickname,
              },
              created_by: `challenge:${nickname}`,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            }),
          });
        } catch (e) {
          console.error("[challenges] report_question insert error:", e?.message);
        }
      } else {
        console.log("[challenges] report_question (no revId):", { code, questionId, subject, reason, note });
      }

      return res.status(200).json({ ok: true, reported: true });
    }

    return res.status(400).json({ error: "Unsupported action." });
  } catch (err) {
    console.error("[challenges] error:", err);
    return res.status(500).json({ error: err?.message || "Challenge service error" });
  }
}
