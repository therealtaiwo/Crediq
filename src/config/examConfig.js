/**
 * CrediQ Multi-Exam Configuration & Canonical Catalog Mapping
 * Connects JUPEB, JAMB, and Dual-Track (BOTH) students to the existing
 * Supabase `exams`, `subjects`, `canonical_subjects`, and `learning_paths` tables.
 */

export const EXAM_TRACKS = {
  JUPEB: "JUPEB",
  JAMB: "JAMB",
};

export const EXAM_PREPARATION_MODES = {
  JUPEB_ONLY: "JUPEB",
  JAMB_ONLY: "JAMB",
  BOTH: "BOTH",
};

// Exact UUIDs from public.exams in Supabase (glkzjciuoqdcfkkavioj)
export const SUPABASE_EXAM_IDS = {
  JUPEB: "fee3c77e-ec15-5f5f-ba7b-09d7cd463db4",
  JAMB: "1325dbc8-5ce8-501c-8431-0a7b505006aa",
};

export const EXAM_ID_TO_CODE = {
  "fee3c77e-ec15-5f5f-ba7b-09d7cd463db4": "JUPEB",
  "1325dbc8-5ce8-501c-8431-0a7b505006aa": "JAMB",
  JUPEB: "JUPEB",
  JAMB: "JAMB",
};

// Exact UI display name -> Canonical Subject Code (public.canonical_subjects)
export const UI_SUBJECT_TO_CANONICAL_CODE = {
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
  French: "FRENCH",
  Igbo: "IGBO",
  Music: "MUSIC",
  "Visual Arts": "VISUAL_ARTS",
  Yoruba: "YORUBA",
};

export const CANONICAL_CODE_TO_UI_SUBJECT = {
  USE_OF_ENGLISH: "Use of English",
  PHYSICS: "Physics",
  CHEMISTRY: "Chemistry",
  BIOLOGY: "Biology",
  MATHEMATICS: "Mathematics",
  ECONOMICS: "Economics",
  GOVERNMENT: "Government",
  ACCOUNTING: "Accounting",
  BUSINESS_STUDIES: "Business Studies",
  COMMERCE: "Commerce",
  CHRISTIAN_RELIGIOUS_STUDIES: "CRS",
  ISLAMIC_RELIGIOUS_STUDIES: "IRS",
  GEOGRAPHY: "Geography",
  AGRICULTURAL_SCIENCE: "Agricultural Science",
  LITERATURE_IN_ENGLISH: "Literature in English",
  HISTORY: "History",
  FRENCH: "French",
  IGBO: "Igbo",
  MUSIC: "Music",
  VISUAL_ARTS: "Visual Arts",
  YORUBA: "Yoruba",
};

// Exact UUIDs from public.subjects in Supabase
export const SUPABASE_SUBJECT_IDS = {
  JUPEB: {
    PHYSICS: "e8792516-109c-5e7e-a733-eb1b7af52f2a",
    CHEMISTRY: "898b83cb-71ec-5c13-bbce-84ef9cd26820",
    BIOLOGY: "38632fac-5751-5b5a-947b-15467dd2432a",
    MATHEMATICS: "9a69348f-6539-5a0c-bdbb-92748be07b0e",
    ECONOMICS: "d760292b-8558-589f-8e5b-8101953c6c1f",
    GOVERNMENT: "1f540ce4-dd8f-5503-84c4-ca229da312cd",
    ACCOUNTING: "942e63ed-36cf-54b2-8505-23d80cd06fdf",
    BUSINESS_STUDIES: "e6109c63-ebf3-53e2-8b00-a161e7514cb0",
    CHRISTIAN_RELIGIOUS_STUDIES: "ea769632-d905-51cc-96f3-e512225ba624",
    GEOGRAPHY: "52e1095d-ee6d-578b-9c61-23b53ec6564c",
    AGRICULTURAL_SCIENCE: "04d730b9-d4c1-5ed7-aa3f-a9778b799a90",
    LITERATURE_IN_ENGLISH: "7346a273-38c0-5e9e-b68f-fa1a007d8b8f",
    HISTORY: "c6cf68cc-888e-5ba6-a7fe-d31e90c25d67",
    FRENCH: "825ce82c-052d-58ea-9c71-26c42e0bf0d8",
    IGBO: "0c3a6885-d15a-5c5d-a64f-96dbdbadc038",
    MUSIC: "f9af311d-d175-57b9-b2c5-972ed66382cb",
    VISUAL_ARTS: "847696dd-6427-5339-a629-747768942446",
    YORUBA: "bd3a5b0c-416c-5ab9-9698-0d6800205cbc",
    ISLAMIC_RELIGIOUS_STUDIES: "1bf83cd7-4e0d-5343-9e2f-7de8a10b5c19",
  },
  JAMB: {
    USE_OF_ENGLISH: "acc3de5d-48e3-5b6e-9480-9ebf0a3c7f7e",
    BIOLOGY: "716b6342-3aee-5f62-8c89-5b83872a4137",
    CHEMISTRY: "7da68c19-1647-5552-b584-150b1f56be4d",
    COMMERCE: "c02d6466-5db7-57ed-938d-3b6f78ea0f9d",
    CHRISTIAN_RELIGIOUS_STUDIES: "faddef69-0e20-5df0-8d99-3489b8786d0e",
    ECONOMICS: "5a3dc90b-9316-5ceb-a5d7-6b4c940cc232",
    GOVERNMENT: "fc812158-a0c3-5145-b24c-2c767052a285",
    LITERATURE_IN_ENGLISH: "8e279bff-6d25-5680-a5ea-f7440051bb34",
    MATHEMATICS: "caf4eb21-05a2-5adf-b32c-27e47f1e51cf",
    PHYSICS: "2112d1aa-e71d-5f83-a9a2-cb4992504ea3",
    ACCOUNTING: "ba353c77-4f43-558e-9d86-23dbe718ab4c",
  },
};

