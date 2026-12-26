// api/class-test.js — CrediQ "Class Tests" (for Tutorial Centres) & "Challenge a Friend" (for Students)
import crypto from "node:crypto";
import {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY as SERVICE_KEY,
} from "./_lib/supabaseAdmin.js";
import { checkBurstRateLimit, getClientIp } from "./_lib/securityWatchdog.js";

const ALLOWED_ORIGINS = new Set([
  "https://crediq.com.ng",
  "https://www.crediq.com.ng",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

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

function setHeaders(req, res) {
  const origin = req?.headers?.origin || "";
  if (ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Cache-Control", "no-store");
}

function sbHeaders(extra = {}) {
  return {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

function verifyPartnerToken(req) {
  const auth = req.headers.authorization || "";
  const raw = auth.replace(/^Bearer\s+/i, "").trim();
  if (!raw || !raw.startsWith("cqpt_")) return null;
  const parts = raw.slice(5).split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac("sha256", SERVICE_KEY)
    .update(`partner_v1.${payload}`)
    .digest("base64url");
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data?.email || data.role !== "partner") return null;
    if (Date.now() / 1000 > Number(data.exp || 0)) return null;
    return { email: String(data.email).toLowerCase().trim() };
  } catch {
    return null;
  }
}

function stripHtml(html) {
  if (!html) return "";
  return String(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function randomCodePart(len = 4) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  const bytes = crypto.randomBytes(len);
  for (let i = 0; i < len; i += 1) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function makeShortPrefix(str, maxLen = 3) {
  const clean = String(str || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return clean.slice(0, maxLen) || "CQ";
}

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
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
    const text = stripHtml(typeof opt === "string" ? opt : opt?.text || opt?.label || "");
    if (!text || text.length < 1) return null;
    options[letters[i]] = text;
    if (opt && opt.id) idToLetter[String(opt.id)] = letters[i];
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
      ? row.pedagogicalSubtype
          .replace(/_/g, " ")
          .toLowerCase()
          .replace(/\b\w/g, (c) => c.toUpperCase())
      : fallbackSubject || "General");

  const explanation = stripHtml(
    row.explanation || `The correct answer is ${answerLetter}: ${options[answerLetter] || ""}`
  );

  return {
    id: String(row.id || crypto.randomUUID()),
    question,
    options,
    correctAnswer: answerLetter,
    explanation,
    topic: String(topic).trim() || "General",
  };
}

async function sbRest(path, options = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: sbHeaders(options.headers || {}),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Supabase ${path} failed (${res.status}): ${txt.slice(0, 160)}`);
  }
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) return res.json();
  return null;
}

export default async function handler(req, res) {
  setHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (!SERVICE_KEY) {
    return res.status(500).json({ error: "Server missing SUPABASE_SERVICE_ROLE_KEY" });
  }

  try {
    // ── GET: Fetch available topics, Partner's Class Tests Dashboard, OR public test by code ──
    if (req.method === "GET") {
      // 0. Live available topics + question counts for any Exam + Subject (for custom Class Test builder)
      if (String(req.query?.topics || "") === "1") {
        const examTrack = String(req.query?.exam || "JUPEB").toUpperCase() === "JAMB" ? "JAMB" : "JUPEB";
        const subject = String(req.query?.subject || "Physics").trim();
        const canonicalCode = UI_SUBJECT_TO_CANONICAL[subject];
        if (!canonicalCode) {
          return res.status(200).json({ examTrack, subject, totalQuestions: 0, topics: [] });
        }
        const rpcRows = await sbRest("rpc/get_published_questions_for_subject_v1", {
          method: "POST",
          body: JSON.stringify({
            p_exam_code: examTrack,
            p_subject_code: canonicalCode,
          }),
        }).catch(() => []);
        const cleanPool = (Array.isArray(rpcRows) ? rpcRows : [])
          .map((row) => normalizeServerObjectiveQuestion(row, subject))
          .filter(Boolean);
        const counts = {};
        for (const q of cleanPool) {
          const t = String(q.topic || "General").trim();
          counts[t] = (counts[t] || 0) + 1;
        }
        const topics = Object.entries(counts)
          .map(([topic, count]) => ({ topic, count }))
          .sort((a, b) => b.count - a.count);
        return res.status(200).json({
          examTrack,
          subject,
          totalQuestions: cleanPool.length,
          topics,
        });
      }

      // 1. Partner's own Class Tests + live student results & top weak topics
      if (String(req.query?.mine || "") === "1") {
        const partnerUser = verifyPartnerToken(req);
        if (!partnerUser) {
          return res.status(401).json({ error: "Partner session expired. Please sign in again." });
        }
        const safeEmail = encodeURIComponent(partnerUser.email);
        const refRows = await sbRest(
          `referrals?select=referral_code,partner_name&partner_email=ilike.${safeEmail}&limit=20`
        );
        const partnerCodes = (refRows || [])
          .map((r) => String(r.referral_code || "").trim().toUpperCase())
          .filter(Boolean);

        const testsByEmail = await sbRest(
          `class_tests?select=id,code,kind,partner_code,creator_name,title,exam_track,subject,topic_filter,time_limit_mins,teacher_note,show_review,question_count,is_active,created_at&kind=eq.class_test&creator_email=ilike.${safeEmail}&order=created_at.desc&limit=30`
        );

        let allTests = Array.isArray(testsByEmail) ? testsByEmail : [];
        if (partnerCodes.length > 0) {
          const inList = partnerCodes.map((c) => `"${c}"`).join(",");
          const testsByCode = await sbRest(
            `class_tests?select=id,code,kind,partner_code,creator_name,title,exam_track,subject,topic_filter,time_limit_mins,teacher_note,show_review,question_count,is_active,created_at&kind=eq.class_test&partner_code=in.(${encodeURIComponent(inList)})&order=created_at.desc&limit=30`
          ).catch(() => []);
          const seen = new Set(allTests.map((t) => t.id));
          for (const t of testsByCode || []) {
            if (!seen.has(t.id)) {
              seen.add(t.id);
              allTests.push(t);
            }
          }
        }

        const testIds = allTests.map((t) => t.id);
        let submissions = [];
        if (testIds.length > 0) {
          const idList = testIds.map((id) => `"${id}"`).join(",");
          submissions = await sbRest(
            `class_test_submissions?select=id,test_id,student_name,score,total,pct,wrong_topics,duration_sec,created_at&test_id=in.(${encodeURIComponent(idList)})&order=created_at.desc&limit=600`
          ).catch(() => []);
        }

        const subsByTest = {};
        for (const sub of submissions || []) {
          if (!subsByTest[sub.test_id]) subsByTest[sub.test_id] = [];
          subsByTest[sub.test_id].push(sub);
        }

        const enriched = allTests.map((t) => {
          const subs = subsByTest[t.id] || [];
          const attempts = subs.length;
          const avgPct =
            attempts > 0
              ? Math.round(subs.reduce((acc, s) => acc + (Number(s.pct) || 0), 0) / attempts)
              : 0;

          const topicMissCount = {};
          for (const s of subs) {
            const seenInStudent = new Set();
            for (const wt of Array.isArray(s.wrong_topics) ? s.wrong_topics : []) {
              const cleanT = String(wt || "").trim();
              if (!cleanT || seenInStudent.has(cleanT)) continue;
              seenInStudent.add(cleanT);
              topicMissCount[cleanT] = (topicMissCount[cleanT] || 0) + 1;
            }
          }

          const topWeakTopics = Object.entries(topicMissCount)
            .map(([topic, count]) => ({
              topic,
              studentsMissed: count,
              missPct: attempts > 0 ? Math.round((count / attempts) * 100) : 0,
            }))
            .sort((a, b) => b.studentsMissed - a.studentsMissed)
            .slice(0, 3);

          const recentSubmissions = subs.slice(0, 25).map((s) => ({
            id: s.id,
            studentName: s.student_name,
            score: s.score,
            total: s.total,
            pct: s.pct,
            createdAt: s.created_at,
          }));

          return {
            id: t.id,
            code: t.code,
            partnerCode: t.partner_code,
            title: t.title,
            examTrack: t.exam_track,
            subject: t.subject,
            topicFilter: t.topic_filter || "All Topics",
            timeLimitMins: Number(t.time_limit_mins) || 0,
            teacherNote: t.teacher_note || "",
            showReview: t.show_review !== false,
            questionCount: t.question_count,
            shareUrl: `https://crediq.com.ng/?test=${encodeURIComponent(t.code)}`,
            createdAt: t.created_at,
            attempts,
            avgPct,
            topWeakTopics,
            recentSubmissions,
          };
        });

        return res.status(200).json({ tests: enriched });
      }

      // 2. Public fetch of a Class Test or Friend Challenge by code (answers stripped!)
      const rawCode = String(req.query?.code || "").trim().toUpperCase();
      if (!rawCode || !/^[A-Z0-9_-]{3,28}$/.test(rawCode)) {
        return res.status(400).json({ error: "Invalid test or challenge code." });
      }

      const rows = await sbRest(
        `class_tests?select=id,code,kind,partner_code,creator_name,title,exam_track,subject,topic_filter,time_limit_mins,teacher_note,show_review,question_count,questions_json,challenger_score,challenger_total,is_active,created_at&code=eq.${encodeURIComponent(rawCode)}&limit=1`
      );
      const test = rows?.[0];
      if (!test || !test.is_active) {
        return res.status(404).json({ error: "This test link was not found or has ended." });
      }

      const subs = await sbRest(
        `class_test_submissions?select=student_name,score,total,pct,created_at&test_id=eq.${encodeURIComponent(test.id)}&order=pct.desc,duration_sec.asc&limit=10`
      ).catch(() => []);

      const safeQuestions = (Array.isArray(test.questions_json) ? test.questions_json : []).map(
        (q, idx) => ({
          id: q.id || String(idx),
          question: q.question,
          options: q.options,
          topic: q.topic || test.subject,
        })
      );

      return res.status(200).json({
        code: test.code,
        kind: test.kind,
        partnerCode: test.partner_code || null,
        creatorName: test.creator_name,
        title: test.title,
        examTrack: test.exam_track,
        subject: test.subject,
        topicFilter: test.topic_filter || "All Topics",
        timeLimitMins: Number(test.time_limit_mins) || 0,
        teacherNote: test.teacher_note || "",
        showReview: test.show_review !== false,
        questionCount: safeQuestions.length,
        challengerScore: test.challenger_score,
        challengerTotal: test.challenger_total,
        questions: safeQuestions,
        attemptsCount: (subs || []).length,
        leaderboard: (subs || []).slice(0, 5).map((s) => ({
          studentName: s.student_name,
          score: s.score,
          total: s.total,
          pct: s.pct,
        })),
      });
    }

    // ── POST: Create Class Test, Create Challenge, or Submit Answers ──────────
    if (req.method === "POST") {
      const { action, ...body } = req.body || {};

      // A. Partner creates a Class Test (authenticated via Partner Portal token)
      if (action === "create_class_test") {
        const partnerUser = verifyPartnerToken(req);
        if (!partnerUser) {
          return res.status(401).json({ error: "Please sign in to your Partner Portal first." });
        }
        const limit = checkBurstRateLimit(`create_ct:${partnerUser.email}`, 15, 60 * 60 * 1000);
        if (limit.limited) {
          return res.status(429).json({ error: "Too many Class Tests created this hour. Please wait a bit." });
        }

        const examTrack = String(body.examTrack || "JUPEB").toUpperCase() === "JAMB" ? "JAMB" : "JUPEB";
        const subject = String(body.subject || "Physics").trim();
        const canonicalCode = UI_SUBJECT_TO_CANONICAL[subject];
        if (!canonicalCode) {
          return res.status(400).json({ error: `Unsupported subject: ${subject}` });
        }
        const questionCount = Math.max(5, Math.min(30, Number(body.questionCount) || 10));
        const customTitle = String(body.title || "").trim().slice(0, 72);
        const requestedTopics = Array.isArray(body.topics)
          ? body.topics.map((t) => String(t || "").trim()).filter(Boolean)
          : body.topic && String(body.topic).trim().toLowerCase() !== "all"
          ? [String(body.topic).trim()]
          : [];
        const timeLimitMins = Math.max(0, Math.min(120, Math.round(Number(body.timeLimitMins) || 0)));
        const teacherNote = String(body.teacherNote || "").trim().slice(0, 220);
        const showReview = body.showReview !== false;

        // Verify partner owns this partnerCode
        const safeEmail = encodeURIComponent(partnerUser.email);
        const refRows = await sbRest(
          `referrals?select=referral_code,partner_name&partner_email=ilike.${safeEmail}&limit=20`
        );
        const requestedCode = String(body.partnerCode || "").trim().toUpperCase();
        const matchedPartner =
          (refRows || []).find((r) => String(r.referral_code || "").toUpperCase() === requestedCode) ||
          (refRows || [])[0];
        if (!matchedPartner) {
          return res.status(403).json({ error: "No active partner profile found for this account." });
        }

        // Fetch real published questions from Supabase RPC
        const rpcRows = await sbRest("rpc/get_published_questions_for_subject_v1", {
          method: "POST",
          body: JSON.stringify({
            p_exam_code: examTrack,
            p_subject_code: canonicalCode,
          }),
        });

        const cleanPool = (Array.isArray(rpcRows) ? rpcRows : [])
          .map((row) => normalizeServerObjectiveQuestion(row, subject))
          .filter(Boolean);

        // Apply teacher's topic selection if chosen (supports 1 or multiple selected topics!)
        let filteredPool = cleanPool;
        if (requestedTopics.length > 0) {
          const wantedLower = requestedTopics.map((t) => t.toLowerCase());
          const topicMatched = cleanPool.filter((q) => {
            const qt = String(q.topic || "").toLowerCase();
            return wantedLower.some((w) => qt === w || qt.includes(w) || w.includes(qt));
          });
          if (topicMatched.length >= 5) {
            filteredPool = topicMatched;
          } else if (topicMatched.length > 0) {
            // Keep all matched topic questions first, then top up from same subject if < 5
            const matchedIds = new Set(topicMatched.map((q) => q.id));
            const extras = shuffleArray(cleanPool.filter((q) => !matchedIds.has(q.id)));
            filteredPool = [...topicMatched, ...extras.slice(0, Math.max(0, questionCount - topicMatched.length))];
          }
        }

        if (filteredPool.length < 5) {
          return res.status(400).json({
            error: `Not enough published ${examTrack} ${subject} questions available yet. Try another subject.`,
          });
        }

        const picked =
          requestedTopics.length > 0 && filteredPool.length <= questionCount
            ? shuffleArray(filteredPool)
            : shuffleArray(filteredPool).slice(0, Math.min(questionCount, filteredPool.length));
        const partnerCode = String(matchedPartner.referral_code).toUpperCase();
        const partnerName = String(matchedPartner.partner_name || partnerCode).trim();
        const code = `${makeShortPrefix(partnerCode, 3)}-${makeShortPrefix(subject, 3)}-${randomCodePart(3)}`;
        const topicFilterLabel = requestedTopics.length > 0 ? requestedTopics.join(", ") : "All Topics";
        const title =
          customTitle ||
          (requestedTopics.length === 1
            ? `${requestedTopics[0]} · ${examTrack} ${subject}`
            : `${examTrack} ${subject} Class Test`);

        const inserted = await sbRest("class_tests", {
          method: "POST",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({
            code,
            kind: "class_test",
            partner_code: partnerCode,
            creator_name: partnerName,
            creator_email: partnerUser.email,
            title,
            exam_track: examTrack,
            subject,
            topic_filter: topicFilterLabel,
            time_limit_mins: timeLimitMins,
            teacher_note: teacherNote || null,
            show_review: showReview,
            question_count: picked.length,
            questions_json: picked,
          }),
        });

        const row = inserted?.[0];
        return res.status(200).json({
          ok: true,
          test: {
            id: row?.id,
            code,
            partnerCode,
            title,
            examTrack,
            subject,
            topicFilter: topicFilterLabel,
            timeLimitMins,
            teacherNote,
            showReview,
            questionCount: picked.length,
            shareUrl: `https://crediq.com.ng/?test=${encodeURIComponent(code)}`,
          },
        });
      }

      // B. Student creates a "Challenge a Friend" link from their finished session
      if (action === "create_challenge") {
        const ip = getClientIp(req);
        const limit = checkBurstRateLimit(`create_chal:${ip}`, 20, 60 * 60 * 1000);
        if (limit.limited) {
          return res.status(429).json({ error: "Too many challenges created recently. Try again shortly." });
        }

        const examTrack = String(body.examTrack || "JAMB").toUpperCase() === "JUPEB" ? "JUPEB" : "JAMB";
        const subject = String(body.subject || "Physics").trim().slice(0, 48);
        const creatorName = String(body.creatorName || "A Scholar").trim().slice(0, 32) || "A Scholar";
        const challengerScore = Math.max(0, Number(body.challengerScore) || 0);
        const rawQuestions = Array.isArray(body.questions) ? body.questions : [];

        // Normalize up to 10 valid objective questions from the student's session
        let cleanQuestions = rawQuestions
          .filter((q) => q && q.question && q.options && typeof q.options === "object")
          .slice(0, 10)
          .map((q, idx) => ({
            id: String(q.id || idx),
            question: String(q.question).trim(),
            options: {
              A: String(q.options.A || ""),
              B: String(q.options.B || ""),
              C: String(q.options.C || ""),
              D: String(q.options.D || ""),
            },
            correctAnswer: ["A", "B", "C", "D"].includes(String(q.correctAnswer || q.answer || "").toUpperCase())
              ? String(q.correctAnswer || q.answer).toUpperCase()
              : "A",
            explanation: String(q.explanation || "").trim(),
            topic: String(q.topic || subject).trim(),
          }))
          .filter((q) => q.options.A && q.options.B && q.options.C && q.options.D);

        // Fallback: if session didn't carry full options, pull 10 real questions for that subject
        if (cleanQuestions.length < 5) {
          const canonicalCode = UI_SUBJECT_TO_CANONICAL[subject];
          if (canonicalCode) {
            const rpcRows = await sbRest("rpc/get_published_questions_for_subject_v1", {
              method: "POST",
              body: JSON.stringify({ p_exam_code: examTrack, p_subject_code: canonicalCode }),
            }).catch(() => []);
            cleanQuestions = shuffleArray(
              (Array.isArray(rpcRows) ? rpcRows : [])
                .map((r) => normalizeServerObjectiveQuestion(r, subject))
                .filter(Boolean)
            ).slice(0, 10);
          }
        }

        if (cleanQuestions.length < 5) {
          return res.status(400).json({ error: "Could not package enough questions for this challenge." });
        }

        const effectiveTotal = Math.max(cleanQuestions.length, Number(body.challengerTotal) || cleanQuestions.length);
        const scaledScore =
          effectiveTotal !== cleanQuestions.length
            ? Math.round((challengerScore / Math.max(1, effectiveTotal)) * cleanQuestions.length)
            : Math.min(cleanQuestions.length, challengerScore);

        const code = `${makeShortPrefix(subject, 3)}-${randomCodePart(4)}`;
        const title = `${creatorName}’s ${examTrack} ${subject} Challenge`;

        await sbRest("class_tests", {
          method: "POST",
          body: JSON.stringify({
            code,
            kind: "challenge",
            partner_code: null,
            creator_name: creatorName,
            creator_email: null,
            title,
            exam_track: examTrack,
            subject,
            question_count: cleanQuestions.length,
            questions_json: cleanQuestions,
            challenger_score: scaledScore,
            challenger_total: cleanQuestions.length,
          }),
        });

        return res.status(200).json({
          ok: true,
          code,
          url: `https://crediq.com.ng/?challenge=${encodeURIComponent(code)}`,
          challengerScore: scaledScore,
          challengerTotal: cleanQuestions.length,
        });
      }

      // C. Public Student / Friend submits answers -> Server-side grading & live leaderboard
      if (action === "submit") {
        const ip = getClientIp(req);
        const limit = checkBurstRateLimit(`submit_ct:${ip}`, 30, 10 * 60 * 1000);
        if (limit.limited) {
          return res.status(429).json({ error: "Too many submissions from this device. Please wait a minute." });
        }

        const rawCode = String(body.code || "").trim().toUpperCase();
        const studentName = String(body.studentName || "Scholar").trim().slice(0, 40) || "Scholar";
        const answers = body.answers && typeof body.answers === "object" ? body.answers : {};
        const durationSec = Math.max(0, Math.min(7200, Math.round(Number(body.durationSec) || 0)));

        const rows = await sbRest(
          `class_tests?select=id,code,kind,partner_code,creator_name,title,exam_track,subject,show_review,questions_json,challenger_score,challenger_total&code=eq.${encodeURIComponent(rawCode)}&limit=1`
        );
        const test = rows?.[0];
        if (!test) {
          return res.status(404).json({ error: "Test not found." });
        }

        const qs = Array.isArray(test.questions_json) ? test.questions_json : [];
        let score = 0;
        const wrongTopics = [];
        const review = qs.map((q, idx) => {
          const qid = String(q.id || idx);
          const picked = String(answers[qid] ?? answers[idx] ?? "").toUpperCase();
          const correctAnswer = String(q.correctAnswer || "A").toUpperCase();
          const isCorrect = picked === correctAnswer;
          if (isCorrect) score += 1;
          else if (q.topic) wrongTopics.push(String(q.topic));
          return {
            id: qid,
            question: q.question,
            options: q.options,
            picked: picked || null,
            correctAnswer,
            correct: isCorrect,
            topic: q.topic || test.subject,
            explanation: q.explanation || `The correct answer is ${correctAnswer}.`,
          };
        });

        const total = Math.max(1, qs.length);
        const pct = Math.round((score / total) * 100);

        await sbRest("class_test_submissions", {
          method: "POST",
          body: JSON.stringify({
            test_id: test.id,
            student_name: studentName,
            score,
            total,
            pct,
            wrong_topics: Array.from(new Set(wrongTopics)),
            duration_sec: durationSec,
          }),
        });

        const subs = await sbRest(
          `class_test_submissions?select=student_name,score,total,pct,created_at&test_id=eq.${encodeURIComponent(test.id)}&order=pct.desc,duration_sec.asc&limit=10`
        ).catch(() => []);

        const headToHead =
          test.kind === "challenge" && typeof test.challenger_score === "number"
            ? {
                challengerName: test.creator_name,
                challengerScore: test.challenger_score,
                challengerTotal: test.challenger_total || total,
                beatChallenger: score > test.challenger_score,
                tied: score === test.challenger_score,
              }
            : null;

        const allowReview = test.show_review !== false;

        return res.status(200).json({
          ok: true,
          code: test.code,
          kind: test.kind,
          partnerCode: test.partner_code || null,
          examTrack: test.exam_track,
          subject: test.subject,
          studentName,
          score,
          total,
          pct,
          wrongTopics: Array.from(new Set(wrongTopics)),
          headToHead,
          showReview: allowReview,
          review: allowReview ? review : [],
          leaderboard: (subs || []).slice(0, 6).map((s) => ({
            studentName: s.student_name,
            score: s.score,
            total: s.total,
            pct: s.pct,
          })),
        });
      }

      return res.status(400).json({ error: "Unknown action." });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    console.error("[api/class-test] error:", err);
    return res.status(500).json({ error: err?.message || "Server error" });
  }
}
