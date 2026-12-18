import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { AnimatedCounter, OfflineBanner, SkeletonCard } from "./UiStatesAndMotion";

const SESSION_KEY = "cq_partner_session_v1";

// Official Nigerian banks + Paystack/NIBSS bank codes + local logos in /banks/*.png
const NIGERIAN_BANKS = [
  { name: "OPay", code: "999992", short: "OP", bg: "#1DCF9F", fg: "#FFFFFF", logo: "/banks/opay.png", popular: true },
  { name: "PalmPay", code: "999991", short: "PP", bg: "#6F2CFF", fg: "#FFFFFF", logo: "/banks/palmpay.png", popular: true },
  { name: "Moniepoint MFB", code: "50515", short: "MP", bg: "#0361F0", fg: "#FFFFFF", logo: "/banks/moniepoint.png", popular: true },
  { name: "Kuda Bank", code: "50211", short: "K", bg: "#40196D", fg: "#FFFFFF", logo: "/banks/kuda.png", popular: true },
  { name: "GTBank", code: "058", short: "GT", bg: "#DD4F05", fg: "#FFFFFF", popular: true },
  { name: "Access Bank", code: "044", short: "AC", bg: "#F58220", fg: "#FFFFFF", logo: "/banks/access.png", popular: true },
  { name: "Zenith Bank", code: "057", short: "ZB", bg: "#E30613", fg: "#FFFFFF", logo: "/banks/zenith.png", popular: true },
  { name: "UBA", code: "033", short: "UBA", bg: "#D92027", fg: "#FFFFFF", logo: "/banks/uba.png", popular: true },
  { name: "First Bank", code: "011", short: "FB", bg: "#003B65", fg: "#FFFFFF", popular: true },
  { name: "Fidelity Bank", code: "070", short: "FD", bg: "#00703C", fg: "#FFFFFF", logo: "/banks/fidelity.png" },
  { name: "FCMB", code: "214", short: "FC", bg: "#5C2684", fg: "#FFFFFF", logo: "/banks/fcmb.png" },
  { name: "Wema Bank (ALAT)", code: "035", short: "WM", bg: "#A8005B", fg: "#FFFFFF", logo: "/banks/wema.png" },
  { name: "Stanbic IBTC", code: "221", short: "SB", bg: "#0033A1", fg: "#FFFFFF" },
  { name: "Sterling Bank", code: "232", short: "ST", bg: "#D71920", fg: "#FFFFFF", logo: "/banks/sterling.png" },
  { name: "Polaris Bank", code: "076", short: "PB", bg: "#7C227A", fg: "#FFFFFF", logo: "/banks/polaris.png" },
  { name: "Union Bank", code: "032", short: "UB", bg: "#009ADE", fg: "#FFFFFF", logo: "/banks/union.png" },
  { name: "Ecobank Nigeria", code: "050", short: "EC", bg: "#005C97", fg: "#FFFFFF", logo: "/banks/ecobank.png" },
  { name: "Jaiz Bank", code: "301", short: "JB", bg: "#006837", fg: "#FFFFFF", logo: "/banks/jaiz.png" },
  { name: "Keystone Bank", code: "082", short: "KB", bg: "#00529B", fg: "#FFFFFF", logo: "/banks/keystone.png" },
  { name: "Providus Bank", code: "101", short: "PR", bg: "#F5A623", fg: "#062E22", logo: "/banks/providus.png" },
  { name: "Carbon", code: "565", short: "CB", bg: "#4E2A84", fg: "#FFFFFF", logo: "/banks/carbon.png" },
  { name: "Unity Bank", code: "215", short: "UN", bg: "#00843D", fg: "#FFFFFF" },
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

function BankBadge({ bank, size = 34 }) {
  const [imgFailed, setImgFailed] = useState(false);
  const b = bank || { short: "BK", bg: "#0B4644", fg: "#FFFFFF" };
  if (b.logo && !imgFailed) {
    return (
      <span
        style={{
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.3),
          background: "#FFFFFF",
          border: "1px solid rgba(6,46,34,0.1)",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 4,
          boxSizing: "border-box",
          flexShrink: 0,
          overflow: "hidden",
        }}
      >
        <img
          src={b.logo}
          alt={b.name || "Bank"}
          onError={() => setImgFailed(true)}
          style={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        background: b.bg,
        color: b.fg,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: b.short.length >= 3 ? Math.round(size * 0.28) : Math.round(size * 0.35),
        fontWeight: 900,
        letterSpacing: "-0.02em",
        flexShrink: 0,
        boxShadow: "0 2px 6px rgba(0,0,0,0.12)",
      }}
    >
      {b.short}
    </span>
  );
}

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
  const [otpStep, setOtpStep] = useState("email");
  const [otpCode, setOtpCode] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  // Dashboard state
  const [loading, setLoading] = useState(false);
  const [partners, setPartners] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [recentReferrals, setRecentReferrals] = useState([]);
  const [selectedPartnerId, setSelectedPartnerId] = useState(null);

  // OPay / PalmPay Bank Picker & Live Auto-Resolve state
  const [selectedBank, setSelectedBank] = useState(NIGERIAN_BANKS[0]);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [bankSearch, setBankSearch] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [resolvingName, setResolvingName] = useState(false);
  const [verifiedName, setVerifiedName] = useState(false);
  const [resolveError, setResolveError] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [savingBank, setSavingBank] = useState(false);
  const [buildingFlyer, setBuildingFlyer] = useState(false);
  const sheetTouchY = useRef(null);
  const lastResolvedKey = useRef("");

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
    const savedBank = String(activePartner.bankName || "").trim();
    const matched = NIGERIAN_BANKS.find(
      (b) =>
        b.name.toLowerCase() === savedBank.toLowerCase() ||
        savedBank.toLowerCase().includes(b.name.split(" ")[0].toLowerCase())
    );
    setSelectedBank(matched || NIGERIAN_BANKS[0]);
    const savedAcc = activePartner.accountNumber || "";
    setAccountNumber(savedAcc);
    setAccountName(activePartner.accountName || "");
    setVerifiedName(Boolean(savedAcc.length === 10 && activePartner.accountName));
    setResolveError("");
    lastResolvedKey.current = savedAcc.length === 10 && matched ? `${matched.code}:${savedAcc}` : "";
    setContactInfo(activePartner.contactInfo || "");
  }, [activePartner?.id]);

  // Auto-resolve Nigerian NUBAN account holder name the instant 10 digits + bank are ready!
  useEffect(() => {
    const cleanAcc = accountNumber.replace(/\D/g, "");
    if (!session?.accessToken || !selectedBank?.code || cleanAcc.length !== 10) {
      if (cleanAcc.length < 10) {
        setVerifiedName(false);
        setResolveError("");
      }
      return;
    }

    const lookupKey = `${selectedBank.code}:${cleanAcc}`;
    if (lastResolvedKey.current === lookupKey) return;

    let cancelled = false;
    setResolvingName(true);
    setResolveError("");
    setVerifiedName(false);

    fetch("/api/partner", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({
        action: "resolve_account",
        accountNumber: cleanAcc,
        bankCode: selectedBank.code,
      }),
    })
      .then(async (res) => ({ ok: res.ok, data: await res.json().catch(() => ({})) }))
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (ok && data?.ok && data.accountName) {
          lastResolvedKey.current = lookupKey;
          setAccountName(data.accountName);
          setVerifiedName(true);
          setResolveError("");
        } else {
          setVerifiedName(false);
          setResolveError(data?.error || "Could not verify that account number with this bank.");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVerifiedName(false);
          setResolveError("Network issue verifying account. Check connection or enter name manually.");
        }
      })
      .finally(() => {
        if (!cancelled) setResolvingName(false);
      });

    return () => {
      cancelled = true;
    };
  }, [accountNumber, selectedBank?.code, session?.accessToken]);

  const filteredBanks = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    if (!q) return NIGERIAN_BANKS;
    return NIGERIAN_BANKS.filter(
      (b) => b.name.toLowerCase().includes(q) || b.short.toLowerCase().includes(q)
    );
  }, [bankSearch]);

  const popularBanks = useMemo(() => NIGERIAN_BANKS.filter((b) => b.popular), []);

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
      notify(`6-digit login code sent to ${data.maskedEmail || clean}. Check inbox or spam.`);
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const cleanCode = otpCode.replace(/\D/g, "").trim();
    if (cleanCode.length !== 6) {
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
        expiresAt: data.expiresAt,
        email: data.email,
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
      setSession(nextSession);
      notify("Signed in to CrediQ Partner Portal.");
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveBank = async (e) => {
    e.preventDefault();
    if (!activePartner) return;
    const cleanAcc = accountNumber.replace(/\D/g, "");
    if (!selectedBank?.name) {
      notify("Select your bank.", "err");
      return;
    }
    if (!/^\d{10}$/.test(cleanAcc)) {
      notify("Account number must be exactly 10 digits.", "err");
      return;
    }
    if (accountName.trim().length < 3) {
      notify("Wait for account verification or enter your full account name.", "err");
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
          bankName: selectedBank.name,
          accountNumber: cleanAcc,
          accountName: accountName.trim(),
          contactInfo: contactInfo.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save bank details.");
      notify("Bank payout details saved securely.");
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
      notify(`Copied ${label}.`);
    } catch {
      notify(text);
    }
  };

  // Generates a full-HD 1080x1920 CrediQ marketing flyer stamped with THIS partner's own QR code & referral URL
  const handleDownloadCustomFlyer = async () => {
    if (!activePartner || buildingFlyer) return;
    setBuildingFlyer(true);
    try {
      const loadImg = (src) =>
        new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error("Could not load image asset"));
          img.src = src;
        });

      const partnerQrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=2&data=${encodeURIComponent(activePartner.shareUrl)}`;
      const [baseFlyer, qrImg] = await Promise.all([
        loadImg("/assets/partner-flyer-base.png"),
        loadImg(partnerQrSrc),
      ]);

      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext("2d");

      // 1. Draw full-resolution base flyer
      ctx.drawImage(baseFlyer, 0, 0, 1080, 1920);

      // 2. Cleanly replace the default QR code with the partner's own tracked QR
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(104, 1646, 176, 176);
      ctx.drawImage(qrImg, 112, 1654, 160, 160);

      // 3. Replace "crediq.com.ng" line with their tracked partner URL (crediq.com.ng/?ref=CODE)
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(302, 1692, 650, 36);
      ctx.fillStyle = "#0E8A5F";
      const urlText = `crediq.com.ng/?ref=${activePartner.code}`;
      ctx.font = urlText.length > 30 ? "800 23px Onest, Arial, sans-serif" : "800 27px Onest, Arial, sans-serif";
      ctx.textBaseline = "middle";
      ctx.fillText(urlText, 308, 1712);

      // 4. Trigger crisp HD PNG download
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png", 1.0));
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = dlUrl;
      a.download = `CrediQ_Flyer_${activePartner.code}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
      notify("Downloaded your custom HD flyer with your QR code.");
    } catch {
      notify("Could not generate flyer right now. Check your connection and try again.", "err");
    } finally {
      setBuildingFlyer(false);
    }
  };

  // ── RESPONSIVE STYLES (320px small phones -> desktop, zero horizontal overflow) ──
  const S = {
    page: {
      minHeight: "100dvh",
      background: "#FFFCF3",
      color: "#0A2E25",
      fontFamily: "Onest, system-ui, -apple-system, sans-serif",
      paddingBottom: "calc(48px + env(safe-area-inset-bottom, 0px))",
      overflowX: "hidden",
    },
    topbar: {
      position: "sticky",
      top: 0,
      zIndex: 20,
      background: "rgba(255,252,243,0.94)",
      backdropFilter: "blur(10px)",
      borderBottom: "1px solid rgba(6,46,34,0.08)",
      padding: "12px 14px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      flexWrap: "wrap",
    },
    wrap: {
      maxWidth: 1020,
      margin: "0 auto",
      padding: "16px 14px",
      boxSizing: "border-box",
    },
    card: {
      background: "#FFFFFF",
      borderRadius: 20,
      border: "1px solid rgba(6,46,34,0.09)",
      padding: "18px 16px",
      boxShadow: "0 8px 28px rgba(6,46,34,0.04)",
      marginBottom: 16,
      minWidth: 0,
      boxSizing: "border-box",
    },
    forestCard: {
      background: "linear-gradient(135deg, #062E22 0%, #0D4433 100%)",
      color: "#FFFFFF",
      borderRadius: 22,
      padding: "20px 18px",
      boxShadow: "0 16px 40px rgba(6,46,34,0.16)",
      marginBottom: 16,
      boxSizing: "border-box",
    },
    input: {
      width: "100%",
      padding: "13px 14px",
      borderRadius: 14,
      border: "1.5px solid rgba(6,46,34,0.16)",
      fontSize: 16,
      fontFamily: "inherit",
      background: "#FFFCF3",
      color: "#0A2E25",
      boxSizing: "border-box",
    },
    primaryBtn: {
      background: "#062E22",
      color: "#FFFFFF",
      border: "none",
      borderRadius: 14,
      padding: "13px 18px",
      fontSize: 15,
      fontWeight: 700,
      cursor: "pointer",
      fontFamily: "inherit",
    },
    goldBtn: {
      background: "#F5A623",
      color: "#062E22",
      border: "none",
      borderRadius: 14,
      padding: "12px 16px",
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
      borderRadius: 11,
      padding: "8px 12px",
      fontSize: 13,
      fontWeight: 700,
      cursor: "pointer",
      fontFamily: "inherit",
      textDecoration: "none",
    },
    label: {
      display: "block",
      fontSize: 11.5,
      fontWeight: 800,
      color: "#3F5A51",
      marginBottom: 6,
      textTransform: "uppercase",
      letterSpacing: "0.05em",
    },
  };

  const ToastEl = toast ? (
    <div
      style={{
        position: "fixed",
        bottom: 24,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 999,
        background: toast.type === "err" ? "#991B1B" : "#062E22",
        color: "#FFFFFF",
        padding: "12px 18px",
        borderRadius: 99,
        fontSize: 13.5,
        fontWeight: 700,
        boxShadow: "0 14px 36px rgba(0,0,0,0.22)",
        maxWidth: "92vw",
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
        <OfflineBanner />
        {ToastEl}
        <div style={S.topbar}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 21, fontWeight: 900, letterSpacing: "-0.03em", color: "#062E22" }}>
              CrediQ<span style={{ color: "#F5A623" }}>.</span>
            </span>
            <span
              style={{
                background: "rgba(24,169,116,0.12)",
                color: "#0D6E4E",
                fontSize: 11.5,
                fontWeight: 800,
                padding: "4px 9px",
                borderRadius: 99,
              }}
            >
              Partner Portal
            </span>
          </div>
          {onExit && (
            <button type="button" onClick={onExit} style={S.ghostBtn}>
              ← CrediQ
            </button>
          )}
        </div>

        <div style={{ maxWidth: 440, margin: "36px auto", padding: "0 14px", boxSizing: "border-box" }}>
          <div style={S.card}>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: "#18A974", letterSpacing: "0.08em", textTransform: "uppercase" }}>
              CrediQ Partners · Passwordless Sign-In
            </div>
            <h1 style={{ fontSize: "clamp(24px, 6vw, 28px)", fontWeight: 900, margin: "8px 0 8px", letterSpacing: "-0.02em", lineHeight: 1.15 }}>
              Track your students &amp; payouts<span style={{ color: "#F5A623" }}>.</span>
            </h1>
            <p style={{ fontSize: 14, color: "#4B635B", lineHeight: 1.55, marginBottom: 20 }}>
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
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                  style={{
                    ...S.input,
                    marginBottom: 14,
                    fontSize: 26,
                    fontWeight: 900,
                    letterSpacing: "0.3em",
                    textAlign: "center",
                  }}
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={authBusy || otpCode.length !== 6}
                  style={{
                    ...S.primaryBtn,
                    width: "100%",
                    opacity: authBusy || otpCode.length !== 6 ? 0.55 : 1,
                  }}
                >
                  {authBusy ? "Verifying…" : "Verify & Open Dashboard →"}
                </button>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14, gap: 8 }}>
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
                marginTop: 20,
                paddingTop: 14,
                borderTop: "1px solid rgba(6,46,34,0.08)",
                fontSize: 13,
                color: "#526961",
                textAlign: "center",
                lineHeight: 1.5,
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

  const canSaveBank =
    !savingBank &&
    !resolvingName &&
    Boolean(selectedBank?.name) &&
    accountNumber.length === 10 &&
    accountName.trim().length >= 3;

  return (
    <div style={S.page}>
      <OfflineBanner />
      {ToastEl}
      <div style={S.topbar}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <span style={{ fontSize: 21, fontWeight: 900, letterSpacing: "-0.03em", color: "#062E22" }}>
            CrediQ<span style={{ color: "#F5A623" }}>.</span>
          </span>
          <span
            style={{
              background: "rgba(24,169,116,0.12)",
              color: "#0D6E4E",
              fontSize: 11.5,
              fontWeight: 800,
              padding: "4px 9px",
              borderRadius: 99,
              whiteSpace: "nowrap",
            }}
          >
            Partner Portal
          </span>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <button type="button" onClick={loadDashboard} style={S.ghostBtn}>
            {loading ? "…" : "Refresh"}
          </button>
          <button type="button" onClick={signOut} style={S.ghostBtn}>
            Sign out
          </button>
        </div>
      </div>

      <div style={S.wrap}>
        {partners.length > 1 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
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
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 16 }}>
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
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 14 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 11.5, fontWeight: 800, color: "#F5A623", letterSpacing: "0.07em", textTransform: "uppercase" }}>
                      {TYPE_LABELS[activePartner.partnerType] || "Partner"} · {activePartner.commissionRate}% Commission
                    </span>
                    <span
                      style={{
                        background: activePartner.isActive ? "rgba(24,169,116,0.22)" : "rgba(239,68,68,0.25)",
                        color: activePartner.isActive ? "#6EE7B7" : "#FCA5A5",
                        fontSize: 10.5,
                        fontWeight: 800,
                        padding: "3px 8px",
                        borderRadius: 99,
                      }}
                    >
                      {activePartner.isActive ? "ACTIVE" : "PAUSED"}
                    </span>
                  </div>
                  <h1 style={{ fontSize: "clamp(24px, 6vw, 30px)", fontWeight: 900, margin: "6px 0 4px", letterSpacing: "-0.02em" }}>
                    {activePartner.partnerName}
                  </h1>
                  <div style={{ fontSize: 13, color: "rgba(255,255,255,0.75)" }}>
                    Code: <strong style={{ color: "#FFFFFF" }}>{activePartner.code}</strong>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: "rgba(255,255,255,0.72)", fontWeight: 700, textTransform: "uppercase" }}>
                    Pending Payout Balance
                  </div>
                  <div style={{ fontSize: "clamp(28px, 7vw, 34px)", fontWeight: 900, color: "#F5A623", lineHeight: 1.1 }}>
                    <AnimatedCounter value={activePartner.pendingBalanceNgn} prefix="₦" />
                  </div>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.72)", marginTop: 4 }}>
                    Earned {fmtNaira(activePartner.totalEarnedNgn)} · Paid {fmtNaira(activePartner.paidOutNgn)}
                  </div>
                </div>
              </div>

              {/* 2x2 ON SMALL PHONES, 4-UP ON DESKTOP */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))",
                  gap: 10,
                  marginTop: 18,
                }}
              >
                {[
                  { label: "Link Clicks", val: activePartner.clicks, sub: "Unique visits" },
                  { label: "Signups", val: activePartner.signups, sub: "Accounts created" },
                  { label: "Meaningful", val: activePartner.meaningfulLearners, sub: "Studied / Practised" },
                  { label: "Paid", val: activePartner.paidConversions, sub: `${fmtNaira(activePartner.revenueNgn)} gross` },
                ].map((k) => (
                  <div
                    key={k.label}
                    style={{
                      background: "rgba(255,255,255,0.08)",
                      border: "1px solid rgba(255,255,255,0.12)",
                      borderRadius: 14,
                      padding: "12px 14px",
                    }}
                  >
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: "rgba(255,255,255,0.72)", textTransform: "uppercase" }}>
                      {k.label}
                    </div>
                    <div style={{ fontSize: 25, fontWeight: 900, marginTop: 3 }}>
                      <AnimatedCounter value={k.val} />
                    </div>
                    <div style={{ fontSize: 11.5, color: "rgba(255,255,255,0.62)", marginTop: 2 }}>{k.sub}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* SHARE KIT + OPAY/PALMPAY BANK PAYOUT CARD */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 290px), 1fr))", gap: 16 }}>
              {/* OPAY / PALMPAY-STYLE BANK DETAILS CARD */}
              <div style={S.card}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <div style={{ fontSize: 16, fontWeight: 800 }}>Payout Bank Account</div>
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
                <p style={{ fontSize: 13, color: "#526961", marginTop: 0, marginBottom: 16, lineHeight: 1.45 }}>
                  Choose your bank and enter your 10-digit account number — we’ll verify your account name automatically.
                </p>

                <form onSubmit={handleSaveBank}>
                  {/* Bank Selector Trigger (Opens OPay/PalmPay Bottom Sheet) */}
                  <div style={{ marginBottom: 14 }}>
                    <label style={S.label}>Select Bank</label>
                    <button
                      type="button"
                      onClick={() => {
                        setBankSearch("");
                        setBankPickerOpen(true);
                      }}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        padding: "11px 14px",
                        borderRadius: 14,
                        border: "1.5px solid rgba(6,46,34,0.16)",
                        background: "#FFFCF3",
                        color: "#0A2E25",
                        cursor: "pointer",
                        fontFamily: "inherit",
                      }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                        <BankBadge bank={selectedBank} size={34} />
                        <span style={{ fontSize: 15, fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {selectedBank?.name || "Choose Bank"}
                        </span>
                      </span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: "#526961", flexShrink: 0 }}>Change ▾</span>
                    </button>
                  </div>

                  {/* 10-Digit NUBAN Account Number */}
                  <div style={{ marginBottom: 14 }}>
                    <label style={S.label}>Account Number (10 Digits)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      value={accountNumber}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                        setAccountNumber(digits);
                        if (digits.length < 10) {
                          setVerifiedName(false);
                          setResolveError("");
                          lastResolvedKey.current = "";
                        }
                      }}
                      placeholder="0123456789"
                      style={{
                        ...S.input,
                        fontSize: 18,
                        fontWeight: 800,
                        letterSpacing: "0.08em",
                      }}
                    />
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        marginTop: 6,
                        color: accountNumber.length === 10 ? "#0D6E4E" : "#64748B",
                      }}
                    >
                      {accountNumber.length === 10
                        ? resolvingName
                          ? "Verifying account with bank…"
                          : verifiedName
                          ? "✓ 10-digit account verified"
                          : "10/10 digits entered"
                        : `${accountNumber.length}/10 digits entered`}
                    </div>
                  </div>

                  {/* Verified Account Name Banner (PalmPay / OPay style!) */}
                  {resolvingName && (
                    <div
                      style={{
                        marginBottom: 14,
                        padding: "12px 14px",
                        borderRadius: 14,
                        background: "#F4F8F5",
                        border: "1px solid rgba(24,169,116,0.22)",
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        fontSize: 13.5,
                        fontWeight: 700,
                        color: "#0D6E4E",
                      }}
                    >
                      <span className="cq-skeleton" style={{ width: 16, height: 16, borderRadius: "50%" }} />
                      Checking account holder name…
                    </div>
                  )}

                  {!resolvingName && verifiedName && accountName && (
                    <div
                      style={{
                        marginBottom: 14,
                        padding: "13px 14px",
                        borderRadius: 14,
                        background: "#E8F7F0",
                        border: "1.5px solid #18A974",
                        color: "#062E22",
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 800, color: "#0D6E4E", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                        ✓ Verified Account Name
                      </div>
                      <div style={{ fontSize: 16, fontWeight: 900, marginTop: 3 }}>
                        {accountName}
                      </div>
                    </div>
                  )}

                  {!resolvingName && !verifiedName && (
                    <div style={{ marginBottom: 14 }}>
                      {resolveError && (
                        <div
                          style={{
                            marginBottom: 10,
                            padding: "10px 12px",
                            borderRadius: 12,
                            background: "#FEF3D9",
                            color: "#8A5300",
                            fontSize: 12.5,
                            fontWeight: 700,
                          }}
                        >
                          {resolveError}
                        </div>
                      )}
                      <label style={S.label}>Account Name</label>
                      <input
                        type="text"
                        required
                        value={accountName}
                        onChange={(e) => setAccountName(e.target.value)}
                        placeholder="Auto-fills after 10 digits (or type full name)"
                        style={S.input}
                      />
                    </div>
                  )}

                  <div style={{ marginBottom: 16 }}>
                    <label style={S.label}>WhatsApp / Phone Number (Optional)</label>
                    <input
                      type="tel"
                      value={contactInfo}
                      onChange={(e) => setContactInfo(e.target.value)}
                      placeholder="080..."
                      style={S.input}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={!canSaveBank}
                    style={{
                      ...S.primaryBtn,
                      width: "100%",
                      opacity: canSaveBank ? 1 : 0.55,
                    }}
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

              {/* SHARE KIT + QR CODE */}
              <div style={S.card}>
                <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 6 }}>Your Referral Link &amp; QR</div>
                <p style={{ fontSize: 13, color: "#526961", marginTop: 0, marginBottom: 14, lineHeight: 1.45 }}>
                  Share this link in student WhatsApp groups or print the QR code for your classroom noticeboard.
                </p>

                <div
                  style={{
                    background: "#F4F8F5",
                    border: "1px solid rgba(6,46,34,0.12)",
                    borderRadius: 12,
                    padding: "11px 12px",
                    fontSize: 12.5,
                    fontWeight: 700,
                    wordBreak: "break-all",
                    marginBottom: 12,
                  }}
                >
                  {activePartner.shareUrl}
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
                  <button
                    type="button"
                    onClick={() => handleCopy(activePartner.shareUrl, "referral link")}
                    style={{ ...S.primaryBtn, flex: "1 1 120px" }}
                  >
                    Copy Link
                  </button>
                  <a
                    href={waShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ ...S.goldBtn, flex: "1 1 140px" }}
                  >
                    Share on WhatsApp
                  </a>
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    flexWrap: "wrap",
                    background: "#FFFCF3",
                    border: "1px solid rgba(6,46,34,0.09)",
                    borderRadius: 14,
                    padding: 14,
                  }}
                >
                  <img
                    src={qrUrl}
                    alt={`QR code for ${activePartner.code}`}
                    style={{ width: 88, height: 88, borderRadius: 10, background: "#FFF", flexShrink: 0 }}
                  />
                  <div style={{ flex: "1 1 150px", minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 800 }}>Printable Hi-Res QR &amp; Custom Flyer</div>
                    <div style={{ fontSize: 12, color: "#526961", margin: "4px 0 10px", lineHeight: 1.4 }}>
                      Download the full CrediQ poster with <strong>your own QR code</strong> ready for WhatsApp Status or printing.
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        onClick={handleDownloadCustomFlyer}
                        disabled={buildingFlyer}
                        style={{ ...S.goldBtn, padding: "9px 14px", fontSize: 13, opacity: buildingFlyer ? 0.65 : 1 }}
                      >
                        {buildingFlyer ? "Generating HD Flyer…" : "Download Custom Flyer (HD)"}
                      </button>
                      <a
                        href={qrUrl}
                        download={`CrediQ_${activePartner.code}_QR.png`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={S.ghostBtn}
                      >
                        QR Only
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RECENT REFERRED STUDENTS + PAYOUT LEDGER */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 290px), 1fr))", gap: 16 }}>
              <div style={S.card}>
                <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 12 }}>
                  Recent Referred Students ({partnerReferrals.length})
                </div>
                {partnerReferrals.length === 0 ? (
                  <div style={{ fontSize: 13, color: "#64748B", lineHeight: 1.5 }}>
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
                          gap: 8,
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
                  <div style={{ fontSize: 13, color: "#64748B", lineHeight: 1.5 }}>
                    No payouts recorded yet. Once CrediQ sends a transfer, your payout receipt appears here.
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
                          gap: 8,
                          padding: "10px 12px",
                          background: "#F4F8F5",
                          borderRadius: 12,
                          border: "1px solid rgba(6,46,34,0.08)",
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 15, fontWeight: 900, color: "#0D6E4E" }}>
                            {fmtNaira(po.amount_ngn)}
                          </div>
                          <div style={{ fontSize: 12, color: "#526961", wordBreak: "break-word" }}>
                            {po.bank_name ? `${po.bank_name} · ${po.account_number || ""}` : "Bank Transfer"}
                            {po.reference ? ` · Ref: ${po.reference}` : ""}
                          </div>
                        </div>
                        <div style={{ fontSize: 12, color: "#526961", fontWeight: 700, flexShrink: 0 }}>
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

      {/* OPAY / PALMPAY-STYLE SEARCHABLE BANK PICKER BOTTOM SHEET */}
      {bankPickerOpen && (
        <div
          onClick={() => setBankPickerOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 900,
            background: "rgba(6, 33, 27, 0.52)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              sheetTouchY.current = e.touches[0].clientY;
            }}
            onTouchEnd={(e) => {
              if (sheetTouchY.current !== null) {
                const dy = e.changedTouches[0].clientY - sheetTouchY.current;
                if (dy > 75) setBankPickerOpen(false);
                sheetTouchY.current = null;
              }
            }}
            style={{
              width: "100%",
              maxWidth: 480,
              maxHeight: "84dvh",
              background: "#FFFFFF",
              borderRadius: "24px 24px 0 0",
              padding: "10px 16px 24px",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 -16px 48px rgba(6, 33, 27, 0.25)",
              boxSizing: "border-box",
            }}
          >
            <div style={{ width: 40, height: 4, borderRadius: 99, background: "#D4DDD7", margin: "0 auto 12px" }} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ fontSize: 17, fontWeight: 900, color: "#062E22" }}>Select Bank</div>
              <button
                type="button"
                onClick={() => setBankPickerOpen(false)}
                style={{ width: 32, height: 32, borderRadius: "50%", border: "1px solid #E4E8E3", background: "#FFFCF3", color: "#062E22", fontWeight: 800, cursor: "pointer" }}
              >
                ✕
              </button>
            </div>

            <input
              type="search"
              value={bankSearch}
              onChange={(e) => setBankSearch(e.target.value)}
              placeholder="Search bank (OPay, PalmPay, GTBank, Kuda…)"
              style={{ ...S.input, marginBottom: 14, padding: "11px 14px", fontSize: 15 }}
              autoFocus
            />

            <div style={{ overflowY: "auto", flex: 1, paddingRight: 2 }}>
              {!bankSearch.trim() && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: "#64748B", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 10 }}>
                    Popular Banks
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                    {popularBanks.map((b) => {
                      const isSel = selectedBank?.code === b.code;
                      return (
                        <button
                          key={b.code}
                          type="button"
                          onClick={() => {
                            setSelectedBank(b);
                            lastResolvedKey.current = "";
                            setBankPickerOpen(false);
                          }}
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 6,
                            padding: "10px 6px",
                            borderRadius: 14,
                            border: isSel ? "2px solid #062E22" : "1px solid #E4E8E3",
                            background: isSel ? "#F4F8F5" : "#FFFCF3",
                            cursor: "pointer",
                            fontFamily: "inherit",
                          }}
                        >
                          <BankBadge bank={b} size={36} />
                          <span style={{ fontSize: 11.5, fontWeight: 700, color: "#062E22", textAlign: "center", lineHeight: 1.2 }}>
                            {b.name.replace(" MFB", "").replace(" Bank", "")}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div style={{ fontSize: 11, fontWeight: 800, color: "#64748B", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 8 }}>
                {bankSearch.trim() ? "Matching Banks" : "All Nigerian Banks"}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {filteredBanks.map((b) => {
                  const isSel = selectedBank?.code === b.code;
                  return (
                    <button
                      key={b.code}
                      type="button"
                      onClick={() => {
                        setSelectedBank(b);
                        lastResolvedKey.current = "";
                        setBankPickerOpen(false);
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        padding: "10px 12px",
                        borderRadius: 14,
                        border: isSel ? "1.5px solid #062E22" : "1px solid rgba(6,46,34,0.08)",
                        background: isSel ? "#F4F8F5" : "#FFFFFF",
                        cursor: "pointer",
                        fontFamily: "inherit",
                        textAlign: "left",
                      }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                        <BankBadge bank={b} size={34} />
                        <span style={{ fontSize: 14.5, fontWeight: 700, color: "#062E22" }}>{b.name}</span>
                      </span>
                      {isSel && <span style={{ fontSize: 13, fontWeight: 900, color: "#0D6E4E" }}>✓</span>}
                    </button>
                  );
                })}
                {filteredBanks.length === 0 && (
                  <div style={{ padding: "18px 0", textAlign: "center", fontSize: 13, color: "#64748B" }}>
                    No bank matched "{bankSearch}".
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
