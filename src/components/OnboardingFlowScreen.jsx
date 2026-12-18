import React, { useState, useMemo, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { QMascotImage } from "./CrediQIcons";
import { PlanRevealCinema } from "./MotionPrimitives";
import { getDaysUntilExam } from "../config/examConfig";
import { saveLearnerOnboardingAndPaths } from "../services/supabaseBridge";

// ─── OFFICIAL SUBJECT LISTS (Matched to Screenshots & Supabase Subject Catalogs) ───
const JAMB_SUBJECT_LIST = [
  "Biology",
  "Chemistry",
  "Commerce",
  "Christian Religious Studies",
  "Economics",
  "Use of English",
  "Government",
  "Literature-in-English",
  "Mathematics",
  "Physics",
  "Principles of Accounts",
  "Geography",
  "Agricultural Science",
];

const JUPEB_SUBJECT_LIST = [
  "Physics",
  "Chemistry",
  "Biology",
  "Mathematics",
  "Economics",
  "Government",
  "Accounting",
  "Business Studies",
  "Christian Religious Studies",
  "Geography",
  "Agricultural Science",
  "Literature in English",
];

// Normalize subject names between UI display and Supabase bridge
export function normalizeSubjectForBackend(sub, examTrack) {
  if (!sub) return sub;
  if (sub === "Literature-in-English") return "Literature in English";
  if (sub === "Christian Religious Studies" && examTrack === "JUPEB") return "CRS";
  return sub;
}

// Governed Shared Foundations from CREDIQ_JAMB_JUPEB_CURRICULUM_RECONCILIATION_V1
// (CREDIQ_SHARED_FOUNDATION_CANDIDATES.md — HIGH-confidence bilateral concept overlaps)
const SHARED_FOUNDATIONS_BY_SUBJECT = {
  Physics: {
    concept: "Projectile Motion",
    jambSubject: "Physics",
    jupebSubject: "Physics",
  },
  Chemistry: {
    concept: "Atomic Structure & Bonding",
    jambSubject: "Chemistry",
    jupebSubject: "Chemistry",
  },
  Biology: {
    concept: "Plant & Animal Cell Structure",
    jambSubject: "Biology",
    jupebSubject: "Biology",
  },
  Mathematics: {
    concept: "Sets & Venn Diagrams",
    jambSubject: "Mathematics",
    jupebSubject: "Mathematics",
  },
  Economics: {
    concept: "Demand, Supply & Price System",
    jambSubject: "Economics",
    jupebSubject: "Economics",
  },
  Government: {
    concept: "Constitution & Rule of Law",
    jambSubject: "Government",
    jupebSubject: "Government",
  },
  Accounting: {
    concept: "Bookkeeping & Trial Balance",
    jambSubject: "Principles of Accounts",
    jupebSubject: "Accounting",
  },
  "Principles of Accounts": {
    concept: "Bookkeeping & Trial Balance",
    jambSubject: "Principles of Accounts",
    jupebSubject: "Accounting",
  },
  "Literature in English": {
    concept: "Drama Elements & Analysis",
    jambSubject: "Literature-in-English",
    jupebSubject: "Literature in English",
  },
  "Literature-in-English": {
    concept: "Drama Elements & Analysis",
    jambSubject: "Literature-in-English",
    jupebSubject: "Literature in English",
  },
};

function findBestSharedFoundation(jambSubs, jupebSubs) {
  const normJamb = jambSubs.map((s) =>
    s === "Literature-in-English" ? "Literature in English" : s
  );
  const normJupeb = jupebSubs.map((s) => (s === "CRS" ? "Christian Religious Studies" : s));

  for (const js of normJupeb) {
    if (normJamb.includes(js) && SHARED_FOUNDATIONS_BY_SUBJECT[js]) {
      return SHARED_FOUNDATIONS_BY_SUBJECT[js];
    }
    if (
      js === "Accounting" &&
      (normJamb.includes("Principles of Accounts") || normJamb.includes("Accounting"))
    ) {
      return SHARED_FOUNDATIONS_BY_SUBJECT.Accounting;
    }
  }
  return SHARED_FOUNDATIONS_BY_SUBJECT.Physics;
}

// ─── ANIMATED NUMBER COUNTER FOR WOW BRIEFS ─────────────────────────────────
function AnimatedCountUp({ target = 180, durationMs = 1100 }) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    let start = null;
    let rafId;
    const step = (ts) => {
      if (!start) start = ts;
      const progress = Math.min(1, (ts - start) / durationMs);
      // easeOutQuart
      const eased = 1 - Math.pow(1 - progress, 4);
      setVal(Math.round(eased * target));
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);
  return <>{val}</>;
}