// Reverse map: subject UUID -> { examCode, canonicalCode, uiName }
export const SUBJECT_ID_LOOKUP = {};
for (const [examCode, map] of Object.entries(SUPABASE_SUBJECT_IDS)) {
  for (const [canonicalCode, uuid] of Object.entries(map)) {
    SUBJECT_ID_LOOKUP[uuid] = {
      examCode,
      canonicalCode,
      uiName: CANONICAL_CODE_TO_UI_SUBJECT[canonicalCode] || canonicalCode,
    };
  }
}

export function toCanonicalSubjectCode(subjectNameOrCode) {
  if (!subjectNameOrCode) return null;
  const trimmed = String(subjectNameOrCode).trim();
  if (UI_SUBJECT_TO_CANONICAL_CODE[trimmed]) return UI_SUBJECT_TO_CANONICAL_CODE[trimmed];
  const upper = trimmed.toUpperCase().replace(/[\s-]+/g, "_");
  if (CANONICAL_CODE_TO_UI_SUBJECT[upper]) return upper;
  return null;
}

export function isSubjectSupportedForExam(subjectNameOrCode, examTrack = "JUPEB") {
  const track = String(examTrack || "JUPEB").toUpperCase() === "JAMB" ? "JAMB" : "JUPEB";
  const canonicalCode = toCanonicalSubjectCode(subjectNameOrCode);
  return Boolean(canonicalCode && SUPABASE_SUBJECT_IDS[track]?.[canonicalCode]);
}

export function toUiSubjectName(canonicalOrIdOrName) {
  if (!canonicalOrIdOrName) return "";
  if (SUBJECT_ID_LOOKUP[canonicalOrIdOrName]) return SUBJECT_ID_LOOKUP[canonicalOrIdOrName].uiName;
  const code = toCanonicalSubjectCode(canonicalOrIdOrName);
  return (code && CANONICAL_CODE_TO_UI_SUBJECT[code]) || String(canonicalOrIdOrName);
}

export function subjectNamesToSupabaseIds(examCode, subjectNames = []) {
  const track = examCode === "JAMB" ? "JAMB" : "JUPEB";
  const map = SUPABASE_SUBJECT_IDS[track] || {};
  return subjectNames
    .map((name) => {
      if (SUBJECT_ID_LOOKUP[name]) {
        return SUBJECT_ID_LOOKUP[name].examCode === track ? name : null;
      }
      const code = toCanonicalSubjectCode(name);
      return code ? map[code] : null;
    })
    .filter(Boolean);
}

export function supabaseIdsToSubjectNames(subjectIds = [], examCode = null) {
  if (!Array.isArray(subjectIds)) return [];
  const track = examCode
    ? (String(examCode).toUpperCase() === "JAMB" ? "JAMB" : "JUPEB")
    : null;
  return subjectIds
    .map((id) => {
      if (SUBJECT_ID_LOOKUP[id]) {
        const entry = SUBJECT_ID_LOOKUP[id];
        if (track && entry.examCode !== track) return null;
        return entry.uiName;
      }
      return toUiSubjectName(id);
    })
    .filter(Boolean);
}

const getEnv = (key, fallback) => {
  try {
    if (typeof import.meta !== "undefined" && import.meta.env && import.meta.env[key]) {
      return import.meta.env[key];
    }
  } catch {}
  try {
    if (typeof process !== "undefined" && process.env && process.env[key]) {
      return process.env[key];
    }
  } catch {}
  return fallback;
};

