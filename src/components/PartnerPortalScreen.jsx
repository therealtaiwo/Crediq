import React, { useState, useEffect, useCallback } from "react";
import { AnimatedCounter, OfflineBanner, SkeletonCard } from "./UiStatesAndMotion";

const SESSION_KEY = "cq_partner_session_v1";

const NIGERIAN_BANKS = [
  "Access Bank",
  "Fidelity Bank",
  "First Bank of Nigeria",
  "FCMB",
  "GTBank",
  "Jaiz Bank",
  "Keystone Bank",
  "Kuda MFB",
  "Moniepoint MFB",
  "OPay",
  "PalmPay",
  "Polaris Bank",
  "Providus Bank",
  "Stanbic IBTC",
  "Sterling Bank",
  "UBA",
  "Union Bank",
  "Wema Bank",
  "Zenith Bank",
  "Other",
];

const TYPE_LABELS = {
  tutorial_centre: "Tutorial Centre",
  school: "School",
  student_ambassador: "Student Ambassador",
  creator_community: "Creator / Community",
  campaign: "Campaign",
};

const fmtNaira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString()}`;
const fmtDate = (iso) => {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-NG", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "—";
  }
};

export default function PartnerPortalScreen({ onExit }) {
  const [session, setSession] = useState(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.accessToken && parsed?.email) return parsed;
    } catch {}
    return null;
  });

  // Login OTP state
  const [emailInput, setEmailInput] = useState("");
  const [otpStep, setOtpStep] = useState("email"); // "email" | "code"
  const [otpCode, setOtpCode] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  // Dashboard state
  const [loading, setLoading] = useState(false);
  const [partners, setPartners] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [recentReferrals, setRecentReferrals] = useState([]);
  const [selectedPartnerId, setSelectedPartnerId] = useState(null);

  // Bank form state
  const [bankName, setBankName] = useState("GTBank");
  const [customBank, setCustomBank] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [savingBank, setSavingBank] = useState(false);

  // Toast
  const [toast, setToast] = useState(null);
  const notify = useCallback((msg, type = "ok") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4200);
  }, []);

  const signOut = useCallback(() => {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {}
    setSession(null);
    setPartners([]);
    setPayouts([]);
    setRecentReferrals([]);
    setOtpStep("email");
    setOtpCode("");
  }, []);

  const loadDashboard = useCallback(async () => {
    if (!session?.accessToken) return;
    setLoading(true);
    try {
      const res = await fetch("/api/partner", {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        notify("Session expired. Please sign in with a fresh login code.", "err");
        signOut();
        return;
      }
      if (!res.ok) throw new Error(data.error || "Could not load partner dashboard.");

      const list = data.partners || [];
      setPartners(list);
      setPayouts(data.payouts || []);
      setRecentReferrals(data.recentReferrals || []);
      if (list.length > 0) {
        setSelectedPartnerId((prev) =>
          prev && list.some((p) => p.id === prev) ? prev : list[0].id
        );
      }
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setLoading(false);
    }
  }, [session, notify, signOut]);

  useEffect(() => {
    if (session?.accessToken) loadDashboard();
  }, [session, loadDashboard]);

  const activePartner =
    partners.find((p) => p.id === selectedPartnerId) || partners[0] || null;

  useEffect(() => {
    if (!activePartner) return;
    const savedBank = activePartner.bankName || "";
    if (savedBank && NIGERIAN_BANKS.includes(savedBank)) {
      setBankName(savedBank);
      setCustomBank("");
    } else if (savedBank) {
      setBankName("Other");
      setCustomBank(savedBank);
    } else {
      setBankName("GTBank");
      setCustomBank("");
    }
    setAccountNumber(activePartner.accountNumber || "");
    setAccountName(activePartner.accountName || "");
    setContactInfo(activePartner.contactInfo || "");
  }, [activePartner?.id]);

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    const clean = emailInput.trim().toLowerCase();
    if (!clean) {
      notify("Enter your registered partner email.", "err");
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch("/api/partner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request_otp", email: clean }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not send login code.");
      setMaskedEmail(data.maskedEmail || clean);
      setOtpStep("code");
      notify(`6-digit login code sent to ${data.maskedEmail || clean}! Check inbox or spam.`);
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const cleanCode = otpCode.replace(/\s+/g, "").trim();
    if (cleanCode.length < 6) {
      notify("Enter the 6-digit code from your email.", "err");
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch("/api/partner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_otp",
          email: emailInput.trim().toLowerCase(),
          token: cleanCode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Invalid or expired code.");
      const nextSession = {
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        expiresAt: data.expiresAt,
        email: data.email,
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
      setSession(nextSession);
      notify("Signed in to CrediQ Partner Portal!");
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveBank = async (e) => {
    e.preventDefault();
    if (!activePartner) return;
    const finalBank = bankName === "Other" ? customBank.trim() : bankName;
    const cleanAcc = accountNumber.replace(/\D/g, "");
    if (!finalBank) {
      notify("Enter your bank name.", "err");
      return;
    }
    if (!/^\d{10}$/.test(cleanAcc)) {
      notify("Account number must be exactly 10 digits.", "err");
      return;
    }
    if (accountName.trim().length < 3) {
      notify("Enter your full account name.", "err");
      return;
    }
    setSavingBank(true);
    try {
      const res = await fetch("/api/partner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          action: "update_bank_details",
          referralId: activePartner.id,
          bankName: finalBank,
          accountNumber: cleanAcc,
          accountName: accountName.trim(),
          contactInfo: contactInfo.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save bank details.");
      notify("Bank payout details saved securely!");
      loadDashboard();
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setSavingBank(false);
    }
  };

  const handleCopy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      notify(`Copied ${label}!`);
    } catch {
      notify(text);
    }
  };

  // ── STYLES ────────────────────────────────────────────────────────────────
  const S = {
    page: {
      minHeight: "100vh",
      background: "#FFFCF3",
      color: "#0A2E25",
      fontFamily: "Onest, system-ui, -apple-system, sans-serif",
      paddingBottom: 60,
    },
    topbar: {
      position: "sticky",
      top: 0,
      zIndex: 20,
      background: "rgba(255,252,243,0.92)",
      backdropFilter: "blur(10px)",
      borderBottom: "1px solid rgba(6,46,34,0.08)",
      padding: "14px 20px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    wrap: {
      maxWidth: 1020,
      margin: "0 auto",
      padding: "24px 18px",
    },
    card: {
      background: "#FFFFFF",
      borderRadius: 20,
      border: "1px solid rgba(6,46,34,0.09)",
      padding: 22,
      boxShadow: "0 8px 28px rgba(6,46,34,0.04)",
      marginBottom: 18,
    },
    forestCard: {
      background: "linear-gradient(135deg, #062E22 0%, #0D4433 100%)",
      color: "#FFFFFF",
      borderRadius: 22,
      padding: 24,
      boxShadow: "0 16px 40px rgba(6,46,34,0.16)",
      marginBottom: 18,
    },
    input: {
      width: "100%",
      padding: "12px 14px",
      borderRadius: 12,
      border: "1.5px solid rgba(6,46,34,0.16)",
      fontSize: 15,
      fontFamily: "inherit",
      background: "#FFFCF3",
      color: "#0A2E25",
      boxSizing: "border-box",
    },
    primaryBtn: {
      background: "#062E22",
      color: "#FFFFFF",
      border: "none",
      borderRadius: 12,
      padding: "12px 18px",
      fontSize: 15,
      fontWeight: 700,
      cursor: "pointer",
      fontFamily: "inherit",
    },
    goldBtn: {
      background: "#F5A623",
      color: "#062E22",
      border: "none",
      borderRadius: 12,
      padding: "11px 16px",
      fontSize: 14,
      fontWeight: 800,
      cursor: "pointer",
      fontFamily: "inherit",
      textDecoration: "none",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
    ghostBtn: {
      background: "#FFFFFF",
      color: "#062E22",
      border: "1.5px solid rgba(6,46,34,0.16)",
      borderRadius: 10,
      padding: "8px 13px",
      fontSize: 13,
      fontWeight: 700,
      cursor: "pointer",
      fontFamily: "inherit",
      textDecoration: "none",
    },
    label: {
      display: "block",
      fontSize: 12,
      fontWeight: 700,
      color: "#3F5A51",
      marginBottom: 6,
      textTransform: "uppercase",
      letterSpacing: "0.04em",
    },
  };

  const ToastEl = toast ? (
    <div
      style={{
        position: "fixed",
        bottom: 24,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 99,
        background: toast.type === "err" ? "#991B1B" : "#062E22",
        color: "#FFFFFF",
        padding: "12px 20px",
        borderRadius: 99,
        fontSize: 14,
        fontWeight: 700,
        boxShadow: "0 14px 36px rgba(0,0,0,0.22)",
        maxWidth: "90vw",
        textAlign: "center",
      }}
    >
      {toast.msg}
    </div>
  ) : null;

  // ── LOGIN SCREEN (EMAIL OTP) ──────────────────────────────────────────────
  if (!session) {
    return (
      <div style={S.page}>
        {ToastEl}
        <div style={S.topbar}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: "-0.03em", color: "#062E22" }}>
              CrediQ<span style={{ color: "#F5A623" }}>.</span>
            </span>
            <span
              style={{
                background: "rgba(24,169,116,0.12)",
                color: "#0D6E4E",
                fontSize: 12,
                fontWeight: 800,
                padding: "4px 10px",
                borderRadius: 99,
              }}
            >
              Partner Portal
            </span>
          </div>
          {onExit && (
            <button type="button" onClick={onExit} style={S.ghostBtn}>
              ← Back to CrediQ
            </button>
          )}
        </div>

        <div style={{ maxWidth: 460, margin: "52px auto", padding: "0 18px" }}>
          <div style={S.card}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "#18A974", letterSpacing: "0.08em", textTransform: "uppercase" }}>
              CrediQ Partners · Passwordless Sign-In
            </div>
            <h1 style={{ fontSize: 28, fontWeight: 900, margin: "8px 0 8px", letterSpacing: "-0.02em" }}>
              Track your students & payouts<span style={{ color: "#F5A623" }}>.</span>
            </h1>
            <p style={{ fontSize: 14, color: "#4B635B", lineHeight: 1.55, marginBottom: 22 }}>
              {otpStep === "email"
                ? "Enter the email registered with CrediQ. We’ll send a 6-digit login code straight to your inbox — no password needed."
                : `Enter the 6-digit code sent from hello@crediq.com.ng to ${maskedEmail}.`}
            </p>

            {otpStep === "email" ? (
              <form onSubmit={handleRequestOtp}>
                <label style={S.label}>Partner Email Address</label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="director@yourcentre.com"
                  style={{ ...S.input, marginBottom: 14 }}
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={authBusy}
                  style={{ ...S.primaryBtn, width: "100%", opacity: authBusy ? 0.65 : 1 }}
                >
                  {authBusy ? "Sending 6-digit code…" : "Send Login Code (OTP) →"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp}>
                <label style={S.label}>6-Digit Login Code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/[^\d]/g, ""))}
                  placeholder="123456"
                  style={{
                    ...S.input,
                    marginBottom: 14,
                    fontSize: 24,
                    fontWeight: 800,
                    letterSpacing: "0.28em",
                    textAlign: "center",
                  }}
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={authBusy}
                  style={{ ...S.primaryBtn, width: "100%", opacity: authBusy ? 0.65 : 1 }}
                >
                  {authBusy ? "Verifying…" : "Verify & Open Dashboard →"}
                </button>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpStep("email");
                      setOtpCode("");
                    }}
                    style={{ ...S.ghostBtn, fontSize: 12 }}
                  >
                    Change email
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleRequestOtp}
                    style={{ ...S.ghostBtn, fontSize: 12 }}
                  >
                    Resend code
                  </button>
                </div>
              </form>
            )}

            <div
              style={{
                marginTop: 22,
                paddingTop: 16,
                borderTop: "1px solid rgba(6,46,34,0.08)",
                fontSize: 13,
                color: "#526961",
                textAlign: "center",
              }}
            >
              Want to partner as a tutorial centre, school, or campus ambassador?{" "}
              <a
                href="https://wa.me/2348028278538?text=Hello%20CrediQ%2C%20I%20would%20like%20to%20register%20for%20the%20Partner%20Portal."
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "#0D6E4E", fontWeight: 800 }}
              >
                Message us on WhatsApp →
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── AUTHENTICATED PARTNER DASHBOARD ──────────────────────────────────────
  const partnerPayouts = activePartner
    ? payouts.filter((p) => p.referral_id === activePartner.id)
    : [];
  const partnerReferrals = activePartner
    ? recentReferrals.filter((r) => r.code === activePartner.code)
    : [];
  const qrUrl = activePartner
    ? `https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=16&data=${encodeURIComponent(activePartner.shareUrl)}`
    : "";
  const waShareUrl = activePartner
    ? `https://wa.me/?text=${encodeURIComponent(
        `Prepare smarter for JAMB & JUPEB after class with CrediQ. Real past questions, clear explanations from Q, and live readiness tracking.\n\nStart free here: ${activePartner.shareUrl}`
      )}`
    : "#";

  return (
    <div style={S.page}>
      <OfflineBanner />
      {ToastEl}
      <div style={S.topbar}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: "-0.03em", color: "#062E22" }}>
            CrediQ<span style={{ color: "#F5A623" }}>.</span>
          </span>
          <span
            style={{
              background: "rgba(24,169,116,0.12)",
              color: "#0D6E4E",
              fontSize: 12,
              fontWeight: 800,
              padding: "4px 10px",
              borderRadius: 99,
            }}
          >
            Partner Portal
          </span>
          <span style={{ fontSize: 13, color: "#526961" }}>{session.email}</span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={loadDashboard} style={S.ghostBtn}>
            {loading ? "Refreshing…" : "Refresh"}
          </button>
          <button type="button" onClick={signOut} style={S.ghostBtn}>
            Sign out
          </button>
        </div>
      </div>

      <div style={S.wrap}>
        {partners.length > 1 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
            {partners.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPartnerId(p.id)}
                style={{
                  ...S.ghostBtn,
                  background: p.id === activePartner?.id ? "#062E22" : "#FFFFFF",
                  color: p.id === activePartner?.id ? "#FFFFFF" : "#062E22",
                }}
              >
                {p.partnerName} ({p.code})
              </button>
            ))}
          </div>
        )}

        {!activePartner ? (
          loading ? (
            <div style={{ display: "grid", gap: 16 }}>
              <SkeletonCard lines={4} height={22} />
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
                <SkeletonCard lines={4} />
                <SkeletonCard lines={4} />
              </div>
            </div>
          ) : (
            <div style={S.card}>
              <div style={{ fontSize: 16, fontWeight: 700 }}>
                No partner codes found for this email.
              </div>
            </div>
          )
        ) : (
          <>
            {/* HERO EARNINGS & PAYOUT SUMMARY */}
            <div style={S.forestCard}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 12, fontWeight: 800, color: "#F5A623", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                      {TYPE_LABELS[activePartner.partnerType] || "Partner"} · {activePartner.commissionRate}% Commission
                    </span>
                    <span
                      style={{
                        background: activePartner.isActive ? "rgba(24,169,116,0.22)" : "rgba(239,68,68,0.25)",
                        color: activePartner.isActive ? "#6EE7B7" : "#FCA5A5",
                        fontSize: 11,
                        fontWeight: 800,
                        padding: "3px 9px",
                        borderRadius: 99,
                      }}
                    >
                      {activePartner.isActive ? "ACTIVE" : "PAUSED"}
                    </span>
                  </div>
                  <h1 style={{ fontSize: 30, fontWeight: 900, margin: "6px 0 4px", letterSpacing: "-0.02em" }}>
                    {activePartner.partnerName}
                  </h1>
                  <div style={{ fontSize: 13, color: "rgba(255,255,255,0.72)" }}>
                    Partner Code: <strong style={{ color: "#FFFFFF" }}>{activePartner.code}</strong>
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.7)", fontWeight: 700, textTransform: "uppercase" }}>
                    Pending Payout Balance
                  </div>
                  <div style={{ fontSize: 34, fontWeight: 900, color: "#F5A623", lineHeight: 1.1 }}>
                    <AnimatedCounter value={activePartner.pendingBalanceNgn} prefix="₦" />
                  </div>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.72)", marginTop: 4 }}>
                    Earned {fmtNaira(activePartner.totalEarnedNgn)} · Paid Out {fmtNaira(activePartner.paidOutNgn)}
                  </div>
                </div>
              </div>

              {/* REAL FUNNEL ROW */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                  gap: 12,
                  marginTop: 22,
                }}
              >
                {[
                  { label: "Link Clicks", val: activePartner.clicks, sub: "Unique visits" },
                  { label: "Signups", val: activePartner.signups, sub: "Accounts created" },
                  { label: "Meaningful Learners", val: activePartner.meaningfulLearners, sub: "Studied / Practised" },
                  { label: "Paid Conversions", val: activePartner.paidConversions, sub: `${fmtNaira(activePartner.revenueNgn)} gross` },
                ].map((k) => (
                  <div
                    key={k.label}
                    style={{
                      background: "rgba(255,255,255,0.08)",
                      border: "1px solid rgba(255,255,255,0.12)",
                      borderRadius: 14,
                      padding: "14px 16px",
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.72)", textTransform: "uppercase" }}>
                      {k.label}
                    </div>
                    <div style={{ fontSize: 28, fontWeight: 900, marginTop: 4 }}>
                      <AnimatedCounter value={k.val} />
                    </div>
                    <div style={{ fontSize: 12, color: "rgba(255,255,255,0.62)", marginTop: 2 }}>{k.sub}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* SHARE KIT + QR CODE */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 18 }}>
              <div style={S.card}>
                <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 6 }}>Your Tracked Referral Link & QR</div>
                <p style={{ fontSize: 13, color: "#526961", marginTop: 0, marginBottom: 14 }}>
                  Share this link in student WhatsApp groups or print the QR code for your classroom noticeboard.
                </p>

                <div
                  style={{
                    background: "#F4F8F5",
                    border: "1px solid rgba(6,46,34,0.12)",
                    borderRadius: 12,
                    padding: "11px 14px",
                    fontSize: 13,
                    fontWeight: 700,
                    wordBreak: "break-all",
                    marginBottom: 12,
                  }}
                >
                  {activePartner.shareUrl}
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
                  <button
                    type="button"
                    onClick={() => handleCopy(activePartner.shareUrl, "referral link")}
                    style={S.primaryBtn}
                  >
                    Copy Link
                  </button>
                  <a href={waShareUrl} target="_blank" rel="noopener noreferrer" style={S.goldBtn}>
                    Share on WhatsApp
                  </a>
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    background: "#FFFCF3",
                    border: "1px solid rgba(6,46,34,0.09)",
                    borderRadius: 14,
                    padding: 14,
                  }}
                >
                  <img
                    src={qrUrl}
                    alt={`QR code for ${activePartner.code}`}
                    style={{ width: 96, height: 96, borderRadius: 10, background: "#FFF" }}
                  />
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800 }}>Printable Hi-Res QR</div>
                    <div style={{ fontSize: 12, color: "#526961", margin: "4px 0 10px" }}>
                      Students scan with their phone camera and get tagged to your code automatically.
                    </div>
                    <a
                      href={qrUrl}
                      download={`CrediQ_${activePartner.code}_QR.png`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={S.ghostBtn}
                    >
                      Download QR Image
                    </a>
                  </div>
                </div>
              </div>

              {/* BANK ACCOUNT DETAILS FORM */}
              <div style={S.card}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <div style={{ fontSize: 16, fontWeight: 800 }}>Bank Account Details (For Payouts)</div>
                  {activePartner.accountNumber && (
                    <span
                      style={{
                        background: "rgba(24,169,116,0.12)",
                        color: "#0D6E4E",
                        fontSize: 11,
                        fontWeight: 800,
                        padding: "3px 9px",
                        borderRadius: 99,
                      }}
                    >
                      Saved ✓
                    </span>
                  )}
                </div>
                <p style={{ fontSize: 13, color: "#526961", marginTop: 0, marginBottom: 14 }}>
                  Add your Nigerian bank account where CrediQ should send your commission payouts.
                </p>

                <form onSubmit={handleSaveBank}>
                  <div style={{ marginBottom: 12 }}>
                    <label style={S.label}>Bank Name</label>
                    <select
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      style={S.input}
                    >
                      {NIGERIAN_BANKS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  {bankName === "Other" && (
                    <div style={{ marginBottom: 12 }}>
                      <label style={S.label}>Enter Bank Name</label>
                      <input
                        type="text"
                        required
                        value={customBank}
                        onChange={(e) => setCustomBank(e.target.value)}
                        placeholder="e.g. First City Monument Bank"
                        style={S.input}
                      />
                    </div>
                  )}

                  <div style={{ marginBottom: 12 }}>
                    <label style={S.label}>Account Number (10 Digits)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
                      placeholder="0123456789"
                      style={S.input}
                    />
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        marginTop: 5,
                        color: accountNumber.length === 10 ? "#0D6E4E" : "#64748B",
                      }}
                    >
                      {accountNumber.length === 10
                        ? "✓ 10-digit NUBAN account number complete"
                        : `${accountNumber.length}/10 digits entered`}
                    </div>
                  </div>

                  <div style={{ marginBottom: 12 }}>
                    <label style={S.label}>Account Name</label>
                    <input
                      type="text"
                      required
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                      placeholder="Full name on bank account"
                      style={S.input}
                    />
                  </div>

                  <div style={{ marginBottom: 16 }}>
                    <label style={S.label}>WhatsApp / Phone Number (Optional)</label>
                    <input
                      type="text"
                      value={contactInfo}
                      onChange={(e) => setContactInfo(e.target.value)}
                      placeholder="080..."
                      style={S.input}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingBank}
                    style={{ ...S.primaryBtn, width: "100%", opacity: savingBank ? 0.65 : 1 }}
                  >
                    {savingBank ? "Saving…" : "Save Payout Details"}
                  </button>
                  {activePartner.payoutUpdatedAt && (
                    <div style={{ fontSize: 11, color: "#64748B", marginTop: 8, textAlign: "center" }}>
                      Last updated {fmtDate(activePartner.payoutUpdatedAt)}
                    </div>
                  )}
                </form>
              </div>
            </div>

            {/* RECENT REFERRED STUDENTS + PAYOUT LEDGER */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 18 }}>
              <div style={S.card}>
                <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 12 }}>
                  Recent Referred Students ({partnerReferrals.length})
                </div>
                {partnerReferrals.length === 0 ? (
                  <div style={{ fontSize: 13, color: "#64748B" }}>
                    No referred signups yet. Share your link or QR code to start tracking students live.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {partnerReferrals.map((r) => (
                      <div
                        key={r.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "10px 12px",
                          background: "#FFFCF3",
                          borderRadius: 12,
                          border: "1px solid rgba(6,46,34,0.07)",
                        }}
                      >
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 700 }}>{r.studentLabel}</div>
                          <div style={{ fontSize: 11, color: "#64748B" }}>Joined {fmtDate(r.joinedAt)}</div>
                        </div>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 800,
                            padding: "4px 10px",
                            borderRadius: 99,
                            background:
                              r.status === "paid"
                                ? "rgba(24,169,116,0.16)"
                                : r.status === "studying"
                                ? "rgba(245,166,35,0.18)"
                                : "rgba(6,46,34,0.08)",
                            color:
                              r.status === "paid"
                                ? "#0D6E4E"
                                : r.status === "studying"
                                ? "#92400E"
                                : "#3F5A51",
                          }}
                        >
                          {r.status === "paid"
                            ? "Paid ✓"
                            : r.status === "studying"
                            ? "Studying"
                            : "Signed up"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={S.card}>
                <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 12 }}>
                  Payout History ({partnerPayouts.length})
                </div>
                {partnerPayouts.length === 0 ? (
                  <div style={{ fontSize: 13, color: "#64748B" }}>
                    No payouts recorded yet. Once you earn commission and CrediQ sends a transfer, your receipt appears here.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {partnerPayouts.map((po) => (
                      <div
                        key={po.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "10px 12px",
                          background: "#F4F8F5",
                          borderRadius: 12,
                          border: "1px solid rgba(6,46,34,0.08)",
                        }}
                      >
                        <div>
                          <div style={{ fontSize: 15, fontWeight: 900, color: "#0D6E4E" }}>
                            {fmtNaira(po.amount_ngn)}
                          </div>
                          <div style={{ fontSize: 12, color: "#526961" }}>
                            {po.bank_name ? `${po.bank_name} · ${po.account_number || ""}` : "Bank Transfer"}
                            {po.reference ? ` · Ref: ${po.reference}` : ""}
                          </div>
                        </div>
                        <div style={{ fontSize: 12, color: "#526961", fontWeight: 700 }}>
                          {fmtDate(po.paid_at)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
