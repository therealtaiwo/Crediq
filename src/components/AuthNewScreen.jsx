import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import supabase from "../config/supabase";
import {
  loadLearnerFullState,
  createLearnerProfileInSupabase,
  saveLearnerOnboardingAndPaths,
} from "../services/supabaseBridge";
import { QMascotImage } from "./CrediQIcons";

function makeRefCode(uid = "") {
  return "CQ" + String(uid).slice(0, 6).toUpperCase();
}

export default function AuthNewScreen({
  user,
  onAuth,
  onBack,
  initialMode = "signup",
  gateMessage = "",
}) {
  const [mode, setMode] = useState(initialMode); // "signup" | "login"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");

  // Name was already captured by Q in Onboarding Step 2 ("What should Q call you?")
  const capturedName =
    user?.uid !== "guest_preview" &&
    user?.name &&
    user.name.trim() &&
    user.name !== "Learner" &&
    user.name !== "Student" &&
    user.name !== "Scholar"
      ? user.name.trim()
      : "";

  const deriveFallbackName = (emailAddr) => {
    if (capturedName) return capturedName;
    if (emailAddr && emailAddr.includes("@")) {
      const prefix = emailAddr.split("@")[0].replace(/[._0-9-]+/g, " ").trim();
      if (prefix.length >= 2) {
        return prefix.charAt(0).toUpperCase() + prefix.slice(1).split(" ")[0];
      }
    }
    return "Scholar";
  };

  const syncGuestPathsIfPresent = async (uid, learnerName) => {
    // Only sync guest subjects if the guest actually completed onboarding!
    if (!user?.onboarded || !user?.subjectsByTrack) return null;
    const jambSubs = user.subjectsByTrack.JAMB || [];
    const jupebSubs = user.subjectsByTrack.JUPEB || [];
    if (!jambSubs.length && !jupebSubs.length) return null;
    try {
      return await saveLearnerOnboardingAndPaths(uid, {
        name: learnerName || capturedName || "Scholar",
        course: user.course || "Medicine & Surgery",
        group: user.group || "Sciences",
        preparationMode: user.preparationMode || "BOTH",
        activeExamTrack: user.examTrack || "JAMB",
        jupebSubjects: jupebSubs,
        jambSubjects: jambSubs,
        targetPoints: user.targetPoints || 13,
        targetUniversity: user.targetUniversity || "UNILAG",
        requiredPoints: user.requiredPoints || 13,
      });
    } catch {
      return null;
    }
  };

  useEffect(() => {
    try {
      const oauthErr = sessionStorage.getItem("cq_oauth_error");
      if (oauthErr) {
        sessionStorage.removeItem("cq_oauth_error");
        setError(oauthErr);
      }
    } catch {}
  }, []);

  const handleGoogleSignIn = async () => {
    setError("");
    setInfoMessage("");
    setGoogleLoading(true);
    try {
      if (user?.isGuest && user?.onboarded && user?.subjectsByTrack) {
        localStorage.setItem(
          "cq_pending_guest_plan",
          JSON.stringify({
            name: capturedName || user.name || "Scholar",
            course: user.course || "Medicine & Surgery",
            group: user.group || "Sciences",
            preparationMode: user.preparationMode || "BOTH",
            activeExamTrack: user.examTrack || "JAMB",
            jupebSubjects: user.subjectsByTrack.JUPEB || [],
            jambSubjects: user.subjectsByTrack.JAMB || [],
            targetPoints: user.targetPoints || 13,
            targetUniversity: user.targetUniversity || "UNILAG",
            requiredPoints: user.requiredPoints || 13,
          })
        );
      }
    } catch {}
    const safetyTimer = setTimeout(() => {
      setGoogleLoading(false);
    }, 6000);
    try {
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/`,
        },
      });
      if (oauthErr) throw oauthErr;
    } catch (err) {
      clearTimeout(safetyTimer);
      setError(
        err?.message ||
          "Google sign-in could not be started right now. You can also sign in with your email below."
      );
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setError("");
    setInfoMessage("");

    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Your password must be at least 6 characters.");
      return;
    }

    const effectiveName = deriveFallbackName(email.trim());

    setLoading(true);
    try {
      if (mode === "signup") {
        const referredBy = localStorage.getItem("cq_ref") || null;
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: effectiveName } },
        });
        if (signUpErr) throw signUpErr;
        const sbUser = data?.user;
        if (!sbUser) throw new Error("Could not create account. Please try again.");

        if (data?.session) {
          let userData = await loadLearnerFullState(sbUser);
          if (!userData) {
            userData = await createLearnerProfileInSupabase(
              sbUser,
              effectiveName,
              (n, id) => makeRefCode(id || sbUser.id),
              referredBy
            );
          }
          const syncedPaths = await syncGuestPathsIfPresent(sbUser.id, effectiveName);
          if (referredBy) localStorage.removeItem("cq_ref");
          onAuth({
            ...(userData || {}),
            ...(syncedPaths || {}),
            uid: sbUser.id,
            name: effectiveName,
            email: email.trim().toLowerCase(),
            isGuest: false,
            onboarded: Boolean(syncedPaths || userData?.onboarded || user?.onboarded),
          });
        } else {
          setInfoMessage(
            `I just sent a verification link to ${email.trim()}. Verify your email, then sign in right below.`
          );
          setMode("login");
        }
      } else {
        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
        const sbUser = data?.user;
        if (!sbUser) throw new Error("Sign in failed. Please try again.");

        let userData = await loadLearnerFullState(sbUser);
        if (!userData) {
          const referredBy = localStorage.getItem("cq_ref") || null;
          userData = await createLearnerProfileInSupabase(
            sbUser,
            sbUser.user_metadata?.full_name || effectiveName,
            (n, id) => makeRefCode(id || sbUser.id),
            referredBy
          );
        }
        if (!userData?.onboarded && user?.isGuest) {
          const synced = await syncGuestPathsIfPresent(
            sbUser.id,
            userData?.name || sbUser.user_metadata?.full_name || effectiveName
          );
          if (synced) {
            userData = { ...userData, ...synced, onboarded: true };
          }
        }
        onAuth({
          ...userData,
          name:
            userData?.name && userData.name !== "Learner"
              ? userData.name
              : effectiveName,
          isGuest: false,
        });
      }
    } catch (err) {
      setError(
        err?.message || "Something went wrong. Please check your details and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setError("");
    if (!email.trim() || !email.includes("@")) {
      setError("Enter your email address above first, then tap 'Forgot password?'.");
      return;
    }
    setLoading(true);
    try {
      await supabase.auth.resetPasswordForEmail(email.trim());
      setInfoMessage("If an account exists for that email, a password reset link has been sent.");
    } catch {
      setError("Could not send password reset email right now.");
    } finally {
      setLoading(false);
    }
  };

  const activeTracksList =
    Array.isArray(user?.examTracks) && user.examTracks.length > 0
      ? user.examTracks.join(" + ")
      : user?.examTrack || "JAMB";

  return (
    <div className="cq-page-shell" style={{ paddingBottom: "44px" }}>
      <div className="cq-container" style={{ paddingTop: "18px", maxWidth: "460px" }}>
        {/* Top Row: Clean Minimal Back Arrow + Exam Pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "18px",
          }}
        >
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "50%",
                background: "#FFFFFF",
                border: "1px solid rgba(11, 70, 68, 0.08)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#0B4644",
                cursor: "pointer",
                boxShadow: "0 4px 12px rgba(11, 70, 68, 0.04)",
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M15 6L9 12L15 18"
                  stroke="#0B4644"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          ) : (
            <div />
          )}

          <div
            style={{
              fontSize: "12.5px",
              fontWeight: 700,
              color: "#0B4644",
              background: "#EFECE1",
              padding: "6px 14px",
              borderRadius: "999px",
            }}
          >
            {activeTracksList}
          </div>
        </div>

        {/* Centered Airy Hero Stage (Bharry-Level Calm — Zero Heavy Banner Box) */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 20 }}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            marginBottom: "22px",
          }}
        >
          <div
            style={{
              position: "relative",
              width: "104px",
              height: "104px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: "14px",
            }}
          >
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: "0",
                borderRadius: "50%",
                background:
                  "radial-gradient(circle, rgba(250, 176, 8, 0.2) 0%, rgba(22, 104, 74, 0.08) 56%, rgba(255, 252, 243, 0) 76%)",
                pointerEvents: "none",
              }}
            />
            <motion.div
              animate={{ y: [0, -4, 0] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
              style={{ width: "92px", height: "92px", position: "relative", zIndex: 1 }}
            >
              <QMascotImage
                pose={mode === "signup" ? "helpful" : "proud"}
                size={256}
                alt="Q mascot"
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </motion.div>
          </div>

          <h1
            style={{
              fontSize: "30px",
              fontWeight: 800,
              color: "#0B4644",
              lineHeight: 1.14,
              letterSpacing: "-0.025em",
              marginBottom: "8px",
            }}
          >
            {mode === "signup" ? (
              <>
                Save your progress<span style={{ color: "#FAB008" }}>.</span>
              </>
            ) : (
              <>
                Welcome back<span style={{ color: "#FAB008" }}>.</span>
              </>
            )}
          </h1>

          <p
            style={{
              fontSize: "15px",
              color: "#56645E",
              lineHeight: 1.46,
              maxWidth: "330px",
            }}
          >
            {mode === "signup"
              ? capturedName
                ? `Hi ${capturedName} — link your email so your projected score keeps growing on any phone or laptop.`
                : "Keep your projected exam score and weak-topic fixes synced across every device."
              : "Pick up your projected exam score, saved subjects, and today’s next move."}
          </p>
        </motion.div>

        {/* Sleek Pill Mode Toggle */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            background: "#EFECE2",
            borderRadius: "999px",
            padding: "4px",
            marginBottom: "18px",
          }}
        >
          {[
            { id: "signup", label: "Create account" },
            { id: "login", label: "Sign in" },
          ].map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setError("");
                  setInfoMessage("");
                }}
                style={{
                  height: "42px",
                  borderRadius: "999px",
                  border: "none",
                  background: active ? "#FFFFFF" : "transparent",
                  color: active ? "#0B4644" : "#56645E",
                  fontSize: "14.5px",
                  fontWeight: active ? 800 : 600,
                  cursor: "pointer",
                  boxShadow: active ? "0 3px 10px rgba(11,70,68,0.08)" : "none",
                  transition: "all 150ms ease",
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {gateMessage && (
          <div
            style={{
              background: "#FDF3D7",
              border: "1px solid #F2D794",
              borderRadius: "16px",
              padding: "11px 15px",
              marginBottom: "16px",
              fontSize: "13.5px",
              fontWeight: 700,
              color: "#0B4644",
              lineHeight: 1.42,
              textAlign: "center",
            }}
          >
            {gateMessage}
          </div>
        )}

        {/* Airy Borderless-Feel Auth Surface + Soft Inset Inputs + Stadium Pill CTAs */}
        <form
          onSubmit={handleSubmit}
          style={{
            background: "#FFFFFF",
            border: "1px solid rgba(11, 70, 68, 0.06)",
            borderRadius: "28px",
            padding: "24px 22px",
            display: "flex",
            flexDirection: "column",
            gap: "15px",
            boxShadow: "var(--cq-shadow-card)",
          }}
        >
          {capturedName && mode === "signup" && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                background: "#F4F7F4",
                borderRadius: "999px",
                padding: "9px 15px",
              }}
            >
              <div style={{ fontSize: "13.5px", color: "#56645E", fontWeight: 600 }}>
                Profile for{" "}
                <strong style={{ color: "#0B4644", fontWeight: 800 }}>
                  {capturedName}
                </strong>
              </div>
              <span
                style={{
                  fontSize: "11.5px",
                  fontWeight: 700,
                  color: "#16684A",
                  background: "#E6F4EC",
                  padding: "2px 9px",
                  borderRadius: "999px",
                }}
              >
                ✓ Ready
              </span>
            </div>
          )}

          <div>
            <label
              style={{
                display: "block",
                fontSize: "13px",
                fontWeight: 700,
                color: "#0B4644",
                marginBottom: "6px",
                paddingLeft: "4px",
              }}
            >
              Email
            </label>
            <input
              type="email"
              className="cq-soft-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "6px",
                paddingLeft: "4px",
              }}
            >
              <label
                style={{
                  fontSize: "13px",
                  fontWeight: 700,
                  color: "#0B4644",
                }}
              >
                Password
              </label>
              {mode === "login" && (
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#16684A",
                    fontSize: "12.5px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Forgot password?
                </button>
              )}
            </div>

            <div style={{ position: "relative" }}>
              <input
                type={showPw ? "text" : "password"}
                className="cq-soft-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                style={{ paddingRight: "64px" }}
              />
              <button
                type="button"
                onClick={() => setShowPw((s) => !s)}
                style={{
                  position: "absolute",
                  right: "16px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "none",
                  border: "none",
                  color: "#56645E",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {showPw ? "Hide" : "Show"}
              </button>
            </div>

            {mode === "signup" && password.length > 0 && (
              <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginTop: "8px", paddingLeft: "4px", fontSize: "12px", fontWeight: 700 }}>
                <span style={{ color: password.length >= 6 ? "#16684A" : "#64748B", transition: "color 180ms ease" }}>
                  {password.length >= 6 ? "✓" : "○"} 6+ characters
                </span>
                <span style={{ color: /[A-Za-z]/.test(password) && /\d/.test(password) ? "#16684A" : "#64748B", transition: "color 180ms ease" }}>
                  {/[A-Za-z]/.test(password) && /\d/.test(password) ? "✓" : "○"} Letter + number
                </span>
              </div>
            )}
          </div>

          {error && (
            <div
              style={{
                background: "#FDECEC",
                border: "1px solid #F3B7B2",
                borderRadius: "14px",
                padding: "11px 14px",
                fontSize: "13.5px",
                fontWeight: 600,
                color: "#A82518",
              }}
            >
              {error}
            </div>
          )}

          {infoMessage && (
            <div
              style={{
                background: "#E6F4EC",
                border: "1px solid #A7D7B9",
                borderRadius: "14px",
                padding: "11px 14px",
                fontSize: "13.5px",
                fontWeight: 600,
                color: "#16684A",
              }}
            >
              {infoMessage}
            </div>
          )}

          <button
            type="submit"
            className="cq-pill-cta"
            disabled={loading}
            style={{
              marginTop: "4px",
              cursor: loading ? "wait" : "pointer",
            }}
          >
            {loading
              ? "Please wait..."
              : mode === "signup"
              ? "Create free account"
              : "Continue"}
          </button>

          {/* Subtle Hairline Divider + Sleek Pill Google Option (Exact Bharry Auth Hierarchy) */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              margin: "2px 0",
            }}
          >
            <div style={{ flex: 1, height: "1px", background: "#ECEFE9" }} />
            <span
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "#7A8781",
              }}
            >
              or continue with
            </span>
            <div style={{ flex: 1, height: "1px", background: "#ECEFE9" }} />
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading || loading}
            style={{
              width: "100%",
              height: "52px",
              borderRadius: "999px",
              background: "#FAF8F1",
              border: "1.5px solid rgba(11, 70, 68, 0.12)",
              color: "#0B4644",
              fontSize: "15px",
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "10px",
              cursor: googleLoading ? "wait" : "pointer",
              transition: "transform 120ms ease, background 150ms ease, border-color 150ms ease",
            }}
          >
            <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.51-1.14 2.79-2.4 3.65v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.91z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.02c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.11C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.27a7.23 7.23 0 0 1 0-4.54V6.62H1.29a12 12 0 0 0 0 10.76l3.99-3.11z"
              />
              <path
                fill="#EA4335"
                d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.11c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
            <span>
              {googleLoading ? "Connecting to Google..." : "Continue with Google"}
            </span>
          </button>
        </form>

        {/* Minimal Reassurance Strip */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            gap: "16px",
            flexWrap: "wrap",
            marginTop: "18px",
            fontSize: "12.5px",
            fontWeight: 600,
            color: "#6B7973",
          }}
        >
          <span>✓ JAMB & JUPEB records separated</span>
          <span>✓ Instant cloud sync</span>
        </div>
      </div>
    </div>
  );
}
