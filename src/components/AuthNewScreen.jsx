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
    <div className="cq-page-shell" style={{ paddingBottom: "40px" }}>
      <div className="cq-container" style={{ paddingTop: "16px" }}>
        {/* Top Row: Back button + Encrypted Cloud Sync Pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "14px",
          }}
        >
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              style={{
                background: "none",
                border: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                color: "#0B4644",
                fontSize: "15px",
                fontWeight: 700,
                cursor: "pointer",
                padding: "6px 0",
              }}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                  d="M15 6L9 12L15 18"
                  stroke="#0B4644"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>Back</span>
            </button>
          ) : (
            <div />
          )}

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              background: "#E8EFEA",
              border: "1px solid #D5E0D7",
              borderRadius: "999px",
              padding: "5px 12px",
              fontSize: "12.5px",
              fontWeight: 700,
              color: "#0B4644",
            }}
          >
            <span
              style={{
                width: "7px",
                height: "7px",
                borderRadius: "50%",
                background: "#16684A",
              }}
            />
            <span>{activeTracksList} Setup Ready</span>
          </div>
        </div>

        {/* Creative Q Mascot + Speech Bubble Stage */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 20 }}
          style={{
            background: "linear-gradient(135deg, #0B4644 0%, #115E57 100%)",
            borderRadius: "24px",
            padding: "20px 20px 18px",
            color: "#FFFFFF",
            position: "relative",
            overflow: "hidden",
            marginBottom: "20px",
            boxShadow: "0 12px 28px rgba(11, 70, 68, 0.16)",
          }}
        >
          {/* Decorative warm gold glow circle */}
          <div
            style={{
              position: "absolute",
              top: "-36px",
              right: "-30px",
              width: "130px",
              height: "130px",
              borderRadius: "50%",
              background: "rgba(250, 176, 8, 0.14)",
              pointerEvents: "none",
            }}
          />

          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <motion.div
              animate={{ y: [0, -4, 0] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
              style={{
                width: "88px",
                height: "88px",
                flexShrink: 0,
                background: "rgba(255, 252, 243, 0.1)",
                borderRadius: "20px",
                padding: "4px",
                border: "1px solid rgba(250, 176, 8, 0.35)",
              }}
            >
              <QMascotImage
                pose={mode === "signup" ? "helpful" : "proud"}
                size={256}
                alt="Q mascot"
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </motion.div>

            <div style={{ flex: 1 }}>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  color: "#FAB008",
                  fontSize: "12px",
                  fontWeight: 800,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  marginBottom: "4px",
                }}
              >
                <span>★ Q’S CLOUD VAULT</span>
              </div>
              <h1
                style={{
                  fontSize: "26px",
                  fontWeight: 800,
                  color: "#FFFFFF",
                  lineHeight: 1.12,
                  letterSpacing: "-0.02em",
                  marginBottom: "6px",
                }}
              >
                {mode === "signup" ? (
                  <>
                    Save your progress<span className="cq-gold-dot">.</span>
                  </>
                ) : (
                  <>
                    Welcome back<span className="cq-gold-dot">.</span>
                  </>
                )}
              </h1>
              <p
                style={{
                  fontSize: "14px",
                  color: "rgba(255, 252, 243, 0.86)",
                  lineHeight: 1.38,
                }}
              >
                {mode === "signup"
                  ? capturedName
                    ? `I already know you as ${capturedName}! Lock in your setup so you never lose a streak or score.`
                    : "Lock in your setup so your JAMB & JUPEB mastery syncs across every device."
                  : "Sign in to load your saved subjects, mastery history, and today’s next move."}
              </p>
            </div>
          </div>
        </motion.div>

        {/* Mode Toggle Tabs */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            background: "#E8EFEA",
            borderRadius: "15px",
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
                  height: "44px",
                  borderRadius: "12px",
                  border: "none",
                  background: active ? "#FFFFFF" : "transparent",
                  color: active ? "#0B4644" : "#56645E",
                  fontSize: "15px",
                  fontWeight: active ? 800 : 600,
                  cursor: "pointer",
                  boxShadow: active ? "0 2px 8px rgba(11,70,68,0.08)" : "none",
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
              borderRadius: "14px",
              padding: "11px 14px",
              marginBottom: "14px",
              fontSize: "13.5px",
              fontWeight: 700,
              color: "#0B4644",
              lineHeight: 1.42,
            }}
          >
            {gateMessage}
          </div>
        )}

        {/* GOLD GOOGLE AUTH BUTTON — clean, no green stroke, bare stylized G */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={googleLoading || loading}
          style={{
            width: "100%",
            height: "54px",
            borderRadius: "16px",
            background: "#FAB008",
            border: "none",
            color: "#0B4644",
            fontSize: "16px",
            fontWeight: 800,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "11px",
            cursor: googleLoading ? "wait" : "pointer",
            boxShadow: "0 6px 18px rgba(250, 176, 8, 0.28)",
            marginBottom: "16px",
            transition: "transform 120ms ease, background 150ms ease",
          }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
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

        {/* Divider */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            marginBottom: "16px",
          }}
        >
          <div style={{ flex: 1, height: "1px", background: "#DCE3DD" }} />
          <span
            style={{
              fontSize: "12.5px",
              fontWeight: 700,
              color: "#56645E",
              letterSpacing: "0.05em",
              textTransform: "uppercase",
            }}
          >
            or with email
          </span>
          <div style={{ flex: 1, height: "1px", background: "#DCE3DD" }} />
        </div>

        {/* Auth Card Form (No redundant First Name field!) */}
        <form
          onSubmit={handleSubmit}
          style={{
            background: "#FFFFFF",
            border: "1.5px solid #E4E8E3",
            borderRadius: "22px",
            padding: "22px 20px",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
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
                border: "1px solid #DCE5DD",
                borderRadius: "14px",
                padding: "10px 14px",
              }}
            >
              <div style={{ fontSize: "14px", color: "#56645E", fontWeight: 600 }}>
                Saving profile for{" "}
                <strong style={{ color: "#0B4644", fontWeight: 800 }}>
                  {capturedName}
                </strong>
              </div>
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "#16684A",
                  background: "#E6F4EC",
                  padding: "3px 9px",
                  borderRadius: "999px",
                }}
              >
                ✓ Named
              </span>
            </div>
          )}

          <div>
            <label
              style={{
                display: "block",
                fontSize: "13.5px",
                fontWeight: 700,
                color: "#0B4644",
                marginBottom: "6px",
              }}
            >
              Email address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              style={{
                width: "100%",
                height: "52px",
                borderRadius: "14px",
                border: "1.5px solid #E4E8E3",
                background: "#FAFBF9",
                padding: "0 16px",
                fontSize: "16px",
                color: "#0B4644",
                outline: "none",
              }}
            />
          </div>

          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "6px",
              }}
            >
              <label
                style={{
                  fontSize: "13.5px",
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
                    fontSize: "13px",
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
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                style={{
                  width: "100%",
                  height: "52px",
                  borderRadius: "14px",
                  border: "1.5px solid #E4E8E3",
                  background: "#FAFBF9",
                  padding: "0 64px 0 16px",
                  fontSize: "16px",
                  color: "#0B4644",
                  outline: "none",
                }}
              />
              <button
                type="button"
                onClick={() => setShowPw((s) => !s)}
                style={{
                  position: "absolute",
                  right: "14px",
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
              <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginTop: "8px", fontSize: "12px", fontWeight: 700 }}>
                <span style={{ color: password.length >= 6 ? "#16684A" : "#64748B", transition: "color 180ms ease" }}>
                  {password.length >= 6 ? "✓" : "○"} 6+ characters
                </span>
                <span style={{ color: /[A-Za-z]/.test(password) && /\d/.test(password) ? "#16684A" : "#64748B", transition: "color 180ms ease" }}>
                  {/[A-Za-z]/.test(password) && /\d/.test(password) ? "✓" : "○"} Letter + number (stronger)
                </span>
              </div>
            )}
          </div>

          {error && (
            <div
              style={{
                background: "#FDECEC",
                border: "1px solid #F3B7B2",
                borderRadius: "12px",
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
                borderRadius: "12px",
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
            disabled={loading}
            style={{
              width: "100%",
              height: "56px",
              borderRadius: "16px",
              background: "#0B4644",
              color: "#FFFFFF",
              border: "none",
              fontSize: "17px",
              fontWeight: 700,
              cursor: loading ? "wait" : "pointer",
              marginTop: "4px",
            }}
          >
            {loading
              ? "Please wait..."
              : mode === "signup"
              ? "Save progress & create account"
              : "Sign in to CrediQ"}
          </button>
        </form>

        {/* Reassurance Strip */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            gap: "16px",
            flexWrap: "wrap",
            marginTop: "18px",
            fontSize: "13px",
            fontWeight: 600,
            color: "#56645E",
          }}
        >
          <span>✓ JAMB & JUPEB records separated</span>
          <span>✓ Instant cloud backup</span>
        </div>
      </div>
    </div>
  );
}