// ─── 1. WELCOME / SPLASH SCREEN ("Hi, I'm Q.") ──────────────────────────────
export function WelcomeScreen({ onContinue, onSignIn, showSignIn = true }) {
  const [infoOpen, setInfoOpen] = useState(false);
  const sheetTouchY = useRef(null);

  return (
    <div
      className="cq-page-shell"
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        minHeight: "100dvh",
        paddingBottom: "32px",
      }}
    >
      <div
        className="cq-container"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          paddingTop: "16px",
          flex: 1,
        }}
      >
        {/* Minimal top bar: single clean "About CrediQ" pill (zero footer clutter) */}
        <div
          style={{
            width: "100%",
            display: "flex",
            justifyContent: "flex-end",
            marginBottom: "14px",
          }}
        >
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "7px 13px",
              borderRadius: "999px",
              border: "1px solid rgba(11, 70, 68, 0.14)",
              background: "rgba(255, 255, 255, 0.78)",
              backdropFilter: "blur(8px)",
              color: "#0B4644",
              fontSize: "12.5px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: "6px",
                height: "6px",
                borderRadius: "50%",
                background: "#FAB008",
              }}
            />
            About CrediQ
          </button>
        </div>
        {/* Mascot + "Higher starts here." Callout */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 20 }}
          style={{
            position: "relative",
            width: "100%",
            maxWidth: "340px",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            marginTop: "8px",
            marginBottom: "8px",
          }}
        >
          {/* Left Callout ("Higher starts here." + 3 green speech lines) */}
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.25, duration: 0.45 }}
            style={{
              position: "absolute",
              left: "4px",
              top: "31%",
              display: "flex",
              alignItems: "center",
              gap: "5px",
              zIndex: 2,
            }}
          >
            <div
              style={{
                fontFamily: "var(--cq-font)",
                fontSize: "15px",
                fontWeight: 800,
                color: "#0B4644",
                lineHeight: 1.05,
                textAlign: "left",
                letterSpacing: "-0.02em",
              }}
            >
              Higher
              <br />
              starts here<span className="cq-gold-dot">.</span>
            </div>
            <svg width="20" height="32" viewBox="0 0 20 32" fill="none" aria-hidden="true">
              <path d="M3 5L15 11" stroke="#23B24B" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M2 16H16" stroke="#23B24B" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M3 27L15 21" stroke="#23B24B" strokeWidth="3.5" strokeLinecap="round" />
            </svg>
          </motion.div>

          <motion.div
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
            style={{ width: "260px", height: "260px", marginLeft: "28px" }}
          >
            <QMascotImage
              pose="neutral"
              priority={true}
              size={512}
              alt="Q, the CrediQ mascot"
              style={{ width: "100%", height: "100%", objectFit: "contain" }}
            />
          </motion.div>
        </motion.div>

        {/* "Hi, I'm Q." */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          style={{
            fontSize: "24px",
            fontWeight: 600,
            color: "#0B4644",
            letterSpacing: "-0.015em",
            marginTop: "4px",
            marginBottom: "14px",
          }}
        >
          Hi, I’m Q<span className="cq-gold-dot">.</span>
        </motion.div>

        {/* Main Hero Headline */}
        <motion.h1
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          style={{
            fontSize: "clamp(32px, 8.5vw, 40px)",
            fontWeight: 800,
            color: "#0B4644",
            lineHeight: 1.12,
            letterSpacing: "-0.025em",
            marginBottom: "18px",
          }}
        >
          Study smarter<span className="cq-gold-dot">.</span>
          <br />
          Know what to fix<span className="cq-gold-dot">.</span>
        </motion.h1>

        {/* Subheadline */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          style={{
            fontSize: "17px",
            fontWeight: 400,
            color: "#56645E",
            lineHeight: 1.48,
            maxWidth: "320px",
            marginBottom: "32px",
          }}
        >
          I’ll help you know what matters
          <br />
          and what to do next.
        </motion.p>

        {/* Primary Continue CTA */}
        <div style={{ width: "100%", marginTop: "auto" }}>
          <button
            type="button"
            onClick={onContinue}
            style={{
              width: "100%",
              height: "58px",
              borderRadius: "16px",
              background: "#0B4644",
              color: "#FFFFFF",
              border: "none",
              fontSize: "18px",
              fontWeight: 700,
              cursor: "pointer",
              transition: "transform 120ms ease, background 150ms ease",
            }}
          >
            Continue
          </button>

          {showSignIn && onSignIn && (
            <button
              type="button"
              onClick={onSignIn}
              style={{
                marginTop: "18px",
                background: "none",
                border: "none",
                color: "#56645E",
                fontSize: "15px",
                fontWeight: 600,
                cursor: "pointer",
                padding: "6px 12px",
              }}
            >
              Already have an account? Sign in
            </button>
          )}
        </div>
      </div>

      {/* Clean Bottom Sheet for Product Info, Pricing, Exams & Support */}
      <AnimatePresence>
        {infoOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setInfoOpen(false)}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 500,
              background: "rgba(6, 33, 27, 0.45)",
              backdropFilter: "blur(4px)",
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "center",
            }}
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => {
                sheetTouchY.current = e.touches[0].clientY;
              }}
              onTouchEnd={(e) => {
                if (sheetTouchY.current !== null) {
                  const dy = e.changedTouches[0].clientY - sheetTouchY.current;
                  if (dy > 65) setInfoOpen(false);
                  sheetTouchY.current = null;
                }
              }}
              style={{
                width: "100%",
                maxWidth: "460px",
                background: "#FFFCF3",
                borderRadius: "26px 26px 0 0",
                padding: "12px 20px 28px",
                boxShadow: "0 -16px 48px rgba(6, 33, 27, 0.22)",
                textAlign: "left",
              }}
            >
              <div
                style={{
                  width: "40px",
                  height: "4px",
                  borderRadius: "99px",
                  background: "#D4DDD7",
                  margin: "0 auto 16px",
                }}
              />
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "6px",
                }}
              >
                <div style={{ fontSize: "20px", fontWeight: 900, color: "#0B4644", letterSpacing: "-0.02em" }}>
                  CrediQ<span style={{ color: "#FAB008" }}>.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setInfoOpen(false)}
                  aria-label="Close"
                  style={{
                    width: "32px",
                    height: "32px",
                    borderRadius: "50%",
                    border: "1px solid #E4E8E3",
                    background: "#FFFFFF",
                    color: "#0B4644",
                    fontSize: "14px",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  ✕
                </button>
              </div>
              <p style={{ fontSize: "13.5px", color: "#56645E", margin: "0 0 16px", lineHeight: 1.45 }}>
                Learning doesn’t stop at the classroom. Built to complement school and tutorial centres for JAMB &amp; JUPEB students.
              </p>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                {[
                  { title: "JAMB UTME", sub: "4 subjects · Past papers", href: "/jamb.html" },
                  { title: "JUPEB", sub: "Objective + Theory", href: "/jupeb.html" },
                  { title: "Pricing & Plans", sub: "Free daily study · Pass", href: "/about.html#pricing" },
                  { title: "Our Story", sub: "Why we built CrediQ", href: "/founder.html" },
                  { title: "Partner Portal", sub: "Centres & schools", href: "/partner" },
                  { title: "WhatsApp Support", sub: "Message us directly", href: "https://wa.me/2348028278538", external: true },
                ].map((item) => (
                  <a
                    key={item.title}
                    href={item.href}
                    target={item.external ? "_blank" : undefined}
                    rel={item.external ? "noopener noreferrer" : undefined}
                    className="cq-tactile"
                    style={{
                      display: "block",
                      padding: "13px 14px",
                      borderRadius: "16px",
                      background: "#FFFFFF",
                      border: "1px solid #E4E8E3",
                      textDecoration: "none",
                      color: "#0B4644",
                    }}
                  >
                    <div style={{ fontSize: "14px", fontWeight: 800 }}>{item.title}</div>
                    <div style={{ fontSize: "12px", color: "#56645E", marginTop: "2px" }}>{item.sub}</div>
                  </a>
                ))}
              </div>

              <div
                style={{
                  marginTop: "16px",
                  paddingTop: "12px",
                  borderTop: "1px solid rgba(11, 70, 68, 0.08)",
                  display: "flex",
                  justifyContent: "center",
                  gap: "16px",
                  fontSize: "12px",
                  fontWeight: 600,
                }}
              >
                <a href="/about.html" style={{ color: "#56645E", textDecoration: "none" }}>About</a>
                <a href="/terms.html" style={{ color: "#56645E", textDecoration: "none" }}>Terms</a>
                <a href="/privacy.html" style={{ color: "#56645E", textDecoration: "none" }}>Privacy</a>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── STEPPER HEADER ("Preparation" — "Subjects" — "Ready") ──────────────────
function OnboardingStepperHeader({ activeStep = 1, onBack }) {
  // activeStep: 1 = Preparation, 2 = Subjects, 3 = Ready
  const steps = [
    { num: 1, label: "Preparation", shortLabel: "Preparati..." },
    { num: 2, label: "Subjects", shortLabel: "Subjects" },
    { num: 3, label: "Ready", shortLabel: "Ready" },
  ];

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        position: "relative",
        paddingTop: "6px",
        marginBottom: "28px",
      }}
    >
      {onBack && activeStep <= 3 && (
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          style={{
            position: "absolute",
            left: 0,
            top: "6px",
            width: "36px",
            height: "36px",
            background: "none",
            border: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-start",
            color: "#0B4644",
            cursor: "pointer",
            padding: 0,
          }}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M15 6L9 12L15 18"
              stroke="#0B4644"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}

      <div
        style={{
          flex: 1,
          maxWidth: "280px",
          margin: "0 auto",
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          position: "relative",
        }}
      >
        {/* Connecting horizontal lines */}
        <div
          style={{
            position: "absolute",
            top: "10px",
            left: "34px",
            right: "34px",
            height: "2px",
            background: "#D8DDD9",
            zIndex: 0,
          }}
        />
        {activeStep >= 2 && (
          <div
            style={{
              position: "absolute",
              top: "10px",
              left: "34px",
              width: activeStep === 2 ? "calc(50% - 34px)" : "calc(100% - 68px)",
              height: "2px",
              background: "#16684A",
              zIndex: 1,
              transition: "width 220ms ease",
            }}
          />
        )}

        {steps.map((s) => {
          const isCompleted = s.num < activeStep;
          const isActive = s.num === activeStep;
          return (
            <div
              key={s.num}
              style={{
                position: "relative",
                zIndex: 2,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "8px",
                width: "82px",
              }}
            >
              {/* Circle Node */}
              {isCompleted ? (
                <div
                  style={{
                    width: "22px",
                    height: "22px",
                    borderRadius: "50%",
                    background: "#16684A",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M5 12.5L9.5 17L19 7.5"
                      stroke="#FFFFFF"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              ) : isActive ? (
                <div
                  style={{
                    width: "22px",
                    height: "22px",
                    borderRadius: "50%",
                    background: "#FAB008",
                    border: "2.2px solid #0B4644",
                  }}
                />
              ) : (
                <div
                  style={{
                    width: "22px",
                    height: "22px",
                    borderRadius: "50%",
                    background: "#D8DDD9",
                  }}
                />
              )}

              {/* Step Label */}
              <span
                style={{
                  fontSize: "14px",
                  fontWeight: isActive ? 700 : isCompleted ? 600 : 500,
                  color: isActive ? "#0B4644" : isCompleted ? "#16684A" : "#9BA5A0",
                  whiteSpace: "nowrap",
                }}
              >
                {s.shortLabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── CIRCULAR CHECKBOX (32x32px matching screenshots) ───────────────────────
function CircleCheck({ checked }) {
  if (checked) {
    return (
      <span
        style={{
          width: "32px",
          height: "32px",
          borderRadius: "50%",
          background: "#16684A",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path
            d="M5 12.5L10 17.5L19.5 7.5"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }
  return (
    <span
      style={{
        width: "32px",
        height: "32px",
        borderRadius: "50%",
        border: "1.8px solid #56645E",
        display: "inline-flex",
        flexShrink: 0,
      }}
    />
  );
}

// ─── MAIN ONBOARDING & ORIENTATION FLOW ─────────────────────────────────────
export default function OnboardingFlowScreen({
  user,
  onDone,
  onBackToHome,
  initialShowWelcome = false,
  onSignIn,
}) {
  // Stages:
  // Streamlined 4-step cinematic onboarding (zero Continue-Continue-Continue fatigue)
  const [stage, setStage] = useState(initialShowWelcome ? "welcome" : "ask_name");

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [stage]);

  const isDefaultPreview = user?.uid === "guest_preview";

  const [learnerName, setLearnerName] = useState(() => {
    if (isDefaultPreview) return "";
    const existing = user?.name?.trim();
    if (
      existing &&
      existing !== "Learner" &&
      existing !== "Student" &&
      existing !== "Scholar"
    ) {
      return existing;
    }
    return "";
  });

  // Multi-select exams in Step 1: ["JAMB"], ["JUPEB"], or ["JAMB", "JUPEB"]
  const [selectedExams, setSelectedExams] = useState(() => {
    if (isDefaultPreview) return [];
    if (Array.isArray(user?.examTracks) && user.examTracks.length > 0) {
      return user.examTracks;
    }
    if (user?.preparationMode === "BOTH") return ["JAMB", "JUPEB"];
    if (user?.examTrack === "JAMB") return ["JAMB"];
    if (user?.examTrack === "JUPEB") return ["JUPEB"];
    return [];
  });

  const [jambSubjects, setJambSubjects] = useState(() => {
    if (isDefaultPreview) return ["Use of English"];
    const existing = user?.subjectsByTrack?.JAMB;
    if (Array.isArray(existing) && existing.length > 0) {
      return existing.includes("Use of English")
        ? existing
        : ["Use of English", ...existing].slice(0, 4);
    }
    return ["Use of English"];
  });

  const [jupebSubjects, setJupebSubjects] = useState(() => {
    if (isDefaultPreview) return [];
    const existing = user?.subjectsByTrack?.JUPEB;
    if (Array.isArray(existing) && existing.length > 0) {
      return existing.slice(0, 3);
    }
    return [];
  });

  const [jambSearch, setJambSearch] = useState("");
  const [jupebSearch, setJupebSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const hasJamb = selectedExams.includes("JAMB");
  const hasJupeb = selectedExams.includes("JUPEB");
  const isBoth = hasJamb && hasJupeb;

  const toggleExam = (examCode) => {
    setSelectedExams((prev) =>
      prev.includes(examCode) ? prev.filter((x) => x !== examCode) : [...prev, examCode]
    );
  };

  const toggleJambSubject = (sub) => {
    if (sub === "Use of English") return; // Required in JAMB
    setJambSubjects((prev) => {
      if (prev.includes(sub)) return prev.filter((x) => x !== sub);
      if (prev.length >= 4) return prev;
      return [...prev, sub];
    });
  };

  const toggleJupebSubject = (sub) => {
    setJupebSubjects((prev) => {
      if (prev.includes(sub)) return prev.filter((x) => x !== sub);
      if (prev.length >= 3) return prev;
      return [...prev, sub];
    });
  };

  const isNameValid = learnerName.trim().length >= 2;
  const isStep1Valid = selectedExams.length > 0;
  const isJambReady = !hasJamb || jambSubjects.length === 4;
  const isJupebReady = !hasJupeb || jupebSubjects.length === 3;
  const isStep2Valid = isJambReady && isJupebReady;

  const handleStep2Continue = () => {
    if (!isStep2Valid) return;
    setStage("building_plan");
  };

  const uniqueConfiguredSubjects = useMemo(() => {
    const list = [];
    const seen = new Set();
    if (hasJamb) {
      for (const s of jambSubjects) {
        const clean = s === "Literature-in-English" ? "Literature in English" : s;
        if (!seen.has(clean)) {
          seen.add(clean);
          list.push(clean);
        }
      }
    }
    if (hasJupeb) {
      for (const s of jupebSubjects) {
        const clean = s === "CRS" ? "Christian Religious Studies" : s;
        if (!seen.has(clean)) {
          seen.add(clean);
          list.push(clean);
        }
      }
    }
    return list;
  }, [hasJamb, hasJupeb, jambSubjects, jupebSubjects]);

  const sharedFoundation = useMemo(
    () => findBestSharedFoundation(jambSubjects, jupebSubjects),
    [jambSubjects, jupebSubjects]
  );

  const handleCompleteOnboarding = async () => {
    setSaving(true);
    try {
      const cleanName = learnerName.trim() || (user?.name && user.name !== "Learner" && user.name !== "Student" ? user.name : "") || "Scholar";
      const prepMode = isBoth ? "BOTH" : hasJamb ? "JAMB" : "JUPEB";
      const activeTrack = hasJamb ? "JAMB" : "JUPEB";
      const cleanJamb = hasJamb
        ? jambSubjects.map((s) => normalizeSubjectForBackend(s, "JAMB"))
        : [];
      const cleanJupeb = hasJupeb
        ? jupebSubjects.map((s) => normalizeSubjectForBackend(s, "JUPEB"))
        : [];

      let pathResult = {
        name: cleanName,
        preparationMode: prepMode,
        examTrack: activeTrack,
        examTracks: isBoth ? ["JAMB", "JUPEB"] : [activeTrack],
        subjects: activeTrack === "JAMB" ? cleanJamb : cleanJupeb,
        subjectsByTrack: {
          JAMB: cleanJamb,
          JUPEB: cleanJupeb,
        },
      };

      // If authenticated with a real Supabase user ID, persist to Supabase (capped at 2.5s so button never hangs)
      if (user?.uid && user.uid !== "guest_preview" && !user.isGuest) {
        try {
          const savePromise = saveLearnerOnboardingAndPaths(user.uid, {
            name: cleanName,
            course: user.course || "Medicine & Surgery",
            group: user.group || "Sciences",
            preparationMode: prepMode,
            activeExamTrack: activeTrack,
            jupebSubjects: cleanJupeb,
            jambSubjects: cleanJamb,
            targetPoints: user.targetPoints || 13,
            targetUniversity: user.targetUniversity || "UNILAG",
            requiredPoints: user.requiredPoints || 13,
          });
          const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve(null), 2500));
          const saved = await Promise.race([savePromise, timeoutPromise]);
          if (saved) {
            pathResult = { ...pathResult, ...saved, name: cleanName };
          }
        } catch (err) {
          console.warn("Supabase onboarding save fallback to local state:", err);
        }
      }

      const updatedUser = {
        ...user,
        ...pathResult,
        name: cleanName,
        onboarded: true,
      };
      onDone(updatedUser);
    } finally {
      setSaving(false);
    }
  };

  // ── STAGE 0: Welcome Screen ("Hi, I'm Q.") ────────────────────────────────
  if (stage === "welcome") {
    return (
      <WelcomeScreen
        onContinue={() => setStage("ask_name")}
        onSignIn={onSignIn}
        showSignIn={true}
      />
    );
  }

  // ── STAGE 0B: "What should Q call you?" (Screen 2 right after Welcome) ────
  if (stage === "ask_name") {
    return (
      <div
        className="cq-page-shell"
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          minHeight: "100dvh",
          paddingBottom: "36px",
        }}
      >
        <div
          className="cq-container"
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            paddingTop: "18px",
          }}
        >
          {/* Back button */}
          <div style={{ marginBottom: "12px" }}>
            <button
              type="button"
              onClick={() => (onBackToHome ? onBackToHome() : setStage("welcome"))}
              aria-label="Go back"
              style={{
                background: "none",
                border: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                color: "#0B4644",
                fontSize: "15px",
                fontWeight: 700,
                cursor: "pointer",
                padding: "6px 0",
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M15 6L9 12L15 18"
                  stroke="#0B4644"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>

          {/* Q Mascot + Personal Speech Bubble */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 20 }}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "12px",
              marginTop: "6px",
              marginBottom: "22px",
            }}
          >
            <div
              className="cq-speech-bubble"
              style={{
                marginBottom: 0,
                maxWidth: "185px",
                fontSize: "15px",
                padding: "12px 16px",
              }}
            >
              {learnerName.trim()
                ? `Nice to meet you, ${learnerName.trim()}!`
                : "Let’s make this personal."}
            </div>
            <motion.div
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
              style={{ width: "124px", height: "124px", flexShrink: 0 }}
            >
              <QMascotImage
                pose="helpful"
                priority={true}
                size={384}
                alt="Q mascot asking your name"
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </motion.div>
          </motion.div>

          {/* Headline with Gold Question Mark */}
          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            style={{
              fontSize: "clamp(32px, 8.5vw, 38px)",
              fontWeight: 800,
              color: "#0B4644",
              lineHeight: 1.12,
              letterSpacing: "-0.025em",
              marginBottom: "12px",
            }}
          >
            What should Q
            <br />
            call you<span className="cq-gold-dot">?</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.14 }}
            style={{
              fontSize: "17px",
              fontWeight: 400,
              color: "#56645E",
              lineHeight: 1.45,
              marginBottom: "26px",
            }}
          >
            I’ll use your first name to guide your daily study moves and track your progress.
          </motion.p>

          {/* Name Input Card */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.18 }}
            style={{
              background: "#FFFFFF",
              border: isNameValid ? "2px solid #16684A" : "1.5px solid #E4E8E3",
              borderRadius: "20px",
              padding: "18px 20px",
              boxShadow: "var(--cq-shadow-card)",
              marginBottom: "24px",
              transition: "border-color 160ms ease",
            }}
          >
            <label
              htmlFor="cq-onboard-name"
              style={{
                display: "block",
                fontSize: "13px",
                fontWeight: 700,
                color: "#16684A",
                letterSpacing: "0.05em",
                textTransform: "uppercase",
                marginBottom: "8px",
              }}
            >
              Your First Name
            </label>
            <input
              id="cq-onboard-name"
              type="text"
              autoFocus
              value={learnerName}
              onChange={(e) => setLearnerName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && isNameValid) {
                  setStage("step1_prep");
                }
              }}
              placeholder="e.g. Taiwo"
              style={{
                width: "100%",
                border: "none",
                background: "transparent",
                fontSize: "24px",
                fontWeight: 700,
                color: "#0B4644",
                outline: "none",
                padding: "2px 0",
              }}
            />
          </motion.div>

          <button
            type="button"
            disabled={!isNameValid}
            onClick={() => isNameValid && setStage("step1_prep")}
            style={{
              marginTop: "auto",
              width: "100%",
              height: "58px",
              borderRadius: "16px",
              background: isNameValid ? "#0B4644" : "#7A948E",
              color: isNameValid ? "#FFFFFF" : "rgba(255,255,255,0.75)",
              border: "none",
              fontSize: "18px",
              fontWeight: 700,
              cursor: isNameValid ? "pointer" : "not-allowed",
              transition: "background 150ms ease",
            }}
          >
            Continue
          </button>
        </div>
      </div>
    );
  }

  // ── STAGE 1: "What are you preparing for?" ────────────────────────────────
  if (stage === "step1_prep") {
    return (
      <div className="cq-page-shell" style={{ paddingBottom: "40px" }}>
        <div className="cq-container">
          <OnboardingStepperHeader
            activeStep={1}
            onBack={() => setStage("ask_name")}
          />

          <h1
            style={{
              fontSize: "clamp(32px, 8.5vw, 38px)",
              fontWeight: 800,
              color: "#0B4644",
              lineHeight: 1.12,
              letterSpacing: "-0.025em",
              marginBottom: "12px",
            }}
          >
            What are you
            <br />
            preparing for<span className="cq-gold-dot">?</span>
          </h1>

          <p
            style={{
              fontSize: "17px",
              fontWeight: 400,
              color: "#56645E",
              lineHeight: 1.45,
              marginBottom: "28px",
            }}
          >
            Select everything you’re
            <br />
            preparing for.
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginBottom: "28px" }}>
            {[
              { id: "JAMB", title: "JAMB (UTME)", subtitle: "Undergraduate\nentrance" },
              { id: "JUPEB", title: "JUPEB", subtitle: "Advanced level" },
            ].map((item) => {
              const isSelected = selectedExams.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleExam(item.id)}
                  style={{
                    width: "100%",
                    background: "#FFFFFF",
                    border: isSelected ? "2px solid #16684A" : "1.5px solid #E5E8E3",
                    borderRadius: "18px",
                    padding: "22px 22px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "16px",
                    cursor: "pointer",
                    textAlign: "left",
                    transition: "border-color 150ms ease, transform 100ms ease",
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: "21px",
                        fontWeight: 800,
                        color: "#0B4644",
                        letterSpacing: "-0.015em",
                        marginBottom: "6px",
                      }}
                    >
                      {item.title}
                    </div>
                    <div
                      style={{
                        fontSize: "16px",
                        fontWeight: 400,
                        color: "#56645E",
                        lineHeight: 1.38,
                        whiteSpace: "pre-line",
                      }}
                    >
                      {item.subtitle}
                    </div>
                  </div>
                  <CircleCheck checked={isSelected} />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!isStep1Valid}
            onClick={() => isStep1Valid && setStage("step2_subjects")}
            style={{
              width: "100%",
              height: "58px",
              borderRadius: "16px",
              background: isStep1Valid ? "#0B4644" : "#7A948E",
              color: isStep1Valid ? "#FFFFFF" : "rgba(255,255,255,0.75)",
              border: "none",
              fontSize: "18px",
              fontWeight: 700,
              cursor: isStep1Valid ? "pointer" : "not-allowed",
              transition: "background 150ms ease",
            }}
          >
            Continue
          </button>
        </div>
      </div>
    );
  }

  // ── STAGE 2: Subject Selection (Single Exam or Dual Exam) ─────────────────
  if (stage === "step2_subjects") {
    const jambRemaining = Math.max(0, 4 - jambSubjects.length);
    const jupebRemaining = Math.max(0, 3 - jupebSubjects.length);

    return (
      <div className="cq-page-shell" style={{ paddingBottom: "44px" }}>
        <div className="cq-container">
          <OnboardingStepperHeader activeStep={2} onBack={() => setStage("step1_prep")} />

          {isBoth ? (
            <>
              <h1
                style={{
                  fontSize: "clamp(32px, 8.5vw, 38px)",
                  fontWeight: 800,
                  color: "#0B4644",
                  lineHeight: 1.12,
                  letterSpacing: "-0.025em",
                  marginBottom: "12px",
                }}
              >
                Choose your
                <br />
                subjects<span className="cq-gold-dot">.</span>
              </h1>
              <p
                style={{
                  fontSize: "17px",
                  fontWeight: 400,
                  color: "#56645E",
                  lineHeight: 1.45,
                  marginBottom: "26px",
                }}
              >
                Choose subjects for each
                <br />
                preparation.
              </p>
            </>
          ) : (
            <>
              <h1
                style={{
                  fontSize: "clamp(32px, 8.5vw, 38px)",
                  fontWeight: 800,
                  color: "#0B4644",
                  lineHeight: 1.12,
                  letterSpacing: "-0.025em",
                  marginBottom: "12px",
                }}
              >
                Which subjects
                <br />
                are you taking<span className="cq-gold-dot">?</span>
              </h1>
              <p
                style={{
                  fontSize: "17px",
                  fontWeight: 400,
                  color: "#56645E",
                  marginBottom: "24px",
                }}
              >
                {hasJamb
                  ? `${jambSubjects.length} of 4 selected`
                  : `${jupebSubjects.length} of 3 selected`}
              </p>
            </>
          )}

          {/* JAMB (UTME) Subject List — Searchable Compact Grid */}
          {hasJamb && (
            <div style={{ marginBottom: isBoth ? "30px" : "24px" }}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: "10px", gap: "10px" }}>
                <h2
                  style={{
                    fontSize: "20px",
                    fontWeight: 800,
                    color: "#083A38",
                    letterSpacing: "-0.015em",
                    margin: 0,
                  }}
                >
                  {isBoth ? "JAMB (UTME)" : "Subjects"}
                </h2>
                <div style={{ fontSize: "13.5px", fontWeight: 700, color: jambRemaining === 0 ? "#145C43" : "#5C5A54" }}>
                  {jambRemaining > 0 ? `Pick ${jambRemaining} more` : "4 of 4 selected ✓"}
                </div>
              </div>

              <input
                type="search"
                value={jambSearch}
                onChange={(e) => setJambSearch(e.target.value)}
                placeholder="Search JAMB subjects (e.g. Physics, Economics)…"
                style={{
                  width: "100%",
                  height: "44px",
                  borderRadius: "14px",
                  border: "1px solid #ECE7DB",
                  background: "#FFFFFF",
                  padding: "0 14px",
                  fontSize: "14px",
                  fontWeight: 600,
                  color: "#083A38",
                  marginBottom: "12px",
                  outline: "none",
                  boxSizing: "border-box",
                  fontFamily: "'Onest', sans-serif",
                }}
              />

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "9px" }}>
                {JAMB_SUBJECT_LIST.filter((sub) =>
                  sub.toLowerCase().includes(jambSearch.trim().toLowerCase())
                ).map((sub) => {
                  const isRequired = sub === "Use of English";
                  const isSelected = isRequired || jambSubjects.includes(sub);
                  return (
                    <button
                      key={`jamb-${sub}`}
                      type="button"
                      onClick={() => toggleJambSubject(sub)}
                      style={{
                        width: "100%",
                        background: isSelected ? "#FFFFFF" : "#FAF7F0",
                        border: isSelected ? "2px solid #083A38" : "1px solid #ECE7DB",
                        borderRadius: "15px",
                        padding: "13px 12px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        cursor: isRequired ? "default" : "pointer",
                        textAlign: "left",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: "14px",
                            fontWeight: isSelected ? 800 : 600,
                            color: "#083A38",
                            lineHeight: 1.25,
                            wordBreak: "keep-all",
                          }}
                        >
                          {sub}
                        </div>
                        {isRequired && (
                          <div style={{ fontSize: "11px", fontWeight: 700, color: "#145C43", marginTop: "2px" }}>
                            Required
                          </div>
                        )}
                      </div>
                      <CircleCheck checked={isSelected} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* JUPEB Subject List — Searchable Compact Grid */}
          {hasJupeb && (
            <div style={{ marginBottom: "28px" }}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: "10px", gap: "10px" }}>
                <h2
                  style={{
                    fontSize: "20px",
                    fontWeight: 800,
                    color: "#083A38",
                    letterSpacing: "-0.015em",
                    margin: 0,
                  }}
                >
                  {isBoth ? "JUPEB" : "Subjects"}
                </h2>
                <div style={{ fontSize: "13.5px", fontWeight: 700, color: jupebRemaining === 0 ? "#145C43" : "#5C5A54" }}>
                  {jupebRemaining > 0 ? `Pick ${jupebRemaining} more` : "3 of 3 selected ✓"}
                </div>
              </div>

              <input
                type="search"
                value={jupebSearch}
                onChange={(e) => setJupebSearch(e.target.value)}
                placeholder="Search JUPEB subjects (e.g. Biology, Accounting)…"
                style={{
                  width: "100%",
                  height: "44px",
                  borderRadius: "14px",
                  border: "1px solid #ECE7DB",
                  background: "#FFFFFF",
                  padding: "0 14px",
                  fontSize: "14px",
                  fontWeight: 600,
                  color: "#083A38",
                  marginBottom: "12px",
                  outline: "none",
                  boxSizing: "border-box",
                  fontFamily: "'Onest', sans-serif",
                }}
              />

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "9px" }}>
                {JUPEB_SUBJECT_LIST.filter((sub) =>
                  sub.toLowerCase().includes(jupebSearch.trim().toLowerCase())
                ).map((sub) => {
                  const isSelected = jupebSubjects.includes(sub);
                  return (
                    <button
                      key={`jupeb-${sub}`}
                      type="button"
                      onClick={() => toggleJupebSubject(sub)}
                      style={{
                        width: "100%",
                        background: isSelected ? "#FFFFFF" : "#FAF7F0",
                        border: isSelected ? "2px solid #083A38" : "1px solid #ECE7DB",
                        borderRadius: "15px",
                        padding: "13px 12px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "14px",
                          fontWeight: isSelected ? 800 : 600,
                          color: "#083A38",
                          lineHeight: 1.25,
                          wordBreak: "keep-all",
                        }}
                      >
                        {sub}
                      </div>
                      <CircleCheck checked={isSelected} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div style={{ position: "sticky", bottom: "14px", paddingTop: "12px", background: "linear-gradient(180deg, transparent 0%, var(--cq-cream) 32%)" }}>
            <button
              type="button"
              disabled={!isStep2Valid}
              onClick={handleStep2Continue}
              className="btn-press"
              style={{
                width: "100%",
                height: "58px",
                borderRadius: "16px",
                background: isStep2Valid ? "#0B4644" : "#7A948E",
                color: isStep2Valid ? "#FFFFFF" : "rgba(255,255,255,0.75)",
                border: "none",
                fontSize: "18px",
                fontWeight: 700,
                cursor: isStep2Valid ? "pointer" : "not-allowed",
                boxShadow: isStep2Valid ? "0 10px 24px rgba(11,70,68,0.2)" : "none",
              }}
            >
              Continue →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── STAGE 2.5: PERSONAL STUDY BRIEF (User-Paced Exit — Never Auto-Skips!) ─
  if (stage === "building_plan") {
    const prepMode = isBoth ? "BOTH" : hasJamb ? "JAMB" : "JUPEB";
    const examLabel = isBoth ? "JAMB + JUPEB" : hasJamb ? "JAMB UTME" : "JUPEB";
    const jambDaysLeft = getDaysUntilExam("JAMB");
    const jupebDaysLeft = getDaysUntilExam("JUPEB");
    const daysLeft = hasJupeb && !hasJamb ? jupebDaysLeft : jambDaysLeft;
    return (
      <PlanRevealCinema
        learnerName={learnerName || user?.name || "Scholar"}
        prepMode={prepMode}
        examLabel={examLabel}
        daysLeft={daysLeft}
        jambDaysLeft={jambDaysLeft}
        jupebDaysLeft={jupebDaysLeft}
        jambSubjects={hasJamb ? jambSubjects : []}
        jupebSubjects={hasJupeb ? jupebSubjects : []}
        subjects={uniqueConfiguredSubjects}
        saving={saving}
        onComplete={handleCompleteOnboarding}
        mascotReady={
          <QMascotImage
            pose="helpful"
            priority={true}
            size={384}
            alt="Q presenting your personal study brief"
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        }
      />
    );
  }

  // ── STAGE 2B (BOTH): "Your setup is distinct." (EA SPORTS CARD REVEAL) ────
  if (stage === "distinct_setup") {
    return (
      <div className="cq-page-shell" style={{ paddingBottom: "40px" }}>
        <div className="cq-container" style={{ paddingTop: "20px", perspective: "1100px" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "8px",
            }}
          >
            <button
              type="button"
              onClick={() => setStage("step2_subjects")}
              aria-label="Go back"
              style={{
                background: "none",
                border: "none",
                color: "#0B4644",
                cursor: "pointer",
                padding: "4px",
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M15 6L9 12L15 18"
                  stroke="#0B4644"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setStage("step3_ready")}
              style={{
                background: "none",
                border: "none",
                color: "#D99B00",
                fontSize: "15px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Skip
            </button>
          </div>

          <motion.h1
            initial={{ opacity: 0, y: -16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 240, damping: 20 }}
            style={{
              fontSize: "clamp(30px, 8vw, 36px)",
              fontWeight: 800,
              color: "#0B4644",
              textAlign: "center",
              lineHeight: 1.15,
              letterSpacing: "-0.025em",
              marginBottom: "10px",
            }}
          >
            Your setup is distinct<span className="cq-gold-dot">.</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.14 }}
            style={{
              fontSize: "16px",
              color: "#56645E",
              textAlign: "center",
              marginBottom: "22px",
            }}
          >
            CREDIQ keeps each path’s requirements distinct.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, letterSpacing: "0.24em" }}
            animate={{ opacity: 1, letterSpacing: "0.08em" }}
            transition={{ delay: 0.2, duration: 0.45 }}
            style={{
              fontSize: "13px",
              fontWeight: 700,
              color: "#56645E",
              textAlign: "center",
              marginBottom: "14px",
            }}
          >
            YOUR SETUP
          </motion.div>

          {/* 3D EA-Sports Dual Pack Reveal Card */}
          <motion.div
            initial={{ opacity: 0, rotateX: 22, scale: 0.88, y: 36 }}
            animate={{ opacity: 1, rotateX: 0, scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 190, damping: 18, delay: 0.15 }}
            style={{
              position: "relative",
              overflow: "hidden",
              background: "#FFFFFF",
              border: "1.5px solid #D5E0D7",
              borderRadius: "24px",
              padding: "22px 16px",
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "14px",
              marginBottom: "28px",
              boxShadow: "0 16px 36px rgba(11, 70, 68, 0.10)",
            }}
          >
            {/* Animated Gold Shimmer Sweep across the Card */}
            <motion.div
              initial={{ x: "-130%" }}
              animate={{ x: "230%" }}
              transition={{ duration: 1.35, delay: 0.45, ease: "easeInOut" }}
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                width: "45%",
                background:
                  "linear-gradient(105deg, transparent 0%, rgba(250,176,8,0.18) 50%, transparent 100%)",
                pointerEvents: "none",
                zIndex: 3,
              }}
            />

            {/* Left Column: JUPEB */}
            <motion.div
              initial={{ opacity: 0, x: -24 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ type: "spring", stiffness: 210, damping: 18, delay: 0.3 }}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                borderRight: "1px solid #ECEEEB",
                paddingRight: "10px",
              }}
            >
              <motion.span
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 320, delay: 0.42 }}
                style={{
                  background: "#E8EFEA",
                  color: "#0B4644",
                  fontSize: "11px",
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  padding: "5px 12px",
                  borderRadius: "999px",
                  marginBottom: "10px",
                }}
              >
                FOUNDATION
              </motion.span>
              <div style={{ fontSize: "23px", fontWeight: 800, color: "#0B4644", marginBottom: "4px" }}>
                JUPEB
              </div>
              <div style={{ fontSize: "12px", color: "#56645E", lineHeight: 1.35, marginBottom: "18px" }}>
                Advanced Level foundation route
              </div>

              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "#56645E",
                  letterSpacing: "0.06em",
                  marginBottom: "8px",
                }}
              >
                ROUTE RULES
              </div>
              <div style={{ fontSize: "13px", color: "#56645E", lineHeight: 1.6, marginBottom: "18px" }}>
                <div>Normally 3 subjects</div>
                <div>1 academic session</div>
                <div>Supports Direct Entry</div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "auto" }}>
                {jupebSubjects.map((s, idx) => (
                  <motion.div
                    key={s}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 + idx * 0.1 }}
                    style={{
                      fontSize: "14px",
                      fontWeight: 700,
                      color: "#0B4644",
                      background: "#F4F7F4",
                      padding: "6px 12px",
                      borderRadius: "10px",
                    }}
                  >
                    {s}
                  </motion.div>
                ))}
              </div>
            </motion.div>

            {/* Right Column: JAMB */}
            <motion.div
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ type: "spring", stiffness: 210, damping: 18, delay: 0.36 }}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                paddingLeft: "4px",
              }}
            >
              <motion.span
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 320, delay: 0.48 }}
                style={{
                  background: "#FDF3D7",
                  color: "#0B4644",
                  border: "1px solid #F2D794",
                  fontSize: "11px",
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  padding: "5px 12px",
                  borderRadius: "999px",
                  marginBottom: "10px",
                }}
              >
                2026 UTME
              </motion.span>
              <div style={{ fontSize: "23px", fontWeight: 800, color: "#0B4644", marginBottom: "4px" }}>
                JAMB
              </div>
              <div style={{ fontSize: "12px", color: "#56645E", lineHeight: 1.35, marginBottom: "18px" }}>
                2026 UTME · 180 questions · 2 hours
              </div>

              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "#56645E",
                  letterSpacing: "0.06em",
                  marginBottom: "8px",
                }}
              >
                EXAM RULES
              </div>
              <div style={{ fontSize: "13px", color: "#56645E", lineHeight: 1.6, marginBottom: "18px" }}>
                <div>Use of English: 60 Qs</div>
                <div>3 subjects: 40 Qs each</div>
                <div>2 hours · CBT</div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "auto" }}>
                {jambSubjects.map((s, idx) => (
                  <motion.div
                    key={s}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.55 + idx * 0.09 }}
                    style={{
                      fontSize: "14px",
                      fontWeight: 700,
                      color: "#0B4644",
                      background: "#FDF9EC",
                      padding: "6px 12px",
                      borderRadius: "10px",
                    }}
                  >
                    {s}
                  </motion.div>
                ))}
              </div>
            </motion.div>
          </motion.div>

          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.65 }}
            onClick={() => setStage("shared_foundation")}
            style={{
              width: "100%",
              height: "58px",
              borderRadius: "16px",
              background: "#0B4644",
              color: "#FFFFFF",
              border: "none",
              fontSize: "18px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Continue
          </motion.button>
        </div>
      </div>
    );
  }

  // ── STAGE 2C (BOTH): "Here's where they connect." (ANIMATED SYNERGY TREE) ──
  if (stage === "shared_foundation") {
    return (
      <div
        className="cq-page-shell"
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          minHeight: "100dvh",
          paddingBottom: "36px",
        }}
      >
        <div
          className="cq-container"
          style={{
            paddingTop: "24px",
            flex: 1,
            display: "flex",
            flexDirection: "column",
            perspective: "1000px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
            <button
              type="button"
              onClick={() => setStage("distinct_setup")}
              aria-label="Go back"
              style={{
                background: "none",
                border: "none",
                color: "#0B4644",
                cursor: "pointer",
                padding: "4px",
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M15 6L9 12L15 18"
                  stroke="#0B4644"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setStage("step3_ready")}
              style={{
                background: "none",
                border: "none",
                color: "#D99B00",
                fontSize: "15px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Skip
            </button>
          </div>

          <motion.h1
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 20 }}
            style={{
              fontSize: "clamp(32px, 8.5vw, 38px)",
              fontWeight: 800,
              color: "#0B4644",
              textAlign: "center",
              lineHeight: 1.15,
              letterSpacing: "-0.025em",
              marginBottom: "30px",
            }}
          >
            Here’s where they
            <br />
            connect<span className="cq-gold-dot">.</span>
          </motion.h1>

          {/* Parent Shared Foundation Card + Animated Downward Stems + Child Cards */}
          <div style={{ position: "relative", marginBottom: "28px" }}>
            <motion.div
              initial={{ opacity: 0, scale: 0.84, rotateX: 20 }}
              animate={{ opacity: 1, scale: 1, rotateX: 0 }}
              transition={{ type: "spring", stiffness: 220, damping: 16, delay: 0.12 }}
              style={{
                position: "relative",
                overflow: "hidden",
                background: "#FFFFFF",
                border: "2.5px solid #16684A",
                borderRadius: "22px",
                padding: "24px 20px 26px",
                textAlign: "center",
                boxShadow: "0 12px 28px rgba(22, 104, 74, 0.12)",
              }}
            >
              {/* Gold top bar pulsing */}
              <motion.div
                initial={{ width: "0px" }}
                animate={{ width: "44px" }}
                transition={{ delay: 0.35, duration: 0.4, ease: "easeOut" }}
                style={{
                  height: "4.5px",
                  borderRadius: "99px",
                  background: "#FAB008",
                  margin: "0 auto 14px",
                }}
              />
              <div
                style={{
                  fontSize: "26px",
                  fontWeight: 800,
                  color: "#0B4644",
                  letterSpacing: "-0.02em",
                  marginBottom: "8px",
                }}
              >
                {sharedFoundation.concept}
              </div>
              <div
                style={{
                  fontSize: "13px",
                  fontWeight: 700,
                  color: "#16684A",
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                }}
              >
                SHARED FOUNDATION
              </div>
            </motion.div>

            {/* Two vertical green connector stems drawing downward + Child Cards snapping in */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "18px",
                padding: "0 14px",
              }}
            >
              {/* Left Child: JUPEB */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <motion.div
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ delay: 0.45, duration: 0.3, ease: "easeOut" }}
                  style={{
                    width: "3px",
                    height: "26px",
                    background: "#FAB008",
                    transformOrigin: "top",
                  }}
                />
                <motion.div
                  initial={{ opacity: 0, y: 18, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.68 }}
                  style={{
                    width: "100%",
                    background: "#FFFFFF",
                    border: "1.5px solid #D5E0D7",
                    borderRadius: "18px",
                    padding: "16px 12px",
                    textAlign: "center",
                    boxShadow: "0 6px 18px rgba(11, 70, 68, 0.06)",
                  }}
                >
                  <div
                    style={{
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "#16684A",
                      letterSpacing: "0.04em",
                      marginBottom: "4px",
                    }}
                  >
                    JUPEB
                  </div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#0B4644" }}>
                    {sharedFoundation.jupebSubject}
                  </div>
                </motion.div>
              </div>

              {/* Right Child: JAMB */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <motion.div
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ delay: 0.52, duration: 0.3, ease: "easeOut" }}
                  style={{
                    width: "3px",
                    height: "26px",
                    background: "#FAB008",
                    transformOrigin: "top",
                  }}
                />
                <motion.div
                  initial={{ opacity: 0, y: 18, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.76 }}
                  style={{
                    width: "100%",
                    background: "#FFFFFF",
                    border: "1.5px solid #F2D794",
                    borderRadius: "18px",
                    padding: "16px 12px",
                    textAlign: "center",
                    boxShadow: "0 6px 18px rgba(11, 70, 68, 0.06)",
                  }}
                >
                  <div
                    style={{
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "#D99B00",
                      letterSpacing: "0.04em",
                      marginBottom: "4px",
                    }}
                  >
                    JAMB
                  </div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#0B4644" }}>
                    {sharedFoundation.jambSubject}
                  </div>
                </motion.div>
              </div>
            </div>
          </div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.9 }}
            style={{
              fontSize: "17px",
              color: "#56645E",
              textAlign: "center",
              lineHeight: 1.48,
              maxWidth: "320px",
              margin: "8px auto 20px",
            }}
          >
            When you master a shared concept once, Q credits the foundation while testing each exam in its own format.
          </motion.p>

          {/* Floating Q Mascot on bottom right above button */}
          <motion.div
            initial={{ opacity: 0, scale: 0.7, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: [0, -6, 0] }}
            transition={{
              opacity: { delay: 0.85, duration: 0.35 },
              scale: { delay: 0.85, type: "spring", stiffness: 240 },
              y: { delay: 1.1, duration: 3, repeat: Infinity, ease: "easeInOut" },
            }}
            style={{
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: "10px",
              paddingRight: "12px",
              marginTop: "auto",
              marginBottom: "18px",
            }}
          >
            <div
              className="cq-speech-bubble"
              style={{
                marginBottom: 0,
                fontSize: "13.5px",
                padding: "8px 14px",
                maxWidth: "175px",
              }}
            >
              One concept, double advantage!
            </div>
            <div style={{ width: "92px", height: "92px" }}>
              <QMascotImage
                pose="supportive"
                size={256}
                alt="Q mascot"
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </div>
          </motion.div>

          <button
            type="button"
            onClick={() => setStage("utme_glance")}
            style={{
              width: "100%",
              height: "58px",
              borderRadius: "16px",
              background: "#0B4644",
              color: "#FFFFFF",
              border: "none",
              fontSize: "18px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Continue
          </button>
        </div>
      </div>
    );
  }

  // ── STAGE 2D (JAMB): "Your 2026 UTME, at a glance." (ANIMATED BARS & COUNTER) ─
  if (stage === "utme_glance") {
    const orderedJamb = [
      "Use of English",
      ...jambSubjects.filter((s) => s !== "Use of English"),
    ].slice(0, 4);

    return (
      <div
        className="cq-page-shell"
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          minHeight: "100dvh",
          paddingBottom: "36px",
        }}
      >
        <div
          className="cq-container"
          style={{ paddingTop: "24px", flex: 1, display: "flex", flexDirection: "column" }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "10px" }}>
            <button
              type="button"
              onClick={() =>
                setStage(isBoth ? "shared_foundation" : "step2_subjects")
              }
              aria-label="Go back"
              style={{
                background: "none",
                border: "none",
                color: "#0B4644",
                cursor: "pointer",
                padding: "4px",
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M15 6L9 12L15 18"
                  stroke="#0B4644"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setStage("step3_ready")}
              style={{
                background: "none",
                border: "none",
                color: "#D99B00",
                fontSize: "15px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Skip
            </button>
          </div>

          <motion.h1
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 20 }}
            style={{
              fontSize: "clamp(30px, 8vw, 36px)",
              fontWeight: 800,
              color: "#0B4644",
              textAlign: "center",
              lineHeight: 1.18,
              letterSpacing: "-0.025em",
              marginBottom: "32px",
            }}
          >
            Your 2026 UTME, at a
            <br />
            glance<span className="cq-gold-dot">.</span>
          </motion.h1>

          {/* Animated Subject Allocation Bars */}
          <div style={{ display: "flex", flexDirection: "column", gap: "22px", marginBottom: "32px" }}>
            {orderedJamb.map((sub, idx) => {
              const isEnglish = sub === "Use of English";
              const qCount = isEnglish ? 60 : 40;
              const widthPct = isEnglish ? "100%" : "66.6%";
              return (
                <motion.div
                  key={sub}
                  initial={{ opacity: 0, x: -18 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.12 + idx * 0.11 }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      marginBottom: "10px",
                    }}
                  >
                    <span style={{ fontSize: "18px", fontWeight: 600, color: "#0B4644" }}>
                      {sub}
                    </span>
                    <span style={{ fontSize: "18px", fontWeight: 800, color: "#0B4644" }}>
                      {qCount}
                    </span>
                  </div>
                  <div
                    style={{
                      width: "100%",
                      height: "9px",
                      borderRadius: "99px",
                      background: "#E6ECE8",
                      overflow: "hidden",
                    }}
                  >
                    <motion.div
                      initial={{ width: "0%" }}
                      animate={{ width: widthPct }}
                      transition={{
                        duration: 0.85,
                        delay: 0.22 + idx * 0.12,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      style={{
                        height: "100%",
                        borderRadius: "99px",
                        background: isEnglish ? "#FAB008" : "#16684A",
                      }}
                    />
                  </div>
                </motion.div>
              );
            })}
          </div>

          <div
            style={{
              height: "1px",
              background: "#E8ECE8",
              margin: "4px 0 24px",
            }}
          />

          {/* 180 questions with live count-up & spring pop */}
          <motion.div
            initial={{ scale: 0.75, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 220, damping: 16, delay: 0.35 }}
            style={{ textAlign: "center", marginBottom: "20px" }}
          >
            <div
              style={{
                fontSize: "68px",
                fontWeight: 800,
                color: "#0B4644",
                lineHeight: 1,
                letterSpacing: "-0.03em",
                marginBottom: "6px",
              }}
            >
              <AnimatedCountUp target={180} durationMs={1150} />
            </div>
            <div style={{ fontSize: "18px", fontWeight: 500, color: "#56645E" }}>
              questions
            </div>
          </motion.div>

          {/* 2026 UTME · 2 hours · CBT pill card */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.65 }}
            style={{
              alignSelf: "center",
              background: "#FFFFFF",
              border: "1.5px solid #E4E8E3",
              borderRadius: "20px",
              padding: "16px 28px",
              textAlign: "center",
              marginBottom: "28px",
              boxShadow: "var(--cq-shadow-card)",
            }}
          >
            <div style={{ fontSize: "16px", fontWeight: 600, color: "#0B4644", marginBottom: "4px" }}>
              2026 UTME
            </div>
            <div style={{ fontSize: "15px", fontWeight: 600, color: "#56645E" }}>
              2 hours · CBT · 400 Max Score
            </div>
          </motion.div>

          <button
            type="button"
            onClick={() => setStage(isBoth ? "jupeb_glance" : "step3_ready")}
            style={{
              marginTop: "auto",
              width: "100%",
              height: "58px",
              borderRadius: "16px",
              background: "#0B4644",
              color: "#FFFFFF",
              border: "none",
              fontSize: "18px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Continue
          </button>
        </div>
      </div>
    );
  }

  // ── STAGE 2E (JUPEB): "Your 2026 JUPEB, at a glance." (NEW WOW BRIEF FOR JUPEB) ─
  if (stage === "jupeb_glance") {
    const orderedJupeb = jupebSubjects.slice(0, 3);

    return (
      <div
        className="cq-page-shell"
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          minHeight: "100dvh",
          paddingBottom: "36px",
        }}
      >
        <div
          className="cq-container"
          style={{ paddingTop: "24px", flex: 1, display: "flex", flexDirection: "column" }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "10px" }}>
            <button
              type="button"
              onClick={() => setStage(isBoth ? "utme_glance" : "step2_subjects")}
              aria-label="Go back"
              style={{
                background: "none",
                border: "none",
                color: "#0B4644",
                cursor: "pointer",
                padding: "4px",
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M15 6L9 12L15 18"
                  stroke="#0B4644"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setStage("step3_ready")}
              style={{
                background: "none",
                border: "none",
                color: "#D99B00",
                fontSize: "15px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Skip
            </button>
          </div>

          <motion.h1
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 20 }}
            style={{
              fontSize: "clamp(30px, 8vw, 36px)",
              fontWeight: 800,
              color: "#0B4644",
              textAlign: "center",
              lineHeight: 1.18,
              letterSpacing: "-0.025em",
              marginBottom: "10px",
            }}
          >
            Your 2026 JUPEB, at a
            <br />
            glance<span className="cq-gold-dot">.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.12 }}
            style={{
              fontSize: "15.5px",
              color: "#56645E",
              textAlign: "center",
              marginBottom: "28px",
            }}
          >
            Each A-Level subject carries up to 5 points (Grade A) across 4 course units (001–004).
          </motion.p>

          {/* Animated JUPEB Subject Allocation Bars */}
          <div style={{ display: "flex", flexDirection: "column", gap: "22px", marginBottom: "30px" }}>
            {orderedJupeb.map((sub, idx) => {
              const isLead = idx === 0;
              return (
                <motion.div
                  key={sub}
                  initial={{ opacity: 0, x: -18 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.14 + idx * 0.12 }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      marginBottom: "8px",
                    }}
                  >
                    <div>
                      <span style={{ fontSize: "18px", fontWeight: 700, color: "#0B4644" }}>
                        {sub}
                      </span>
                      <span
                        style={{
                          fontSize: "13px",
                          fontWeight: 600,
                          color: "#56645E",
                          marginLeft: "8px",
                        }}
                      >
                        001 · 002 · 003 · 004
                      </span>
                    </div>
                    <span style={{ fontSize: "17px", fontWeight: 800, color: "#0B4644" }}>
                      5 pts
                    </span>
                  </div>
                  <div
                    style={{
                      width: "100%",
                      height: "9px",
                      borderRadius: "99px",
                      background: "#E6ECE8",
                      overflow: "hidden",
                    }}
                  >
                    <motion.div
                      initial={{ width: "0%" }}
                      animate={{ width: "100%" }}
                      transition={{
                        duration: 0.85,
                        delay: 0.25 + idx * 0.14,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      style={{
                        height: "100%",
                        borderRadius: "99px",
                        background: isLead ? "#FAB008" : "#16684A",
                      }}
                    />
                  </div>
                </motion.div>
              );
            })}
          </div>

          <div
            style={{
              height: "1px",
              background: "#E8ECE8",
              margin: "4px 0 22px",
            }}
          />

          {/* 15 Max Points Counter */}
          <motion.div
            initial={{ scale: 0.75, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 220, damping: 16, delay: 0.38 }}
            style={{ textAlign: "center", marginBottom: "20px" }}
          >
            <div
              style={{
                fontSize: "68px",
                fontWeight: 800,
                color: "#0B4644",
                lineHeight: 1,
                letterSpacing: "-0.03em",
                marginBottom: "6px",
              }}
            >
              <AnimatedCountUp target={15} durationMs={1000} />
            </div>
            <div style={{ fontSize: "18px", fontWeight: 500, color: "#56645E" }}>
              maximum points (+1 bonus = 16)
            </div>
          </motion.div>

          {/* 2026 JUPEB Pill Card */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.65 }}
            style={{
              alignSelf: "center",
              background: "#FFFFFF",
              border: "1.5px solid #D5E0D7",
              borderRadius: "20px",
              padding: "16px 26px",
              textAlign: "center",
              marginBottom: "28px",
              boxShadow: "var(--cq-shadow-card)",
            }}
          >
            <div style={{ fontSize: "16px", fontWeight: 700, color: "#0B4644", marginBottom: "4px" }}>
              2026 JUPEB Direct Entry
            </div>
            <div style={{ fontSize: "15px", fontWeight: 600, color: "#56645E" }}>
              50 MCQs + Structured Theory · 200L Admission
            </div>
          </motion.div>

          <button
            type="button"
            onClick={() => setStage("step3_ready")}
            style={{
              marginTop: "auto",
              width: "100%",
              height: "58px",
              borderRadius: "16px",
              background: "#0B4644",
              color: "#FFFFFF",
              border: "none",
              fontSize: "18px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Continue
          </button>
        </div>
      </div>
    );
  }

  // ── STAGE 3: "Your setup is ready." ───────────────────────────────────────
  const prepLabel = isBoth ? "JAMB + JUPEB" : hasJamb ? "JAMB" : "JUPEB";

  return (
    <div
      className="cq-page-shell"
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        minHeight: "100dvh",
        paddingBottom: "36px",
      }}
    >
      <div className="cq-container" style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <OnboardingStepperHeader
          activeStep={3}
          onBack={() =>
            setStage(hasJupeb ? "jupeb_glance" : hasJamb ? "utme_glance" : "step2_subjects")
          }
        />

        {/* Centered Q Mascot (Celebration / Helpful Pose with animated entrance) */}
        <motion.div
          initial={{ opacity: 0, scale: 0.78, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: [0, -6, 0] }}
          transition={{
            opacity: { duration: 0.35 },
            scale: { type: "spring", stiffness: 230, damping: 16 },
            y: { delay: 0.5, duration: 3.2, repeat: Infinity, ease: "easeInOut" },
          }}
          style={{
            position: "relative",
            width: "164px",
            height: "164px",
            margin: "4px auto 16px",
          }}
        >
          <span
            style={{
              position: "absolute",
              top: "18px",
              left: "44px",
              width: "11px",
              height: "11px",
              borderRadius: "50%",
              background: "#EE8623",
              zIndex: 2,
            }}
          />
          <QMascotImage
            pose="helpful"
            priority={true}
            size={384}
            alt="Q mascot confirming your setup is ready"
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          style={{
            fontSize: "clamp(32px, 8.5vw, 38px)",
            fontWeight: 800,
            color: "#0B4644",
            textAlign: "center",
            lineHeight: 1.14,
            letterSpacing: "-0.025em",
            marginBottom: "14px",
          }}
        >
          {learnerName.trim() ? `${learnerName.trim()}, your setup is` : "Your setup is"}
          <br />
          ready<span className="cq-gold-dot">.</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.18 }}
          style={{
            fontSize: "17px",
            color: "#56645E",
            textAlign: "center",
            lineHeight: 1.48,
            maxWidth: "310px",
            margin: "0 auto 28px",
          }}
        >
          Your preparation and subjects
          <br />
          are set. You can continue to
          <br />
          Home.
        </motion.p>

        {/* Summary Card */}
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 210, damping: 18, delay: 0.22 }}
          style={{
            background: "#FFFFFF",
            border: "1.5px solid #D5E0D7",
            borderRadius: "20px",
            padding: "22px 22px",
            marginBottom: "28px",
            boxShadow: "var(--cq-shadow-card)",
          }}
        >
          <div
            style={{
              fontSize: "17px",
              fontWeight: 800,
              color: "#16684A",
              letterSpacing: "0.01em",
              marginBottom: "4px",
            }}
          >
            {prepLabel}
          </div>
          <div
            style={{
              fontSize: "15px",
              fontWeight: 400,
              color: "#56645E",
              marginBottom: "14px",
            }}
          >
            {uniqueConfiguredSubjects.length} unique subject
            {uniqueConfiguredSubjects.length === 1 ? "" : "s"}
          </div>
          <div
            style={{
              fontSize: "19px",
              fontWeight: 700,
              color: "#0B4644",
              lineHeight: 1.45,
            }}
          >
            {uniqueConfiguredSubjects.join(" · ")}
          </div>
        </motion.div>

        <button
          type="button"
          disabled={saving}
          onClick={handleCompleteOnboarding}
          style={{
            marginTop: "auto",
            width: "100%",
            height: "58px",
            borderRadius: "16px",
            background: "#0B4644",
            color: "#FFFFFF",
            border: "none",
            fontSize: "18px",
            fontWeight: 700,
            cursor: saving ? "wait" : "pointer",
          }}
        >
          {saving ? "Saving setup..." : "Go to Home"}
        </button>
      </div>
    </div>
  );
}