export const EXAM_CONFIG = {
  JUPEB: {
    id: "JUPEB",
    examId: SUPABASE_EXAM_IDS.JUPEB,
    label: "JUPEB",
    fullName: "Joint Universities Preliminary Examinations Board",
    tagline: "Direct Entry (200 Level) A-Level Examination",
    subjectCount: 3,
    compulsorySubjects: [],
    availableSubjects: [
      "Physics",
      "Chemistry",
      "Biology",
      "Mathematics",
      "Economics",
      "Government",
      "Accounting",
      "Business Studies",
      "CRS",
      "IRS",
      "Geography",
      "Agricultural Science",
      "Literature in English",
      "History",
      "French",
      "Igbo",
      "Music",
      "Visual Arts",
      "Yoruba",
    ],
    supportsTheory: true,
    supportsCourseUnits: true,
    scoringSystem: {
      type: "POINTS_16",
      maxTotalPoints: 16,
      maxSubjectPoints: 5,
      noFailBonusPoint: 1,
      defaultTargetScore: 12,
      unitLabel: "pts",
    },
    defaultTimings: {
      10: 15 * 60,
      20: 30 * 60,
      40: 45 * 60,
      50: 60 * 60,
      150: 180 * 60,
    },
    cycle: {
      cycleLabel: getEnv("VITE_JUPEB_CYCLE_LABEL", "2026/2027 Session"),
      targetStartDate: getEnv("VITE_JUPEB_EXAM_START_DATE", "2027-08-02T08:00:00.000Z"),
      targetEndDate: getEnv("VITE_JUPEB_EXAM_END_DATE", "2027-08-13T17:00:00.000Z"),
    },
  },

  JAMB: {
    id: "JAMB",
    examId: SUPABASE_EXAM_IDS.JAMB,
    label: "JAMB UTME",
    fullName: "Joint Admissions and Matriculation Board (UTME)",
    tagline: "100 Level Unified Tertiary Matriculation Examination",
    subjectCount: 4,
    compulsorySubjects: ["Use of English"],
    availableSubjects: [
      "Use of English",
      "Mathematics",
      "Physics",
      "Chemistry",
      "Biology",
      "Economics",
      "Commerce",
      "Government",
      "CRS",
      "Literature in English",
      "Principles of Accounts",
    ],
    supportsTheory: false,
    supportsCourseUnits: false,
    scoringSystem: {
      type: "UTME_400",
      maxTotalScore: 400,
      maxSubjectScore: 100,
      defaultTargetScore: 280,
      unitLabel: "/ 400",
    },
    defaultTimings: {
      10: 8 * 60,
      20: 15 * 60,
      40: 30 * 60,
      60: 40 * 60,
      180: 120 * 60,
    },
    cycle: {
      cycleLabel: getEnv("VITE_JAMB_CYCLE_LABEL", "2027 UTME"),
      targetStartDate: getEnv("VITE_JAMB_EXAM_START_DATE", "2027-04-16T08:00:00.000Z"),
      targetEndDate: getEnv("VITE_JAMB_EXAM_END_DATE", "2027-04-26T17:00:00.000Z"),
    },
  },
};

export function getExamConfig(examTrack = "JUPEB") {
  const key = String(examTrack || "JUPEB").toUpperCase();
  return EXAM_CONFIG[key] || EXAM_CONFIG.JUPEB;
}

export function getExamTargetDate(examTrack = "JUPEB") {
  const cfg = getExamConfig(examTrack);
  const parsed = new Date(cfg.cycle.targetStartDate);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(Date.now() + 120 * 86400000);
  }
  return parsed;
}

export function getDaysUntilExam(examTrack = "JUPEB") {
  const target = getExamTargetDate(examTrack);
  const diffMs = target.getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / 86400000));
}

export function isWithinExamWindow(examTrack = "JUPEB") {
  const cfg = getExamConfig(examTrack);
  const now = new Date();
  const start = new Date(cfg.cycle.targetStartDate);
  const end = new Date(cfg.cycle.targetEndDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;
  return now >= start && now <= end;
}

export function computePremiumExpiryIso(examTrack = "JUPEB") {
  const cfg = getExamConfig(examTrack);
  const end = new Date(cfg.cycle.targetEndDate);
  const minExpiry = new Date(Date.now() + 90 * 86400000);
  if (Number.isNaN(end.getTime()) || end < minExpiry) {
    return new Date(Date.now() + 180 * 86400000).toISOString();
  }
  return end.toISOString();
}

/**
 * Computes JAMB UTME projected score out of 400 from per-subject stats.
 */
export function calcJambProjectedScore(subjects = [], subjectStats = []) {
  if (!Array.isArray(subjects) || subjects.length === 0) return 0;
  let total = 0;
  let counted = 0;
  for (const subj of subjects.slice(0, 4)) {
    const found = subjectStats.find((s) => s.subject === subj);
    if (found && typeof found.accuracy === "number") {
      total += Math.round(found.accuracy);
      counted++;
    }
  }
  if (counted === 0) return 0;
  return Math.min(400, Math.round((total / counted) * Math.min(4, subjects.length)));
}
