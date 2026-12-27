import React, { useEffect, useState, useCallback } from "react";
import supabase from "../config/supabase";
import FounderRetentionSection from "./FounderRetentionSection";

const FOUNDER_EMAIL = "taiwooloyedewrites@gmail.com";

export default function FounderHQScreen({ onExit }) {
  const [session, setSession] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [tab, setTab] = useState("overview"); // overview | users | payments | issues

  // Overview state
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [paystackPing, setPaystackPing] = useState(null);
  const [telegramTest, setTelegramTest] = useState(null);

  // Users + Test Account state
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [userFilter, setUserFilter] = useState("all");
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [showRawStudentJson, setShowRawStudentJson] = useState(false);
  const [loadingStudent, setLoadingStudent] = useState(false);
  const [studentLoadResult, setStudentLoadResult] = useState(null);
  const [grantEmail, setGrantEmail] = useState("");
  const [grantDays, setGrantDays] = useState(31);

  // Test Account Creator form
  const [testName, setTestName] = useState("QA Student");
  const [testEmail, setTestEmail] = useState("");
  const [testPassword, setTestPassword] = useState("CrediqTest2026!");
  const [testTrack, setTestTrack] = useState("JUPEB");
  const [testWithPro, setTestWithPro] = useState(false);
  const [testAccountResult, setTestAccountResult] = useState(null);

  // Payments state
  const [payments, setPayments] = useState([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [verifyRef, setVerifyRef] = useState("");
  const [verifyEmail, setVerifyEmail] = useState("");

  // Anomalies & Push state
  const [anomalies, setAnomalies] = useState([]);
  const [loadingAnomalies, setLoadingAnomalies] = useState(false);
  const [pushTitle, setPushTitle] = useState("Ready when you are.");
  const [pushBody, setPushBody] = useState("Pick up your next topic or try five quick practice questions whenever you have a spare moment.");

  // Partners & Referrals state
  const [partners, setPartners] = useState([]);
  const [partnerSummary, setPartnerSummary] = useState(null);
  const [loadingPartners, setLoadingPartners] = useState(false);
  const [partnerFilter, setPartnerFilter] = useState("all");
  const [newPartnerName, setNewPartnerName] = useState("");
  const [newPartnerType, setNewPartnerType] = useState("tutorial_centre");
  const [newPartnerCode, setNewPartnerCode] = useState("");
  const [newPartnerRate, setNewPartnerRate] = useState("25");
  const [newPartnerEmail, setNewPartnerEmail] = useState("");
  const [newPartnerContact, setNewPartnerContact] = useState("");
  const [newPartnerNotes, setNewPartnerNotes] = useState("");
  const [qrPartner, setQrPartner] = useState(null);
  const [payoutPartner, setPayoutPartner] = useState(null);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutRef, setPayoutRef] = useState("");
  const [pushTestOnly, setPushTestOnly] = useState(true);

  // Security Watchdog state
  const [securityData, setSecurityData] = useState(null);
  const [loadingSecurity, setLoadingSecurity] = useState(false);

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);

  const notify = (msg, kind = "ok") => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 4600);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const s = data?.session || null;
      setSession(s);
      setCheckingAuth(false);
      if (s?.user?.email && s.user.email.toLowerCase() !== FOUNDER_EMAIL) {
        if (onExit) onExit();
      }
    });
  }, [onExit]);

  const apiCall = useCallback(
    async (method, path, body = null) => {
      const token = session?.access_token;
      if (!token) throw new Error("Not signed in");
      const res = await fetch(path, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
      return data;
    },
    [session]
  );

  const loadOverview = useCallback(async () => {
    if (!session?.access_token) return;
    setLoadingOverview(true);
    try {
      const data = await apiCall("GET", "/api/admin?view=overview");
      setOverview(data);
    } catch (e) {
      notify(e.message, "err");
    } finally {
      setLoadingOverview(false);
    }
  }, [session, apiCall]);

  const loadUsers = useCallback(
    async (q = "") => {
      if (!session?.access_token) return;
      setLoadingUsers(true);
      try {
        const data = await apiCall("GET", `/api/admin?view=users&q=${encodeURIComponent(q)}`);
        setUsers(data.users || []);
      } catch (e) {
        notify(e.message, "err");
      } finally {
        setLoadingUsers(false);
      }
    },
    [session, apiCall]
  );

  const loadStudent = async (learnerId) => {
    setLoadingStudent(true);
    setSelectedStudent(null);
    setShowRawStudentJson(false);
    setStudentLoadResult({ status: "loading", learnerId, message: "Requesting student record…" });
    try {
      const token = session?.access_token;
      if (!token) throw new Error("Not signed in. Refresh Founder HQ and sign in again.");
      const path = "/api/admin?view=student&id=" + encodeURIComponent(learnerId);
      const response = await fetch(path, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        cache: "no-store",
      });
      const requestId = response.headers.get("x-vercel-id") || response.headers.get("x-request-id") || null;
      const raw = await response.text();
      let data = {};
      try { data = raw ? JSON.parse(raw) : {}; }
      catch { data = { error: raw || "The server returned an unreadable response." }; }
      if (!response.ok) {
        const error = new Error(data?.error || `Request failed (HTTP ${response.status})`);
        error.status = response.status;
        error.requestId = requestId;
        throw error;
      }
      if (!data?.profile) {
        const error = new Error("The server responded successfully, but no student profile was included.");
        error.status = response.status;
        error.requestId = requestId;
        throw error;
      }
      setSelectedStudent(data);
      setStudentLoadResult({
        status: "success",
        learnerId,
        requestId,
        httpStatus: response.status,
        message: "Student record loaded successfully.",
      });
    } catch (e) {
      const result = {
        status: "error",
        learnerId,
        httpStatus: e.status || null,
        requestId: e.requestId || null,
        message: e.message || "Unable to load this student record.",
      };
      setStudentLoadResult(result);
      notify(result.message, "err");
    } finally {
      setLoadingStudent(false);
    }
  };
  const loadPayments = useCallback(async () => {
    if (!session?.access_token) return;
    setLoadingPayments(true);
    try {
      const data = await apiCall("GET", "/api/admin?view=payments");
      setPayments(data.payments || []);
    } catch (e) {
      notify(e.message, "err");
    } finally {
      setLoadingPayments(false);
    }
  }, [session, apiCall]);

  const loadAnomalies = useCallback(async () => {
    if (!session?.access_token) return;
    setLoadingAnomalies(true);
    try {
      const data = await apiCall("GET", "/api/admin?view=anomalies");
      setAnomalies(data.anomalies || []);
    } catch (e) {
      notify(e.message, "err");
    } finally {
      setLoadingAnomalies(false);
    }
  }, [session, apiCall]);

  const loadPartners = useCallback(async () => {
    if (!session) return;
    setLoadingPartners(true);
    try {
      const data = await apiCall("GET", "/api/admin?view=partners");
      setPartners(data.partners || []);
      setPartnerSummary(data.summary || null);
    } catch (e) {
      notify(e.message, "err");
    } finally {
      setLoadingPartners(false);
    }
  }, [session, apiCall]);

  const loadSecurity = useCallback(async () => {
    if (!session) return;
    setLoadingSecurity(true);
    try {
      const data = await apiCall("GET", "/api/admin?view=security");
      setSecurityData(data);
    } catch (e) {
      notify(e.message, "err");
    } finally {
      setLoadingSecurity(false);
    }
  }, [session, apiCall]);

  useEffect(() => {
    if (!session?.user?.email || session.user.email.toLowerCase() !== FOUNDER_EMAIL) return;
    if (tab === "overview") loadOverview();
    if (tab === "users") loadUsers(userSearch);
    if (tab === "payments") loadPayments();
    if (tab === "issues") loadAnomalies();
    if (tab === "partners") loadPartners();
    if (tab === "security") loadSecurity();
  }, [tab, session, loadOverview, loadUsers, loadPayments, loadAnomalies, loadPartners, loadSecurity]);

  const PARTNER_TYPE_META = {
    tutorial_centre: { label: "Tutorial Centre", defaultRate: "25" },
    school: { label: "School", defaultRate: "25" },
    student_ambassador: { label: "Student Ambassador", defaultRate: "20" },
    creator_community: { label: "Creator / Community", defaultRate: "20" },
    campaign: { label: "Campaign", defaultRate: "0" },
  };

  const handlePartnerTypeChange = (nextType) => {
    setNewPartnerType(nextType);
    const meta = PARTNER_TYPE_META[nextType];
    if (meta) setNewPartnerRate(meta.defaultRate);
  };

  const handleCreatePartner = async (e) => {
    e.preventDefault();
    if (!newPartnerName.trim()) {
      notify("Enter a partner or campaign name", "err");
      return;
    }
    setBusy(true);
    try {
      await apiCall("POST", "/api/admin", {
        action: "create_partner",
        partnerName: newPartnerName.trim(),
        partnerType: newPartnerType,
        code: newPartnerCode.trim() || newPartnerName.trim(),
        commissionRate: Number(newPartnerRate) || 0,
        partnerEmail: newPartnerEmail.trim().toLowerCase(),
        contactInfo: newPartnerContact.trim(),
        notes: newPartnerNotes.trim(),
      });
      notify(`Created partner "${newPartnerName.trim()}"!`);
      setNewPartnerName("");
      setNewPartnerCode("");
      setNewPartnerEmail("");
      setNewPartnerContact("");
      setNewPartnerNotes("");
      loadPartners();
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const handleSetPartnerEmail = async (partner) => {
    const entered = window.prompt(
      `Enter portal login email for ${partner.partnerName} (used for 6-digit OTP sign-in at /partner):`,
      partner.partnerEmail || ""
    );
    if (entered === null) return;
    setBusy(true);
    try {
      await apiCall("POST", "/api/admin", {
        action: "update_partner",
        id: partner.id,
        partnerEmail: entered.trim().toLowerCase(),
      });
      notify(`Updated portal email for ${partner.partnerName}!`);
      loadPartners();
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const handleRecordPayout = async (e) => {
    e.preventDefault();
    if (!payoutPartner) return;
    const amt = Number(payoutAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify("Enter a valid payout amount in Naira.", "err");
      return;
    }
    setBusy(true);
    try {
      await apiCall("POST", "/api/admin", {
        action: "record_payout",
        referralId: payoutPartner.id,
        amountNgn: amt,
        reference: payoutRef.trim(),
      });
      notify(`Recorded ₦${amt.toLocaleString()} payout for ${payoutPartner.partnerName}!`);
      setPayoutPartner(null);
      setPayoutAmount("");
      setPayoutRef("");
      loadPartners();
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePartner = async (partner) => {
    if (!window.confirm(`Delete partner "${partner.partnerName}" (${partner.code})? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await apiCall("POST", "/api/admin", { action: "delete_partner", id: partner.id });
      notify(`Deleted partner ${partner.code}`);
      loadPartners();
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePartnerActive = async (partner) => {
    setBusy(true);
    try {
      await apiCall("POST", "/api/admin", {
        action: "update_partner",
        id: partner.id,
        isActive: !partner.isActive,
      });
      notify(`${partner.partnerName} ${partner.isActive ? "paused" : "activated"}`);
      loadPartners();
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPartnerLink = async (url, label) => {
    try {
      await navigator.clipboard.writeText(url);
      notify(`Copied link for ${label}!`);
    } catch {
      notify(url);
    }
  };

  const handleTestPaystack = async () => {
    setBusy(true);
    try {
      const res = await apiCall("POST", "/api/admin", { action: "test_paystack_live" });
      setPaystackPing(res);
      notify(
        res.ok
          ? `Paystack ${res.mode} connected! (${res.message})`
          : `Paystack error: ${res.message || res.error}`,
        res.ok ? "ok" : "err"
      );
    } catch (e) {
      notify(e.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const handleTestTelegram = async () => {
    setBusy(true);
    setTelegramTest(null);
    try {
      const { data, error } = await supabase.functions.invoke("app-monitor", {
        body: { action: "test_telegram_alert" },
        headers: { Authorization: `Bearer ${session?.access_token || ""}` },
      });
      if (error) throw new Error(error.message || "Telegram test request failed");
      if (!data?.ok) throw new Error(data?.error || "Telegram test message was not delivered");
      setTelegramTest(data);
      notify("Telegram test alert delivered successfully.", "ok");
    } catch (e) {
      setTelegramTest({ ok: false, error: e.message });
      notify(e.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const handleGrantPremium = async ({ learnerId, email, days }) => {
    setBusy(true);
    try {
      await apiCall("POST", "/api/admin", {
        action: "grant_premium",
        learnerId,
        email,
        days: Number(days),
      });
      notify(`CrediQ Pass granted (${Number(days) > 0 ? `${days} days` : "Lifetime"})!`);
      setGrantEmail("");
      loadUsers(userSearch);
      loadOverview();
    } catch (e) {
      notify(e.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const handleRevokePremium = async (learnerId) => {
    setBusy(true);
    try {
      await apiCall("POST", "/api/admin", { action: "revoke_premium", learnerId });
      notify("Premium pass revoked.");
      loadUsers(userSearch);
      loadOverview();
    } catch (e) {
      notify(e.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTestAccount = async (learnerId, currentVal) => {
    setBusy(true);
    try {
      await apiCall("POST", "/api/admin", {
        action: "toggle_test_account",
        learnerId,
        isTestAccount: !currentVal,
      });
      setUsers((prev) =>
        prev.map((u) => (u.id === learnerId ? { ...u, is_test_account: !currentVal } : u))
      );
      notify(!currentVal ? "Marked as Test Account." : "Removed Test Account tag.");
    } catch (e) {
      notify(e.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTestAccount = async (e) => {
    e?.preventDefault?.();
    setTestAccountResult(null);
    if (!testEmail.trim() || !testPassword.trim()) {
      const message = "Enter an email address and a password of at least 6 characters.";
      setTestAccountResult({ ok: false, message });
      notify(message, "err");
      return;
    }
    setBusy(true);
    notify("Creating test account…", "info");
    try {
      const res = await apiCall("POST", "/api/admin", {
        action: "create_test_account",
        displayName: testName.trim() || "QA Student",
        email: testEmail.trim(),
        password: testPassword.trim(),
        examTrack: testTrack,
        withPremium: testWithPro,
        days: 31,
      });
      const message = `Test account created: ${res.email}. It is ready to sign in.`;
      setTestAccountResult({ ok: true, message, email: res.email, id: res.id });
      notify(message);
      setTestEmail("");
      loadUsers(userSearch);
      loadOverview();
    } catch (err) {
      setTestAccountResult({ ok: false, message: err.message || "Could not create test account." });
      notify(err.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyRef = async (e) => {
    e.preventDefault();
    if (!verifyRef.trim()) return;
    setBusy(true);
    try {
      const res = await apiCall("POST", "/api/admin", {
        action: "verify_paystack_ref",
        reference: verifyRef.trim(),
        email: verifyEmail.trim() || undefined,
      });
      notify(`Verified ₦${res.amountNgn} & unlocked ${res.email}!`);
      setVerifyRef("");
      setVerifyEmail("");
      loadPayments();
      loadOverview();
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const handleResolveAnomaly = async (id) => {
    setBusy(true);
    try {
      await apiCall("POST", "/api/admin", { action: "resolve_anomaly", id });
      setAnomalies((prev) => prev.map((a) => (a.id === id ? { ...a, status: "resolved" } : a)));
      notify("Anomaly marked resolved.");
    } catch (e) {
      notify(e.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const handleBroadcastPush = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiCall("POST", "/api/admin", {
        action: "broadcast_push",
        title: pushTitle.trim(),
        body: pushBody.trim(),
        testOnly: pushTestOnly,
      });
      notify(`Push sent to ${res.sent}/${res.total} device(s) (${res.failed} failed).`);
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setBusy(false);
    }
  };

  if (checkingAuth) {
    return (
      <div style={S.page}>
        <div style={S.centerBox}>Verifying Founder credentials…</div>
      </div>
    );
  }

  const isFounder = session?.user?.email?.toLowerCase() === FOUNDER_EMAIL;
  if (!isFounder) {
    return (
      <div style={S.page}>
        <div style={{ ...S.card, maxWidth: 420, margin: "80px auto", textAlign: "center" }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, color: "#1B9E5A", letterSpacing: "0.1em" }}>
            CREDIQ FOUNDER HQ
          </div>
          <h2 style={{ margin: "8px 0 10px", fontSize: 22, color: "#0B4644" }}>
            Restricted Access
          </h2>
          <p style={{ fontSize: 14, color: "#56645E", lineHeight: 1.5, marginBottom: 18 }}>
            Sign in with your verified founder account inside CrediQ first, then open this private URL.
          </p>
          <button type="button" onClick={onExit} style={S.primaryBtn}>
            Return to CrediQ
          </button>
        </div>
      </div>
    );
  }

  const stats = overview?.stats || {};
  const health = overview?.health || {};

  return (
    <div style={S.page}>
      <div style={S.wrap}>
        {/* Top Brand Bar */}
        <header style={S.header}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <img
              src="/assets/brand/crediq-wordmark-400.png"
              alt="CrediQ."
              style={{ height: 32, width: "auto", display: "block" }}
            />
            <span style={S.hqPill}>FOUNDER HQ</span>
          </div>
          <button type="button" onClick={onExit} style={S.ghostBtn}>
            ← Student App
          </button>
        </header>

        {/* Executive Hero Pulse Card (Signature CrediQ Deep Teal + Gold DNA!) */}
        <section style={S.heroCard}>
          <div style={S.heroGlow} />
          <div style={{ position: "relative", zIndex: 2 }}>
            <div style={S.heroEyebrow}>
              <span>LIVE COMMAND CENTER</span>
              <span style={{ opacity: 0.7 }}>· {session.user.email}</span>
            </div>
            <div style={S.heroMetrics}>
              <div>
                <div style={S.heroMetricVal}>
                  ₦{Number(stats.totalRevenueNgn || 0).toLocaleString()}
                </div>
                <div style={S.heroMetricLabel}>Verified Revenue</div>
              </div>
              <div style={S.heroDivider} />
              <div>
                <div style={{ ...S.heroMetricVal, color: "#FFFDF8" }}>
                  {stats.activePremiumCount ?? "—"}
                </div>
                <div style={S.heroMetricLabel}>Active Passes</div>
              </div>
              <div style={S.heroDivider} />
              <div>
                <div style={{ ...S.heroMetricVal, color: "#FFFDF8" }}>
                  {stats.totalStudents ?? "—"}
                </div>
                <div style={S.heroMetricLabel}>Total Students</div>
              </div>
            </div>
          </div>
        </section>

        {toast && (
          <div
            style={{
              padding: "12px 16px",
              borderRadius: 14,
              marginBottom: 14,
              fontWeight: 700,
              fontSize: 13.5,
              background: toast.kind === "err" ? "#FEE2E2" : "#E6F4EC",
              color: toast.kind === "err" ? "#991B1B" : "#0B4644",
              border: `1px solid ${toast.kind === "err" ? "#FCA5A5" : "#B7E1C8"}`,
            }}
          >
            {toast.msg}
          </div>
        )}

        {/* Segmented Pill Navigation */}
        <div style={S.tabRow}>
          {[
            { id: "overview", label: "Pulse & Health" },
            { id: "retention", label: "Retention & Engagement" },
            { id: "users", label: "Students & QA" },
            { id: "payments", label: "Payments" },
            { id: "partners", label: "Partners & Referrals" },
            { id: "security", label: "Security" },
            { id: "issues", label: "Issues & Push" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              style={{
                ...S.tabBtn,
                background: tab === t.id ? "#0B4644" : "#FFFFFF",
                color: tab === t.id ? "#FFFDF8" : "#0B4644",
                borderColor: tab === t.id ? "#0B4644" : "#D5E0D7",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ── TAB 1: PULSE & SYSTEM HEALTH ────────────────────────────────── */}
        {tab === "overview" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={S.kpiGrid}>
              <KpiCard label="Study Sessions" value={stats.totalSessions ?? "—"} />
              <KpiCard label="Question Bank" value={Number(stats.totalQuestions || 0).toLocaleString()} />
              <KpiCard label="Push Devices" value={stats.activePushDevices ?? "—"} />
              <KpiCard label="Cached Notes / AI" value={`${stats.cachedNotes ?? 0} / ${stats.cachedAiExplanations ?? 0}`} />
              <KpiCard label="Payments Count" value={stats.totalPaymentsCount ?? 0} />
              <KpiCard label="Open Anomalies" value={stats.openAnomalies ?? "—"} warn={(stats.openAnomalies || 0) > 0} />
            </div>

            <div style={S.card}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
                <div>
                  <div style={S.cardTitle}>Live Backend &amp; Payment Diagnostics</div>
                  <div style={S.cardSub}>Real-time check of Vercel secrets, AI fallback keys &amp; Paystack mode</div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" onClick={loadOverview} disabled={loadingOverview} style={S.ghostBtn}>
                    {loadingOverview ? "Refreshing…" : "Refresh"}
                  </button>
                  <button type="button" onClick={handleTestPaystack} disabled={busy} style={S.goldBtn}>
                    {busy ? "Testing…" : "Ping Paystack Live →"}
                  </button>
                  <button type="button" onClick={handleTestTelegram} disabled={busy} style={S.ghostBtn}>
                    {busy ? "Testing…" : "Test Telegram Alert"}
                  </button>
                </div>
              </div>

              <div style={S.healthGrid}>
                <HealthPill label="Paystack Key" ok={health.paystackSecretKey} detail={health.paystackMode || "—"} />
                <HealthPill label="Monetization" ok={!health.freeLaunchMode} detail={health.freeLaunchMode ? "FREE MODE" : "PAID LIVE"} />
                <HealthPill label="Supabase Admin" ok={health.supabaseServiceRole} detail={health.supabaseServiceRole ? "Connected" : "Missing"} />
                <HealthPill label="Groq AI (120B/70B)" ok={health.groqAi} detail={health.groqAi ? "Ready" : "Missing"} />
                <HealthPill label="Gemini 2.5 AI" ok={health.geminiAi} detail={health.geminiAi ? "Ready" : "Missing"} />
                <HealthPill label="Web Push VAPID" ok={health.vapidPush} detail={health.vapidPush ? "Ready" : "Missing"} />
              </div>

              {paystackPing && (
                <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: "#F4F6F3", fontSize: 13, color: "#0B4644", border: "1px solid #D5E0D7" }}>
                  <strong>Paystack Ping ({paystackPing.mode}):</strong>{" "}
                  {paystackPing.ok ? "Connected & responding cleanly" : paystackPing.error || paystackPing.message} · Recent transactions visible: {paystackPing.recentCount}
                </div>
              )}
              {telegramTest && (
                <div style={{ marginTop: 10, padding: 12, borderRadius: 12, background: telegramTest.ok ? "#E6F4EC" : "#FEF2F2", fontSize: 13, color: "#0B4644", border: `1px solid ${telegramTest.ok ? "#B7E1C8" : "#FECACA"}` }}>
                  <strong>Telegram test:</strong> {telegramTest.ok ? "Message delivered to your configured Telegram chat." : telegramTest.error || "Delivery failed."}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── TAB 1B: STUDENT RETENTION & ENGAGEMENT ──────────────────────── */}
        {tab === "retention" && (
          <FounderRetentionSection
            apiCall={apiCall}
            onSelectStudent={loadStudent}
            loadingStudent={loadingStudent}
          />
        )}

        {/* ── TAB 2: STUDENTS, PREMIUM GRANTS & TEST ACCOUNTS ─────────────── */}
        {tab === "users" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Quick Grant Pass */}
            <div style={S.card}>
              <div style={S.cardTitle}>Grant CrediQ Pass (Bank Transfer / Giveaway / VIP)</div>
              <div style={S.cardSub}>Instantly unlock any registered student by email — no Paystack charge needed.</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                <input
                  value={grantEmail}
                  onChange={(e) => setGrantEmail(e.target.value)}
                  placeholder="Student email (e.g. scholar@gmail.com)"
                  style={{ ...S.input, flex: "1 1 220px" }}
                />
                <select
                  value={grantDays}
                  onChange={(e) => setGrantDays(Number(e.target.value))}
                  style={{ ...S.input, width: 155 }}
                >
                  <option value={31}>31 Days (1 Mo)</option>
                  <option value={90}>90 Days (3 Mo)</option>
                  <option value={365}>365 Days (1 Yr)</option>
                  <option value={0}>Lifetime</option>
                </select>
                <button
                  type="button"
                  disabled={busy || !grantEmail.trim()}
                  onClick={() => handleGrantPremium({ email: grantEmail.trim(), days: grantDays })}
                  style={S.goldBtn}
                >
                  Grant Pass
                </button>
              </div>
            </div>

            {/* Create Ready-to-Login Test Account */}
            <div style={S.card}>
              <div style={S.cardTitle}>Create Instant Test Account (QA Sandbox)</div>
              <div style={S.cardSub}>
                Spins up a pre-confirmed Supabase account tagged as <code>TEST</code> so you can QA Free vs Pro, JAMB vs JUPEB without polluting real metrics.
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8, marginTop: 12 }}>
                <input
                  value={testName}
                  onChange={(e) => setTestName(e.target.value)}
                  placeholder="Display name"
                  style={S.input}
                />
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="test1@crediq.test"
                  style={S.input}
                />
                <input
                  type="password"
                  value={testPassword}
                  onChange={(e) => setTestPassword(e.target.value)}
                  placeholder="Password (6+ chars)"
                  style={S.input}
                />
                <select
                  value={testTrack}
                  onChange={(e) => setTestTrack(e.target.value)}
                  style={S.input}
                >
                  <option value="JUPEB">JUPEB Track</option>
                  <option value="JAMB">JAMB Track</option>
                  <option value="BOTH">Dual (JAMB + JUPEB)</option>
                </select>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, fontWeight: 700, color: "#0B4644" }}>
                  <input
                    type="checkbox"
                    checked={testWithPro}
                    onChange={(e) => setTestWithPro(e.target.checked)}
                  />
                  Start this test account with active CrediQ Pass (Pro)
                </label>
                <button type="button" disabled={busy} onClick={() => handleCreateTestAccount()} style={S.primaryBtn}>
                  {busy ? "Creating account…" : "+ Create Test Account"}
                </button>
              </div>
            {testAccountResult && (
              <div role="status" style={{ marginTop: 12, padding: 12, borderRadius: 12, background: testAccountResult.ok ? "#E6F4EC" : "#FEF2F2", color: testAccountResult.ok ? "#0B4644" : "#991B1B", border: `1px solid ${testAccountResult.ok ? "#B7E1C8" : "#FECACA"}`, fontSize: 13, fontWeight: 700 }}>
                {testAccountResult.message}
              </div>
            )}
            </div>

            {/* Student Directory */}
            <div style={S.card}>
              <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
                <input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") loadUsers(userSearch); }}
                  placeholder="Search students by name or email…"
                  style={{ ...S.input, flex: "1 1 200px", minWidth: 0 }}
                />
                <button type="button" onClick={() => loadUsers(userSearch)} style={S.primaryBtn}>
                  {loadingUsers ? "…" : "Search"}
                </button>
              </div>

              {/* Category Filter Pills */}
              {(() => {
                const counts = {
                  all: users.length,
                  jamb: users.filter((u) => (u.examTracks || []).includes("JAMB")).length,
                  jupeb: users.filter((u) => (u.examTracks || []).includes("JUPEB")).length,
                  both: users.filter((u) => (u.examTracks || []).length >= 2).length,
                  pro: users.filter((u) => Boolean(u.activePass)).length,
                  active: users.filter((u) => (u.sessionsCount || 0) > 0).length,
                  inactive: users.filter((u) => (u.sessionsCount || 0) === 0).length,
                  referred: users.filter((u) => Boolean(u.referred_by)).length,
                  test: users.filter((u) => Boolean(u.is_test_account)).length,
                };
                const pills = [
                  { id: "all", label: `All (${counts.all})` },
                  { id: "jamb", label: `JAMB (${counts.jamb})` },
                  { id: "jupeb", label: `JUPEB (${counts.jupeb})` },
                  { id: "both", label: `Dual Track (${counts.both})` },
                  { id: "pro", label: `PRO (${counts.pro})` },
                  { id: "active", label: `Active (${counts.active})` },
                  { id: "inactive", label: `0 Sessions (${counts.inactive})` },
                  { id: "referred", label: `Referred (${counts.referred})` },
                  { id: "test", label: `Test (${counts.test})` },
                ];
                return (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
                    {pills.map((p) => {
                      const active = userFilter === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setUserFilter(p.id)}
                          style={{
                            padding: "6px 11px",
                            borderRadius: 999,
                            border: `1.5px solid ${active ? "#0B4644" : "#D5E0D7"}`,
                            background: active ? "#0B4644" : "#F9FAF8",
                            color: active ? "#FFFDF8" : "#0B4644",
                            fontSize: 12,
                            fontWeight: 800,
                            cursor: "pointer",
                          }}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                );
              })()}

              {studentLoadResult && (
                <div role="status" aria-live="polite" style={{
                  marginBottom: 14, padding: 14, borderRadius: 12,
                  background: studentLoadResult.status === "error" ? "#FEF2F2" : studentLoadResult.status === "success" ? "#E6F4EC" : "#F4F6F3",
                  border: `1px solid ${studentLoadResult.status === "error" ? "#FECACA" : studentLoadResult.status === "success" ? "#B7E1C8" : "#D5E0D7"}`,
                  color: studentLoadResult.status === "error" ? "#991B1B" : "#0B4644", fontSize: 13,
                }}>
                  <div style={{ fontWeight: 800, marginBottom: 4 }}>
                    {studentLoadResult.status === "loading" ? "Loading student data…" : studentLoadResult.status === "success" ? "Student data loaded" : "Could not load student data"}
                  </div>
                  <div>{studentLoadResult.message}</div>
                  {studentLoadResult.httpStatus && <div style={{ marginTop: 4 }}>HTTP status: {studentLoadResult.httpStatus}</div>}
                  {studentLoadResult.requestId && <div style={{ marginTop: 4, overflowWrap: "anywhere" }}>Vercel request ID: {studentLoadResult.requestId}</div>}
                  {studentLoadResult.status === "error" && !studentLoadResult.requestId && (
                    <div style={{ marginTop: 4 }}>No response ID was received; this may be a browser/network-level failure.</div>
                  )}
                </div>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {(() => {
                  const filteredUsers = users.filter((u) => {
                    const tracks = u.examTracks || [];
                    if (userFilter === "jamb") return tracks.includes("JAMB");
                    if (userFilter === "jupeb") return tracks.includes("JUPEB");
                    if (userFilter === "both") return tracks.length >= 2;
                    if (userFilter === "pro") return Boolean(u.activePass);
                    if (userFilter === "active") return (u.sessionsCount || 0) > 0;
                    if (userFilter === "inactive") return (u.sessionsCount || 0) === 0;
                    if (userFilter === "referred") return Boolean(u.referred_by);
                    if (userFilter === "test") return Boolean(u.is_test_account);
                    return true;
                  });
                  if (!loadingUsers && filteredUsers.length === 0) {
                    return (
                      <div style={{ textAlign: "center", color: "#56645E", padding: 20 }}>
                        No students match this filter.
                      </div>
                    );
                  }
                  return filteredUsers.map((u) => {
                    const tracks = u.examTracks || [];
                    const subjectList = Array.isArray(u.subjects)
                      ? u.subjects
                      : u.subjects && typeof u.subjects === "object"
                      ? [...(u.subjects.JAMB || []), ...(u.subjects.JUPEB || [])]
                      : [];
                    const uniqSubjects = Array.from(new Set(subjectList)).filter(Boolean);
                    return (
                      <div key={u.id} style={S.studentCard}>
                        {/* Top Header Row: Name + Exam & Plan Badges */}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, flexWrap: "wrap" }}>
                          <div style={{ fontWeight: 850, color: "#0B4644", fontSize: 15.5, lineHeight: 1.25, overflowWrap: "anywhere" }}>
                            {u.display_name || "Unnamed Scholar"}
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
                            {tracks.length > 0 ? (
                              tracks.map((tr) => (
                                <span
                                  key={tr}
                                  style={tr === "JUPEB" ? S.badgeTrackJupeb : S.badgeTrackJamb}
                                >
                                  {tr}
                                </span>
                              ))
                            ) : (
                              <span style={S.badgeNeutral}>No Track</span>
                            )}
                            {u.activePass && (
                              <span style={S.badgeGold}>
                                PRO · {u.activePass.expires_at ? new Date(u.activePass.expires_at).toLocaleDateString() : "Lifetime"}
                              </span>
                            )}
                            {u.is_test_account && <span style={S.badgeTest}>TEST</span>}
                          </div>
                        </div>

                        {/* Email & Core Identity (Full Width, Never Squished) */}
                        <div style={{ fontSize: 13, color: "#334740", overflowWrap: "anywhere", lineHeight: 1.4 }}>
                          {u.email || "No email"}
                          {u.learner_group ? ` · ${u.learner_group}` : ""}
                          {u.course ? ` · ${u.course}` : ""}
                          {u.target_university ? ` · ${u.target_university}` : ""}
                        </div>

                        {/* Activity & Category Metadata Chips */}
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", fontSize: 11.5, color: "#56645E", fontWeight: 700 }}>
                          <span style={S.metaChip}>
                            {u.sessionsCount || 0} completed session{u.sessionsCount === 1 ? "" : "s"}
                          </span>
                          <span style={S.metaChip}>
                            Joined {u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}
                          </span>
                          {u.lastActiveAt && (
                            <span style={{ ...S.metaChip, background: "#E6F4EC", color: "#0B4644" }}>
                              Active {new Date(u.lastActiveAt).toLocaleDateString()}
                            </span>
                          )}
                          {u.referred_by && (
                            <span style={{ ...S.metaChip, background: "#FEF3D9", color: "#8A5300" }}>
                              Ref: {u.referred_by}
                            </span>
                          )}
                          {u.legacy_firebase_uid && (
                            <span style={S.metaChip}>Legacy</span>
                          )}
                        </div>

                        {uniqSubjects.length > 0 && (
                          <div style={{ fontSize: 12, color: "#64748B", lineHeight: 1.4 }}>
                            <strong>Subjects:</strong> {uniqSubjects.join(", ")}
                          </div>
                        )}

                        {/* Action Bar */}
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 6, borderTop: "1px solid #EDF0EB" }}>
                          <button type="button" disabled={loadingStudent} onClick={() => loadStudent(u.id)} style={S.smallPrimaryBtn}>
                            {loadingStudent ? "Loading…" : "View Data"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleTestAccount(u.id, u.is_test_account)}
                            style={S.smallGhostBtn}
                          >
                            {u.is_test_account ? "Unmark Test" : "Mark Test"}
                          </button>
                          {!u.activePass ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleGrantPremium({ learnerId: u.id, days: 31 })}
                              style={S.smallGreenBtn}
                            >
                              +31d Pass
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRevokePremium(u.id)}
                              style={S.smallDangerBtn}
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>

            </div>
          </div>
        )}

        {/* ── TAB 3: PAYMENTS & REFERENCE RECOVERY ────────────────────────── */}
        {tab === "payments" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <form onSubmit={handleVerifyRef} style={S.card}>
              <div style={S.cardTitle}>1-Tap Paystack Reference Recovery</div>
              <div style={S.cardSub}>
                If a student paid on Paystack and closed the tab before activation, paste their reference here to verify live &amp; unlock them immediately.
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                <input
                  value={verifyRef}
                  onChange={(e) => setVerifyRef(e.target.value)}
                  placeholder="Paystack reference (e.g. crediq_...)"
                  style={{ ...S.input, flex: "1 1 220px" }}
                />
                <input
                  value={verifyEmail}
                  onChange={(e) => setVerifyEmail(e.target.value)}
                  placeholder="Student email (optional)"
                  style={{ ...S.input, flex: "1 1 180px" }}
                />
                <button type="submit" disabled={busy || !verifyRef.trim()} style={S.goldBtn}>
                  Verify &amp; Unlock →
                </button>
              </div>
            </form>

            <div style={S.card}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div style={S.cardTitle}>Recent Transactions ({payments.length})</div>
                <button type="button" onClick={loadPayments} style={S.ghostBtn}>
                  {loadingPayments ? "…" : "Refresh"}
                </button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {payments.map((tx) => (
                  <div key={tx.id} style={S.rowCard}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 800, color: "#0B4644", fontSize: 15 }}>
                        ₦{Number(tx.amount || 0).toLocaleString()} · {tx.learnerName}
                      </div>
                      <div style={{ fontSize: 12.5, color: "#56645E" }}>
                        {tx.learnerEmail} · Ref: <code>{tx.provider_transaction_id}</code>
                      </div>
                    </div>
                    <span style={S.badgeGreen}>{tx.status || "verified"}</span>
                  </div>
                ))}
                {!loadingPayments && payments.length === 0 && (
                  <div style={{ textAlign: "center", color: "#56645E", padding: 20 }}>
                    No Paystack transactions recorded yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 4: PARTNERS & REFERRALS ─────────────────────────────────── */}
        {tab === "partners" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={S.kpiGrid}>
              <KpiCard label="Partners / Codes" value={partnerSummary?.totalPartners ?? partners.length} />
              <KpiCard label="Link Clicks" value={partnerSummary?.totalClicks ?? 0} />
              <KpiCard label="Referred Signups" value={partnerSummary?.totalSignups ?? 0} />
              <KpiCard label="Meaningful Learners" value={partnerSummary?.totalMeaningful ?? 0} />
              <KpiCard label="Paid Conversions" value={partnerSummary?.totalPaid ?? 0} />
              <KpiCard
                label="Est. Payouts"
                value={`₦${Number(partnerSummary?.totalPayoutNgn || 0).toLocaleString()}`}
              />
            </div>

            {/* Create Partner / Campaign Form */}
            <form onSubmit={handleCreatePartner} style={S.card}>
              <div style={S.cardTitle}>Create Tracked Partner or Referral Code</div>
              <div style={S.cardSub}>
                Generates a tracked link (<code>https://crediq.com.ng/?ref=CODE</code>) + QR code with real funnel attribution (Clicks → Signups → Meaningful Learners → Paid).
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10, marginTop: 12 }}>
                <input
                  value={newPartnerName}
                  onChange={(e) => setNewPartnerName(e.target.value)}
                  placeholder="Partner name (e.g. Apex Tutorial Lagos)"
                  style={S.input}
                />
                <select
                  value={newPartnerType}
                  onChange={(e) => handlePartnerTypeChange(e.target.value)}
                  style={S.input}
                >
                  <option value="tutorial_centre">Tutorial Centre (default 25%)</option>
                  <option value="school">School (default 25%)</option>
                  <option value="student_ambassador">Student Ambassador (default 20%)</option>
                  <option value="creator_community">Creator / Community (default 20%)</option>
                  <option value="campaign">Admin / Campaign (default 0%)</option>
                </select>
                <input
                  value={newPartnerCode}
                  onChange={(e) => setNewPartnerCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
                  placeholder="Custom code (optional, e.g. APEX_LAGOS)"
                  style={S.input}
                />
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={newPartnerRate}
                  onChange={(e) => setNewPartnerRate(e.target.value)}
                  placeholder="Commission %"
                  style={S.input}
                />
                <input
                  type="email"
                  value={newPartnerEmail}
                  onChange={(e) => setNewPartnerEmail(e.target.value)}
                  placeholder="Partner email (for /partner OTP login)"
                  style={S.input}
                />
                <input
                  value={newPartnerContact}
                  onChange={(e) => setNewPartnerContact(e.target.value)}
                  placeholder="WhatsApp / phone / @handle"
                  style={S.input}
                />
                <input
                  value={newPartnerNotes}
                  onChange={(e) => setNewPartnerNotes(e.target.value)}
                  placeholder="Notes (optional)"
                  style={S.input}
                />
              </div>
              <div style={{ marginTop: 12, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <button type="submit" disabled={busy} style={S.goldBtn}>
                  Create Partner Link & QR
                </button>
                <button type="button" onClick={loadPartners} style={S.ghostBtn}>
                  {loadingPartners ? "Refreshing…" : "Refresh Funnel"}
                </button>
              </div>
            </form>

            {/* Partner Directory & Real Funnel Table */}
            <div style={S.card}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
                <div style={S.cardTitle}>Partner & Campaign Funnel ({partners.length})</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {[
                    { id: "all", label: "All" },
                    { id: "tutorial_centre", label: "Tutorial Centres" },
                    { id: "school", label: "Schools" },
                    { id: "student_ambassador", label: "Ambassadors" },
                    { id: "creator_community", label: "Creators" },
                    { id: "campaign", label: "Campaigns" },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPartnerFilter(f.id)}
                      style={{
                        padding: "6px 12px",
                        borderRadius: 99,
                        border: "1px solid #D5E0D7",
                        background: partnerFilter === f.id ? "#0B4644" : "#FFFFFF",
                        color: partnerFilter === f.id ? "#FFFFFF" : "#0B4644",
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {partners.filter((p) => partnerFilter === "all" || p.partnerType === partnerFilter).length === 0 ? (
                <div style={{ padding: "18px 0", color: "#56645E", fontSize: 13.5 }}>
                  No partner codes in this category yet. Create your first tracked code above!
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {partners
                    .filter((p) => partnerFilter === "all" || p.partnerType === partnerFilter)
                    .map((p) => {
                      const typeMeta = PARTNER_TYPE_META[p.partnerType] || { label: p.partnerType };
                      const waText = encodeURIComponent(
                        `Hi! Welcome to CrediQ Partners for ${p.partnerName} (${p.commissionRate}% commission).\n\nYour tracked student link: ${p.shareUrl}\n\nOpen your Partner Portal anytime at https://crediq.com.ng/partner (sign in with ${p.partnerEmail || "your registered email"} via 6-digit OTP) to download your custom HD QR flyer, track students live, and add your bank account.\n\nPayouts run every Friday (₦5,000 minimum or 3 paid students). Please review the Partner Rules inside your portal.`
                      );
                      return (
                        <div key={p.id} style={{ ...S.rowCard, flexDirection: "column", alignItems: "stretch", gap: 10 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                <span style={{ fontWeight: 800, color: "#0B4644", fontSize: 15 }}>
                                  {p.partnerName}
                                </span>
                                <span style={{ fontSize: 11, fontWeight: 800, padding: "3px 9px", borderRadius: 99, background: "#E6F1EC", color: "#0B4644" }}>
                                  {typeMeta.label}
                                </span>
                                <span style={{ fontSize: 11, fontWeight: 800, padding: "3px 9px", borderRadius: 99, background: "#FEF3D9", color: "#8A5300" }}>
                                  {p.commissionRate}% comm.
                                </span>
                                {!p.isActive && (
                                  <span style={{ fontSize: 11, fontWeight: 800, padding: "3px 9px", borderRadius: 99, background: "#FDECEC", color: "#B42318" }}>
                                    Paused
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: 12.5, color: "#56645E", marginTop: 4 }}>
                                Code: <strong>{p.code}</strong> · {p.shareUrl}
                                {p.partnerEmail ? ` · Portal Email: ${p.partnerEmail}` : " · No portal email yet"}
                                {p.contactInfo ? ` · ${p.contactInfo}` : ""}
                              </div>
                              <div style={{ fontSize: 12, color: p.accountNumber ? "#0B7A53" : "#9A6700", marginTop: 4, fontWeight: 600 }}>
                                {p.accountNumber
                                  ? `Bank: ${p.bankName} · ${p.accountNumber} · ${p.accountName}`
                                  : "Bank account not submitted yet (partner can fill it at /partner)"}
                              </div>
                            </div>

                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                              <button
                                type="button"
                                onClick={() => handleCopyPartnerLink(p.shareUrl, p.partnerName)}
                                style={S.ghostBtn}
                              >
                                Copy Link
                              </button>
                              <button
                                type="button"
                                onClick={() => setQrPartner(p)}
                                style={S.ghostBtn}
                              >
                                QR Code
                              </button>
                              <a
                                href={`https://wa.me/?text=${waText}`}
                                target="_blank"
                                rel="noreferrer"
                                style={{ ...S.ghostBtn, textDecoration: "none", display: "inline-flex", alignItems: "center" }}
                              >
                                WhatsApp
                              </a>
                              <button
                                type="button"
                                onClick={() => handleSetPartnerEmail(p)}
                                style={S.ghostBtn}
                              >
                                {p.partnerEmail ? "Edit Email" : "Add Email"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPayoutPartner(p);
                                  setPayoutAmount(String(p.pendingBalanceNgn || ""));
                                  setPayoutRef("");
                                }}
                                style={{ ...S.ghostBtn, borderColor: "#D4A017", color: "#8A5300" }}
                              >
                                Record Payout
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTogglePartnerActive(p)}
                                style={S.ghostBtn}
                              >
                                {p.isActive ? "Pause" : "Resume"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePartner(p)}
                                style={{ ...S.ghostBtn, color: "#B42318", borderColor: "#F3D0CE" }}
                              >
                                Delete
                              </button>
                            </div>
                          </div>

                          {/* Real Funnel Strip */}
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(105px, 1fr))", gap: 8, background: "#F7F6F1", padding: "10px 12px", borderRadius: 12 }}>
                            <div>
                              <div style={{ fontSize: 11, color: "#56645E", fontWeight: 700 }}>CLICKS</div>
                              <div style={{ fontSize: 16, fontWeight: 900, color: "#0B4644" }}>{p.clicks}</div>
                            </div>
                            <div>
                              <div style={{ fontSize: 11, color: "#56645E", fontWeight: 700 }}>SIGNUPS</div>
                              <div style={{ fontSize: 16, fontWeight: 900, color: "#0B4644" }}>{p.signups}</div>
                            </div>
                            <div>
                              <div style={{ fontSize: 11, color: "#56645E", fontWeight: 700 }}>MEANINGFUL</div>
                              <div style={{ fontSize: 16, fontWeight: 900, color: "#0B7A53" }}>{p.meaningfulLearners}</div>
                            </div>
                            <div>
                              <div style={{ fontSize: 11, color: "#56645E", fontWeight: 700 }}>PAID</div>
                              <div style={{ fontSize: 16, fontWeight: 900, color: "#0B4644" }}>{p.paidConversions}</div>
                            </div>
                            <div>
                              <div style={{ fontSize: 11, color: "#56645E", fontWeight: 700 }}>REVENUE</div>
                              <div style={{ fontSize: 16, fontWeight: 900, color: "#0B4644" }}>₦{Number(p.revenueNgn || 0).toLocaleString()}</div>
                            </div>
                            <div>
                              <div style={{ fontSize: 11, color: "#56645E", fontWeight: 700 }}>PAID OUT</div>
                              <div style={{ fontSize: 16, fontWeight: 900, color: "#0B7A53" }}>₦{Number(p.paidOutNgn || 0).toLocaleString()}</div>
                            </div>
                            <div>
                              <div style={{ fontSize: 11, color: "#56645E", fontWeight: 700 }}>PENDING</div>
                              <div style={{ fontSize: 16, fontWeight: 900, color: "#B26A00" }}>₦{Number(p.pendingBalanceNgn || 0).toLocaleString()}</div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Record Partner Payout Modal */}
            {payoutPartner && (
              <div
                onClick={() => setPayoutPartner(null)}
                style={{
                  position: "fixed",
                  inset: 0,
                  background: "rgba(6, 33, 27, 0.65)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  zIndex: 9999,
                  padding: 16,
                }}
              >
                <form
                  onSubmit={handleRecordPayout}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    background: "#FFFFFF",
                    borderRadius: 24,
                    padding: 26,
                    maxWidth: 400,
                    width: "100%",
                    boxShadow: "0 24px 60px rgba(0,0,0,0.3)",
                  }}
                >
                  <div style={{ fontWeight: 900, fontSize: 18, color: "#0B4644" }}>
                    Record Payout — {payoutPartner.partnerName}
                  </div>
                  <div style={{ fontSize: 12.5, color: "#56645E", marginTop: 4 }}>
                    Pending Balance: <strong>₦{Number(payoutPartner.pendingBalanceNgn || 0).toLocaleString()}</strong>
                  </div>
                  {payoutPartner.accountNumber ? (
                    <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: 12, background: "#F4F8F5", fontSize: 12.5, color: "#0B4644" }}>
                      <strong>{payoutPartner.bankName}</strong> · {payoutPartner.accountNumber}
                      <br />
                      {payoutPartner.accountName}
                    </div>
                  ) : (
                    <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: 12, background: "#FEF3D9", fontSize: 12.5, color: "#8A5300" }}>
                      Partner has not saved bank details at /partner yet.
                    </div>
                  )}
                  <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
                    <input
                      type="number"
                      min="1"
                      required
                      value={payoutAmount}
                      onChange={(e) => setPayoutAmount(e.target.value)}
                      placeholder="Amount paid (₦)"
                      style={S.input}
                    />
                    <input
                      type="text"
                      value={payoutRef}
                      onChange={(e) => setPayoutRef(e.target.value)}
                      placeholder="Transfer reference / receipt note (optional)"
                      style={S.input}
                    />
                  </div>
                  <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
                    <button type="button" onClick={() => setPayoutPartner(null)} style={S.ghostBtn}>
                      Cancel
                    </button>
                    <button type="submit" disabled={busy} style={S.goldBtn}>
                      {busy ? "Saving…" : "Confirm Payout"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Shareable QR Modal */}
            {qrPartner && (
              <div
                onClick={() => setQrPartner(null)}
                style={{
                  position: "fixed",
                  inset: 0,
                  background: "rgba(6, 33, 27, 0.65)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  zIndex: 9999,
                  padding: 16,
                }}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    background: "#FFFFFF",
                    borderRadius: 24,
                    padding: 28,
                    maxWidth: 360,
                    width: "100%",
                    textAlign: "center",
                    boxShadow: "0 24px 60px rgba(0,0,0,0.3)",
                  }}
                >
                  <div style={{ fontWeight: 900, fontSize: 18, color: "#0B4644" }}>
                    {qrPartner.partnerName}
                  </div>
                  <div style={{ fontSize: 12.5, color: "#56645E", marginTop: 4, wordBreak: "break-all" }}>
                    {qrPartner.shareUrl}
                  </div>
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=12&data=${encodeURIComponent(qrPartner.shareUrl)}`}
                    alt={`QR for ${qrPartner.partnerName}`}
                    style={{ width: 240, height: 240, margin: "18px auto", borderRadius: 14, border: "1px solid #E2EAE5" }}
                  />
                  <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                    <a
                      href={`https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=16&data=${encodeURIComponent(qrPartner.shareUrl)}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ ...S.goldBtn, textDecoration: "none", display: "inline-flex", alignItems: "center" }}
                    >
                      Open Hi-Res QR
                    </a>
                    <button type="button" onClick={() => setQrPartner(null)} style={S.ghostBtn}>
                      Close
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── TAB 5: SECURITY WATCHDOG ────────────────────────────────────── */}
        {tab === "security" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={S.card}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <div style={S.cardTitle}>CrediQ Security Watchdog</div>
                  <div style={S.cardSub}>
                    Live penetration &amp; abuse monitor. High/critical attacks also page your CrediQ Monitor Telegram automatically.
                  </div>
                </div>
                <button type="button" onClick={loadSecurity} style={S.ghostBtn}>
                  {loadingSecurity ? "Scanning…" : "Run Security Sweep"}
                </button>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: 10, marginTop: 14 }}>
                {[
                  {
                    label: "BLOCKED ATTACKS",
                    val: securityData?.summary?.totalEvents ?? "—",
                    sub: `${securityData?.summary?.criticalEvents ?? 0} high / critical`,
                    warn: (securityData?.summary?.criticalEvents || 0) > 0,
                  },
                  {
                    label: "GHOST PRO CHECK",
                    val: securityData?.summary?.ghostProCount ?? "—",
                    sub: "Pro without Paystack receipt",
                    warn: (securityData?.summary?.ghostProCount || 0) > 0,
                  },
                  {
                    label: "AI BILL SPIKES",
                    val: securityData?.summary?.aiSpikeCount ?? "—",
                    sub: "Accounts ≥ 35 AI calls/day",
                    warn: (securityData?.summary?.aiSpikeCount || 0) > 0,
                  },
                  {
                    label: "SELF-REFERRALS",
                    val: securityData?.summary?.selfReferralCount ?? "—",
                    sub: "Blocked from commission",
                    warn: (securityData?.summary?.selfReferralCount || 0) > 0,
                  },
                ].map((k) => (
                  <div
                    key={k.label}
                    style={{
                      background: k.warn ? "#FEF2F2" : "#F4F8F5",
                      border: `1px solid ${k.warn ? "#FECACA" : "#DCE7E0"}`,
                      borderRadius: 14,
                      padding: "12px 14px",
                    }}
                  >
                    <div style={{ fontSize: 10.5, fontWeight: 800, color: k.warn ? "#991B1B" : "#56645E" }}>{k.label}</div>
                    <div style={{ fontSize: 24, fontWeight: 900, color: k.warn ? "#991B1B" : "#0B4644", marginTop: 3 }}>
                      {k.val}
                    </div>
                    <div style={{ fontSize: 11.5, color: "#56645E", marginTop: 2 }}>{k.sub}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Blocked Penetration Attempts */}
            <div style={S.card}>
              <div style={S.cardTitle}>Recent Security Events ({securityData?.events?.length || 0})</div>
              <div style={S.cardSub}>
                Tracks forged Paystack webhooks, payment tampering, unauthorized Founder HQ probes, Partner OTP brute-force, wrong CRON triggers, and AI prompt-injection probes.
              </div>
              {!securityData?.events?.length ? (
                <div style={{ marginTop: 12, padding: "14px", borderRadius: 12, background: "#F4F8F5", color: "#0B7A53", fontSize: 13.5, fontWeight: 700 }}>
                  All clear — no penetration or tampering attempts recorded yet.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
                  {securityData.events.map((ev) => {
                    const isCrit = ev.severity === "critical" || ev.severity === "high";
                    return (
                      <div key={ev.id} style={{ ...S.rowCard, flexDirection: "column", alignItems: "stretch", gap: 4 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <span
                              style={{
                                fontSize: 10.5,
                                fontWeight: 800,
                                textTransform: "uppercase",
                                padding: "3px 8px",
                                borderRadius: 99,
                                background: isCrit ? "#FEE2E2" : "#FEF3D9",
                                color: isCrit ? "#991B1B" : "#8A5300",
                              }}
                            >
                              {ev.severity}
                            </span>
                            <strong style={{ fontSize: 13.5, color: "#0B4644" }}>{ev.event_type}</strong>
                            <span style={{ fontSize: 12, color: "#56645E" }}>{ev.endpoint}</span>
                          </div>
                          <span style={{ fontSize: 11.5, color: "#64748B" }}>
                            {ev.created_at ? new Date(ev.created_at).toLocaleString() : ""}
                          </span>
                        </div>
                        <div style={{ fontSize: 13, color: "#1F352E" }}>{ev.summary}</div>
                        <div style={{ fontSize: 11.5, color: "#64748B" }}>
                          IP: {ev.ip_address || "unknown"}
                          {ev.actor_email ? ` · Email: ${ev.actor_email}` : ""}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Silent Abuse Checks (Ghost Pro + AI Spikes + Self-Referrals) */}
            {(securityData?.ghostProAccounts?.length > 0 ||
              securityData?.aiSpikes?.length > 0 ||
              securityData?.selfReferralFlags?.length > 0) && (
              <div style={S.card}>
                <div style={S.cardTitle}>Flagged Database Anomalies</div>
                {securityData?.ghostProAccounts?.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: "#991B1B", marginBottom: 6 }}>
                      Ghost Pro Accounts (No Verified Paystack Receipt)
                    </div>
                    {securityData.ghostProAccounts.map((g) => (
                      <div key={g.id} style={{ fontSize: 12.5, padding: "6px 10px", background: "#FEF2F2", borderRadius: 8, marginBottom: 4 }}>
                        Learner: <code>{g.learner_id}</code> · Source: {g.source || "unknown"} · Ref: {g.source_reference || "none"}
                      </div>
                    ))}
                  </div>
                )}
                {securityData?.aiSpikes?.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: "#8A5300", marginBottom: 6 }}>
                      High Daily AI Usage Spikes (≥ 35 calls/day)
                    </div>
                    {securityData.aiSpikes.map((s, idx) => (
                      <div key={`${s.learner_id}-${idx}`} style={{ fontSize: 12.5, padding: "6px 10px", background: "#FEF3D9", borderRadius: 8, marginBottom: 4 }}>
                        Learner: <code>{s.learner_id}</code> · Date: {s.usage_date} · Calls: <strong>{s.usage_count}</strong>
                      </div>
                    ))}
                  </div>
                )}
                {securityData?.selfReferralFlags?.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: "#8A5300", marginBottom: 6 }}>
                      Blocked Self-Referral Attempts
                    </div>
                    {securityData.selfReferralFlags.map((f, idx) => (
                      <div key={`${f.learnerId}-${idx}`} style={{ fontSize: 12.5, padding: "6px 10px", background: "#FEF3D9", borderRadius: 8, marginBottom: 4 }}>
                        Email: <strong>{f.email}</strong> · Code: <strong>{f.code}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 6: CONTENT ANOMALIES & PUSH BROADCAST ───────────────────── */}
        {tab === "issues" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <form onSubmit={handleBroadcastPush} style={S.card}>
              <div style={S.cardTitle}>Push Notification Broadcaster</div>
              <div style={S.cardSub}>Send an instant Web Push to your phone (Test) or all subscribed students.</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
                <input
                  value={pushTitle}
                  onChange={(e) => setPushTitle(e.target.value)}
                  placeholder="Notification title"
                  style={S.input}
                />
                <input
                  value={pushBody}
                  onChange={(e) => setPushBody(e.target.value)}
                  placeholder="Notification message"
                  style={S.input}
                />
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, fontWeight: 700, color: "#0B4644" }}>
                  <input
                    type="checkbox"
                    checked={pushTestOnly}
                    onChange={(e) => setPushTestOnly(e.target.checked)}
                  />
                  Test mode — send ONLY to my subscribed device
                </label>
                <button type="submit" disabled={busy} style={S.goldBtn}>
                  {pushTestOnly ? "Send Test Push to My Phone" : "Broadcast to All Subscribed Students"}
                </button>
              </div>
            </form>

            <div style={S.card}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div style={S.cardTitle}>Content Anomalies ({anomalies.length})</div>
                <button type="button" onClick={loadAnomalies} style={S.ghostBtn}>
                  {loadingAnomalies ? "…" : "Refresh"}
                </button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {anomalies.map((a) => (
                  <div key={a.id} style={S.rowCard}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 800, color: "#0B4644", fontSize: 14 }}>
                        [{a.category}] {a.summary}
                      </div>
                      <div style={{ fontSize: 12, color: "#56645E", marginTop: 2 }}>
                        Status: <strong>{a.status}</strong> · {a.detected_at ? new Date(a.detected_at).toLocaleDateString() : ""}
                      </div>
                    </div>
                    {a.status !== "resolved" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleResolveAnomaly(a.id)}
                        style={S.smallGreenBtn}
                      >
                        Resolve ✓
                      </button>
                    ) : (
                      <span style={S.badgeGreen}>Resolved</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        {/* Shared Student Profile Modal (accessible from both Students & QA and Retention & Engagement) */}
        {selectedStudent && (() => {
          const prof = selectedStudent.profile || {};
          const auth = selectedStudent.auth || {};
          const paths = selectedStudent.learningPaths || [];
          const ents = selectedStudent.entitlements || [];
          const pays = selectedStudent.payments || [];
          const sessions = selectedStudent.sessions || [];
          const events = selectedStudent.activityEvents || [];
          const pushSubs = selectedStudent.pushSubscriptions || [];
          const notifs = selectedStudent.notifications || [];

          const EXAM_UUID_MAP = {
            "1325dbc8-5ce8-501c-8431-0a7b505006aa": "JAMB",
            "fee3c77e-ec15-5f5f-ba7b-09d7cd463db4": "JUPEB",
          };
          const trackNames = Array.from(
            new Set(
              paths
                .filter((p) => p.status === "ACTIVE")
                .map((p) => EXAM_UUID_MAP[p.exam_id] || p.provenance?.track || p.exam_id)
                .filter(Boolean)
            )
          );
          const completedSessions = sessions.filter((s) => s.status === "completed");
          const activeEnt = ents.find(
            (e) => e.entitlement_type === "premium" && e.status === "active" && (!e.expires_at || new Date(e.expires_at).getTime() > Date.now())
          );

          const fmtDT = (v) => (v ? new Date(v).toLocaleString() : "—");
          const subjectsObj = prof.subjects && typeof prof.subjects === "object" && !Array.isArray(prof.subjects)
            ? prof.subjects
            : null;
          const flatSubjects = Array.isArray(prof.subjects) ? prof.subjects : [];

          return (
            <div
              role="presentation"
              onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedStudent(null); }}
              style={S.modalBackdrop}
            >
              <section role="dialog" aria-modal="true" aria-labelledby="student-modal-title" style={S.studentModal}>
                <header style={S.modalHeader}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                      <span style={S.modalEyebrow}>CREDIQ · STUDENT INSPECTOR</span>
                      {trackNames.map((tr) => (
                        <span key={tr} style={tr === "JUPEB" ? S.badgeTrackJupeb : S.badgeTrackJamb}>{tr}</span>
                      ))}
                      {activeEnt ? <span style={S.badgeGold}>PRO ACTIVE</span> : <span style={S.badgeNeutral}>FREE</span>}
                      {prof.is_test_account && <span style={S.badgeTest}>TEST</span>}
                    </div>
                    <h2 id="student-modal-title" style={S.modalTitle}>
                      {prof.display_name || prof.email || "Student record"}
                    </h2>
                    <div style={S.modalSub}>
                      {prof.email || auth.email || "No email"}
                      {prof.learner_group ? ` · ${prof.learner_group}` : ""}
                      {prof.course ? ` · ${prof.course}` : ""}
                    </div>
                  </div>
                  <button type="button" aria-label="Close student details" onClick={() => setSelectedStudent(null)} style={S.modalClose}>×</button>
                </header>

                <div style={S.modalActions}>
                  <button type="button" disabled={busy} onClick={() => handleGrantPremium({ learnerId: prof.id, days: 31 })} style={S.smallGreenBtn}>+31d Pass</button>
                  <button type="button" disabled={busy} onClick={() => handleRevokePremium(prof.id)} style={S.smallDangerBtn}>Revoke Passes</button>
                  <button type="button" disabled={busy} onClick={() => handleToggleTestAccount(prof.id, Boolean(prof.is_test_account))} style={S.smallGhostBtn}>
                    {prof.is_test_account ? "Unmark Test" : "Mark Test"}
                  </button>
                  <button type="button" onClick={() => setShowRawStudentJson((v) => !v)} style={S.smallGhostBtn}>
                    {showRawStudentJson ? "Hide Raw JSON" : "Raw JSON"}
                  </button>
                </div>

                <div style={S.modalBody}>
                  {/* Executive Summary Strip */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(115px, 1fr))", gap: 8 }}>
                    <div style={S.modalStatBox}>
                      <div style={S.modalStatLabel}>Exam Track</div>
                      <div style={S.modalStatVal}>{trackNames.length ? trackNames.join(" + ") : "Not set"}</div>
                    </div>
                    <div style={S.modalStatBox}>
                      <div style={S.modalStatLabel}>Completed CBT</div>
                      <div style={S.modalStatVal}>{completedSessions.length}</div>
                    </div>
                    <div style={S.modalStatBox}>
                      <div style={S.modalStatLabel}>Study Events</div>
                      <div style={S.modalStatVal}>{events.length}</div>
                    </div>
                    <div style={S.modalStatBox}>
                      <div style={S.modalStatLabel}>Push Devices</div>
                      <div style={S.modalStatVal}>{pushSubs.filter((p) => p.enabled !== false).length}</div>
                    </div>
                    <div style={S.modalStatBox}>
                      <div style={S.modalStatLabel}>Payments</div>
                      <div style={S.modalStatVal}>{pays.length}</div>
                    </div>
                  </div>

                  {/* 1. Exam Tracks & Subjects */}
                  <section style={S.dataSection}>
                    <h3 style={S.dataSectionTitle}>Exam Tracks &amp; Subjects</h3>
                    <p style={S.dataSectionSub}>Active learning paths and enrolled subjects</p>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
                      {subjectsObj ? (
                        Object.entries(subjectsObj).map(([tr, subs]) => (
                          <div key={tr} style={S.dataField}>
                            <div style={S.dataLabel}>{tr} Subjects</div>
                            <div style={S.dataValue}>
                              {Array.isArray(subs) && subs.length ? subs.join(", ") : "None selected"}
                            </div>
                          </div>
                        ))
                      ) : flatSubjects.length > 0 ? (
                        <div style={S.dataField}>
                          <div style={S.dataLabel}>Subjects</div>
                          <div style={S.dataValue}>{flatSubjects.join(", ")}</div>
                        </div>
                      ) : (
                        <div style={S.emptyData}>No subjects selected yet.</div>
                      )}
                      {paths.length > 0 && (
                        <div style={S.dataGrid}>
                          {paths.map((lp) => (
                            <div key={lp.id} style={S.dataField}>
                              <div style={S.dataLabel}>
                                {EXAM_UUID_MAP[lp.exam_id] || lp.provenance?.track || "Exam Path"} · {lp.status}
                              </div>
                              <div style={S.dataValue}>
                                Subjects linked: {Array.isArray(lp.subject_ids) ? lp.subject_ids.length : 0}
                                {lp.goal ? ` · Goal: ${lp.goal}` : ""}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </section>

                  {/* 2. Identity, Contact & Acquisition */}
                  <StudentDataSection
                    title="Identity, Contact & Acquisition"
                    subtitle="Account details, sign-in timestamps, and referral attribution"
                    data={{
                      email: prof.email || auth.email || "—",
                      email_verified: auth.confirmed ? "Yes" : "No",
                      whatsapp: prof.whatsapp || "—",
                      learner_group: prof.learner_group || "—",
                      course: prof.course || "—",
                      target_university: prof.target_university || "—",
                      target_points: prof.target_points ?? "—",
                      referral_code: prof.referral_code || "—",
                      referred_by: prof.referred_by || "Direct / Organic",
                      referral_source: prof.referral_source || "—",
                      account_origin: prof.legacy_firebase_uid ? "Legacy Firebase Migrated" : "Native Supabase",
                      joined_at: fmtDT(prof.created_at),
                      last_sign_in: fmtDT(auth.lastSignInAt),
                    }}
                  />

                  {/* 3. Completed Sessions & Tracked Learning Activity */}
                  <section style={S.dataSection}>
                    <h3 style={S.dataSectionTitle}>Learning Sessions &amp; Activity ({sessions.length + events.length})</h3>
                    <p style={S.dataSectionSub}>Completed CBT tests, theory practice, and tracked study lessons</p>
                    {sessions.length === 0 && events.length === 0 ? (
                      <div style={{ ...S.emptyData, marginTop: 10 }}>No learning sessions or study completions recorded yet.</div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
                        {sessions.slice(0, 20).map((s) => {
                          const p = s.provenance || {};
                          const pct = Number(p.total) > 0 ? Math.round((Number(p.score || 0) / Number(p.total)) * 100) : null;
                          return (
                            <div key={s.id} style={S.modalListRow}>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontWeight: 800, fontSize: 13, color: "#0B4644", display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                                  <span>{p.subject || "Practice Session"}</span>
                                  {(p.examTrack || p.examCode) && (
                                    <span style={(p.examTrack || p.examCode) === "JUPEB" ? S.badgeTrackJupeb : S.badgeTrackJamb}>
                                      {p.examTrack || p.examCode}
                                    </span>
                                  )}
                                  <span style={S.badgeNeutral}>{p.mode || s.status}</span>
                                </div>
                                <div style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>
                                  {fmtDT(s.ended_at || s.started_at || s.created_at)}
                                  {p.duration ? ` · ${Math.round(Number(p.duration) / 60)}m` : ""}
                                </div>
                              </div>
                              <div style={{ fontWeight: 900, fontSize: 13.5, color: "#0B4644", whiteSpace: "nowrap" }}>
                                {pct !== null ? `${p.score}/${p.total} (${pct}%)` : s.status}
                              </div>
                            </div>
                          );
                        })}
                        {events.slice(0, 15).map((ev) => (
                          <div key={ev.id} style={S.modalListRow}>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontWeight: 800, fontSize: 13, color: "#0B4644", display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                                <span>{ev.topic || ev.subject || ev.activity_type}</span>
                                {ev.exam_track && (
                                  <span style={ev.exam_track === "JUPEB" ? S.badgeTrackJupeb : S.badgeTrackJamb}>{ev.exam_track}</span>
                                )}
                                <span style={S.badgeNeutral}>{String(ev.activity_type || "").replace(/_/g, " ")}</span>
                              </div>
                              <div style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>
                                {ev.subject ? `${ev.subject} · ` : ""}{fmtDT(ev.occurred_at)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* 4. Entitlements & Payments */}
                  <section style={S.dataSection}>
                    <h3 style={S.dataSectionTitle}>Passes &amp; Payments ({ents.length} passes · {pays.length} payments)</h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
                      {ents.length === 0 ? (
                        <div style={S.emptyData}>No CrediQ Pass entitlements granted.</div>
                      ) : (
                        ents.map((e) => (
                          <div key={e.id} style={S.modalListRow}>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontWeight: 800, fontSize: 13, color: "#0B4644" }}>
                                {e.entitlement_type || "premium"} · <span style={{ textTransform: "uppercase" }}>{e.status}</span> ({e.source || "unknown"})
                              </div>
                              <div style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>
                                Starts: {fmtDT(e.starts_at)} · Expires: {e.expires_at ? fmtDT(e.expires_at) : "Lifetime"}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                      {pays.map((p) => (
                        <div key={p.id} style={S.modalListRow}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontWeight: 800, fontSize: 13, color: "#0B4644" }}>
                              ₦{Number(p.amount || 0).toLocaleString()} · {p.status || "verified"} ({p.provider || "paystack"})
                            </div>
                            <div style={{ fontSize: 11.5, color: "#64748B", marginTop: 2, overflowWrap: "anywhere" }}>
                              Ref: <code>{p.provider_transaction_id || "—"}</code> · {fmtDT(p.verified_at || p.created_at)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* 5. Recent Notifications */}
                  {notifs.length > 0 && (
                    <section style={S.dataSection}>
                      <h3 style={S.dataSectionTitle}>Recent Notifications Sent ({notifs.length})</h3>
                      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 10 }}>
                        {notifs.slice(0, 8).map((n) => (
                          <div key={n.id} style={S.modalListRow}>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontWeight: 800, fontSize: 12.5, color: "#0B4644" }}>{n.title}</div>
                              <div style={{ fontSize: 11.5, color: "#56645E", marginTop: 2 }}>{n.body}</div>
                              <div style={{ fontSize: 11, color: "#7A8981", marginTop: 2 }}>{fmtDT(n.created_at)}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Optional Raw JSON Debug View */}
                  {showRawStudentJson && (
                    <section style={S.dataSection}>
                      <h3 style={S.dataSectionTitle}>Raw Database Record (JSON)</h3>
                      <pre style={S.dataBlock}>{JSON.stringify(selectedStudent, null, 2)}</pre>
                    </section>
                  )}
                </div>

                <footer style={S.modalFooter}>
                  <span style={{ overflowWrap: "anywhere" }}>ID: <code>{prof.id || "—"}</code></span>
                  <button type="button" onClick={() => setSelectedStudent(null)} style={S.primaryBtn}>Done</button>
                </footer>
              </section>
            </div>
          );
        })()}
      </div>
    </div>
  );
}


function StudentDataSection({ title, subtitle, data }) {
  const entries = Object.entries(data || {});
  return (
    <section style={S.dataSection}>
      <div style={{ marginBottom: 10 }}>
        <h3 style={S.dataSectionTitle}>{title}</h3>
        {subtitle && <p style={S.dataSectionSub}>{subtitle}</p>}
      </div>
      {entries.length === 0 ? (
        <div style={S.emptyData}>No records available.</div>
      ) : (
        <div style={S.dataGrid}>
          {entries.map(([key, value]) => {
            const display = value === null || value === undefined || value === ""
              ? "—"
              : typeof value === "object" ? JSON.stringify(value, null, 2) : String(value);
            return (
              <div key={key} style={S.dataField}>
                <div style={S.dataLabel}>{key.replace(/_/g, " ")}</div>
                <div style={typeof value === "object" && value !== null ? S.dataValueCode : S.dataValue}>{display}</div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function KpiCard({ label, value, warn = false }) {
  return (
    <div
      style={{
        background: "#FFFFFF",
        color: "#0B4644",
        borderRadius: 18,
        padding: "16px 18px",
        border: warn ? "1.5px solid #F59E0B" : "1px solid #E4E8E3",
        boxShadow: "0 2px 10px rgba(11, 70, 68, 0.04)",
      }}
    >
      <div style={{ fontSize: 11, fontWeight: 800, color: "#56645E", textTransform: "uppercase", letterSpacing: "0.06em" }}>
        {label}
      </div>
      <div style={{ fontSize: 24, fontWeight: 800, marginTop: 6, color: warn ? "#B45309" : "#0B4644" }}>
        {value}
        {/* Shared Student Profile Modal (accessible from both Students & QA and Retention & Engagement) */}
        {selectedStudent && (() => {
          const prof = selectedStudent.profile || {};
          const auth = selectedStudent.auth || {};
          const paths = selectedStudent.learningPaths || [];
          const ents = selectedStudent.entitlements || [];
          const pays = selectedStudent.payments || [];
          const sessions = selectedStudent.sessions || [];
          const events = selectedStudent.activityEvents || [];
          const pushSubs = selectedStudent.pushSubscriptions || [];
          const notifs = selectedStudent.notifications || [];

          const EXAM_UUID_MAP = {
            "1325dbc8-5ce8-501c-8431-0a7b505006aa": "JAMB",
            "fee3c77e-ec15-5f5f-ba7b-09d7cd463db4": "JUPEB",
          };
          const trackNames = Array.from(
            new Set(
              paths
                .filter((p) => p.status === "ACTIVE")
                .map((p) => EXAM_UUID_MAP[p.exam_id] || p.provenance?.track || p.exam_id)
                .filter(Boolean)
            )
          );
          const completedSessions = sessions.filter((s) => s.status === "completed");
          const activeEnt = ents.find(
            (e) => e.entitlement_type === "premium" && e.status === "active" && (!e.expires_at || new Date(e.expires_at).getTime() > Date.now())
          );

          const fmtDT = (v) => (v ? new Date(v).toLocaleString() : "—");
          const subjectsObj = prof.subjects && typeof prof.subjects === "object" && !Array.isArray(prof.subjects)
            ? prof.subjects
            : null;
          const flatSubjects = Array.isArray(prof.subjects) ? prof.subjects : [];

          return (
            <div
              role="presentation"
              onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedStudent(null); }}
              style={S.modalBackdrop}
            >
              <section role="dialog" aria-modal="true" aria-labelledby="student-modal-title" style={S.studentModal}>
                <header style={S.modalHeader}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                      <span style={S.modalEyebrow}>CREDIQ · STUDENT INSPECTOR</span>
                      {trackNames.map((tr) => (
                        <span key={tr} style={tr === "JUPEB" ? S.badgeTrackJupeb : S.badgeTrackJamb}>{tr}</span>
                      ))}
                      {activeEnt ? <span style={S.badgeGold}>PRO ACTIVE</span> : <span style={S.badgeNeutral}>FREE</span>}
                      {prof.is_test_account && <span style={S.badgeTest}>TEST</span>}
                    </div>
                    <h2 id="student-modal-title" style={S.modalTitle}>
                      {prof.display_name || prof.email || "Student record"}
                    </h2>
                    <div style={S.modalSub}>
                      {prof.email || auth.email || "No email"}
                      {prof.learner_group ? ` · ${prof.learner_group}` : ""}
                      {prof.course ? ` · ${prof.course}` : ""}
                    </div>
                  </div>
                  <button type="button" aria-label="Close student details" onClick={() => setSelectedStudent(null)} style={S.modalClose}>×</button>
                </header>

                <div style={S.modalActions}>
                  <button type="button" disabled={busy} onClick={() => handleGrantPremium({ learnerId: prof.id, days: 31 })} style={S.smallGreenBtn}>+31d Pass</button>
                  <button type="button" disabled={busy} onClick={() => handleRevokePremium(prof.id)} style={S.smallDangerBtn}>Revoke Passes</button>
                  <button type="button" disabled={busy} onClick={() => handleToggleTestAccount(prof.id, Boolean(prof.is_test_account))} style={S.smallGhostBtn}>
                    {prof.is_test_account ? "Unmark Test" : "Mark Test"}
                  </button>
                  <button type="button" onClick={() => setShowRawStudentJson((v) => !v)} style={S.smallGhostBtn}>
                    {showRawStudentJson ? "Hide Raw JSON" : "Raw JSON"}
                  </button>
                </div>

                <div style={S.modalBody}>
                  {/* Executive Summary Strip */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(115px, 1fr))", gap: 8 }}>
                    <div style={S.modalStatBox}>
                      <div style={S.modalStatLabel}>Exam Track</div>
                      <div style={S.modalStatVal}>{trackNames.length ? trackNames.join(" + ") : "Not set"}</div>
                    </div>
                    <div style={S.modalStatBox}>
                      <div style={S.modalStatLabel}>Completed CBT</div>
                      <div style={S.modalStatVal}>{completedSessions.length}</div>
                    </div>
                    <div style={S.modalStatBox}>
                      <div style={S.modalStatLabel}>Study Events</div>
                      <div style={S.modalStatVal}>{events.length}</div>
                    </div>
                    <div style={S.modalStatBox}>
                      <div style={S.modalStatLabel}>Push Devices</div>
                      <div style={S.modalStatVal}>{pushSubs.filter((p) => p.enabled !== false).length}</div>
                    </div>
                    <div style={S.modalStatBox}>
                      <div style={S.modalStatLabel}>Payments</div>
                      <div style={S.modalStatVal}>{pays.length}</div>
                    </div>
                  </div>

                  {/* 1. Exam Tracks & Subjects */}
                  <section style={S.dataSection}>
                    <h3 style={S.dataSectionTitle}>Exam Tracks &amp; Subjects</h3>
                    <p style={S.dataSectionSub}>Active learning paths and enrolled subjects</p>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
                      {subjectsObj ? (
                        Object.entries(subjectsObj).map(([tr, subs]) => (
                          <div key={tr} style={S.dataField}>
                            <div style={S.dataLabel}>{tr} Subjects</div>
                            <div style={S.dataValue}>
                              {Array.isArray(subs) && subs.length ? subs.join(", ") : "None selected"}
                            </div>
                          </div>
                        ))
                      ) : flatSubjects.length > 0 ? (
                        <div style={S.dataField}>
                          <div style={S.dataLabel}>Subjects</div>
                          <div style={S.dataValue}>{flatSubjects.join(", ")}</div>
                        </div>
                      ) : (
                        <div style={S.emptyData}>No subjects selected yet.</div>
                      )}
                      {paths.length > 0 && (
                        <div style={S.dataGrid}>
                          {paths.map((lp) => (
                            <div key={lp.id} style={S.dataField}>
                              <div style={S.dataLabel}>
                                {EXAM_UUID_MAP[lp.exam_id] || lp.provenance?.track || "Exam Path"} · {lp.status}
                              </div>
                              <div style={S.dataValue}>
                                Subjects linked: {Array.isArray(lp.subject_ids) ? lp.subject_ids.length : 0}
                                {lp.goal ? ` · Goal: ${lp.goal}` : ""}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </section>

                  {/* 2. Identity, Contact & Acquisition */}
                  <StudentDataSection
                    title="Identity, Contact & Acquisition"
                    subtitle="Account details, sign-in timestamps, and referral attribution"
                    data={{
                      email: prof.email || auth.email || "—",
                      email_verified: auth.confirmed ? "Yes" : "No",
                      whatsapp: prof.whatsapp || "—",
                      learner_group: prof.learner_group || "—",
                      course: prof.course || "—",
                      target_university: prof.target_university || "—",
                      target_points: prof.target_points ?? "—",
                      referral_code: prof.referral_code || "—",
                      referred_by: prof.referred_by || "Direct / Organic",
                      referral_source: prof.referral_source || "—",
                      account_origin: prof.legacy_firebase_uid ? "Legacy Firebase Migrated" : "Native Supabase",
                      joined_at: fmtDT(prof.created_at),
                      last_sign_in: fmtDT(auth.lastSignInAt),
                    }}
                  />

                  {/* 3. Completed Sessions & Tracked Learning Activity */}
                  <section style={S.dataSection}>
                    <h3 style={S.dataSectionTitle}>Learning Sessions &amp; Activity ({sessions.length + events.length})</h3>
                    <p style={S.dataSectionSub}>Completed CBT tests, theory practice, and tracked study lessons</p>
                    {sessions.length === 0 && events.length === 0 ? (
                      <div style={{ ...S.emptyData, marginTop: 10 }}>No learning sessions or study completions recorded yet.</div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
                        {sessions.slice(0, 20).map((s) => {
                          const p = s.provenance || {};
                          const pct = Number(p.total) > 0 ? Math.round((Number(p.score || 0) / Number(p.total)) * 100) : null;
                          return (
                            <div key={s.id} style={S.modalListRow}>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontWeight: 800, fontSize: 13, color: "#0B4644", display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                                  <span>{p.subject || "Practice Session"}</span>
                                  {(p.examTrack || p.examCode) && (
                                    <span style={(p.examTrack || p.examCode) === "JUPEB" ? S.badgeTrackJupeb : S.badgeTrackJamb}>
                                      {p.examTrack || p.examCode}
                                    </span>
                                  )}
                                  <span style={S.badgeNeutral}>{p.mode || s.status}</span>
                                </div>
                                <div style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>
                                  {fmtDT(s.ended_at || s.started_at || s.created_at)}
                                  {p.duration ? ` · ${Math.round(Number(p.duration) / 60)}m` : ""}
                                </div>
                              </div>
                              <div style={{ fontWeight: 900, fontSize: 13.5, color: "#0B4644", whiteSpace: "nowrap" }}>
                                {pct !== null ? `${p.score}/${p.total} (${pct}%)` : s.status}
                              </div>
                            </div>
                          );
                        })}
                        {events.slice(0, 15).map((ev) => (
                          <div key={ev.id} style={S.modalListRow}>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontWeight: 800, fontSize: 13, color: "#0B4644", display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                                <span>{ev.topic || ev.subject || ev.activity_type}</span>
                                {ev.exam_track && (
                                  <span style={ev.exam_track === "JUPEB" ? S.badgeTrackJupeb : S.badgeTrackJamb}>{ev.exam_track}</span>
                                )}
                                <span style={S.badgeNeutral}>{String(ev.activity_type || "").replace(/_/g, " ")}</span>
                              </div>
                              <div style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>
                                {ev.subject ? `${ev.subject} · ` : ""}{fmtDT(ev.occurred_at)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* 4. Entitlements & Payments */}
                  <section style={S.dataSection}>
                    <h3 style={S.dataSectionTitle}>Passes &amp; Payments ({ents.length} passes · {pays.length} payments)</h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
                      {ents.length === 0 ? (
                        <div style={S.emptyData}>No CrediQ Pass entitlements granted.</div>
                      ) : (
                        ents.map((e) => (
                          <div key={e.id} style={S.modalListRow}>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontWeight: 800, fontSize: 13, color: "#0B4644" }}>
                                {e.entitlement_type || "premium"} · <span style={{ textTransform: "uppercase" }}>{e.status}</span> ({e.source || "unknown"})
                              </div>
                              <div style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>
                                Starts: {fmtDT(e.starts_at)} · Expires: {e.expires_at ? fmtDT(e.expires_at) : "Lifetime"}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                      {pays.map((p) => (
                        <div key={p.id} style={S.modalListRow}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontWeight: 800, fontSize: 13, color: "#0B4644" }}>
                              ₦{Number(p.amount || 0).toLocaleString()} · {p.status || "verified"} ({p.provider || "paystack"})
                            </div>
                            <div style={{ fontSize: 11.5, color: "#64748B", marginTop: 2, overflowWrap: "anywhere" }}>
                              Ref: <code>{p.provider_transaction_id || "—"}</code> · {fmtDT(p.verified_at || p.created_at)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* 5. Recent Notifications */}
                  {notifs.length > 0 && (
                    <section style={S.dataSection}>
                      <h3 style={S.dataSectionTitle}>Recent Notifications Sent ({notifs.length})</h3>
                      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 10 }}>
                        {notifs.slice(0, 8).map((n) => (
                          <div key={n.id} style={S.modalListRow}>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontWeight: 800, fontSize: 12.5, color: "#0B4644" }}>{n.title}</div>
                              <div style={{ fontSize: 11.5, color: "#56645E", marginTop: 2 }}>{n.body}</div>
                              <div style={{ fontSize: 11, color: "#7A8981", marginTop: 2 }}>{fmtDT(n.created_at)}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Optional Raw JSON Debug View */}
                  {showRawStudentJson && (
                    <section style={S.dataSection}>
                      <h3 style={S.dataSectionTitle}>Raw Database Record (JSON)</h3>
                      <pre style={S.dataBlock}>{JSON.stringify(selectedStudent, null, 2)}</pre>
                    </section>
                  )}
                </div>

                <footer style={S.modalFooter}>
                  <span style={{ overflowWrap: "anywhere" }}>ID: <code>{prof.id || "—"}</code></span>
                  <button type="button" onClick={() => setSelectedStudent(null)} style={S.primaryBtn}>Done</button>
                </footer>
              </section>
            </div>
          );
        })()}
      </div>
    </div>
  );
}

function HealthPill({ label, ok, detail }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "10px 14px",
        borderRadius: 12,
        background: ok ? "#E6F4EC" : "#FEF2F2",
        border: `1px solid ${ok ? "#B7E1C8" : "#FECACA"}`,
        fontSize: 13,
      }}
    >
      <span style={{ fontWeight: 700, color: "#0B4644" }}>{label}</span>
      <span style={{ fontWeight: 800, color: ok ? "#16684A" : "#B91C1C" }}>
        {ok ? "● " : "○ "}
        {detail}
      </span>
    </div>
  );
}

const S = {
  page: {
    minHeight: "100dvh",
    background: "#FFFCF3",
    color: "#0B4644",
    fontFamily: "'Onest', system-ui, sans-serif",
    padding: "20px 16px 56px",
  },
  wrap: { maxWidth: 880, margin: "0 auto" },
  centerBox: { textAlign: "center", paddingTop: 120, fontWeight: 700, color: "#0B4644" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 16, flexWrap: "wrap" },
  hqPill: { background: "#0B4644", color: "#FAB008", fontSize: 11, fontWeight: 800, letterSpacing: "0.1em", padding: "5px 11px", borderRadius: 999 },
  heroCard: {
    position: "relative",
    overflow: "hidden",
    borderRadius: 24,
    padding: "22px 24px",
    marginBottom: 18,
    background: "linear-gradient(155deg, #0B4644 0%, #073331 100%)",
    border: "1px solid rgba(250, 176, 8, 0.28)",
    boxShadow: "0 18px 40px rgba(11, 70, 68, 0.22)",
    color: "#FFFDF8",
  },
  heroGlow: {
    position: "absolute",
    top: -70,
    right: -60,
    width: 240,
    height: 240,
    borderRadius: "50%",
    background: "radial-gradient(circle, rgba(250,176,8,0.22) 0%, rgba(250,176,8,0) 70%)",
    pointerEvents: "none",
  },
  heroEyebrow: { fontSize: 11.5, fontWeight: 800, letterSpacing: "0.08em", color: "#FAB008", display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 },
  heroMetrics: { display: "flex", alignItems: "center", gap: 22, flexWrap: "wrap" },
  heroMetricVal: { fontSize: 30, fontWeight: 800, letterSpacing: "-0.03em", color: "#FAB008", lineHeight: 1.05 },
  heroMetricLabel: { fontSize: 12, fontWeight: 600, color: "rgba(255, 253, 248, 0.72)", marginTop: 4 },
  heroDivider: { width: 1, height: 38, background: "rgba(255, 253, 248, 0.16)" },
  tabRow: { display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" },
  tabBtn: { padding: "10px 16px", borderRadius: 999, border: "1.5px solid #D5E0D7", fontWeight: 800, fontSize: 13.5, cursor: "pointer" },
  kpiGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 12 },
  healthGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 },
  card: { background: "#FFFFFF", border: "1px solid #E4E8E3", borderRadius: 20, padding: 18, boxShadow: "0 2px 10px rgba(11,70,68,0.04)" },
  cardTitle: { fontSize: 16, fontWeight: 800, color: "#0B4644" },
  cardSub: { fontSize: 13, color: "#56645E", marginTop: 2 },

  modalBackdrop: { position: "fixed", inset: 0, zIndex: 10000, display: "flex", alignItems: "center", justifyContent: "center", padding: "18px", background: "rgba(7, 28, 26, 0.68)", backdropFilter: "blur(5px)" },
  studentModal: { width: "min(920px, 100%)", maxHeight: "min(90dvh, 900px)", display: "flex", flexDirection: "column", overflow: "hidden", borderRadius: 22, background: "#FFFCF3", border: "1px solid rgba(255,255,255,0.7)", boxShadow: "0 28px 90px rgba(0,0,0,0.32)" },
  modalHeader: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, padding: "22px 24px 18px", background: "#FFFFFF", borderBottom: "1px solid #E4E8E3" },
  modalEyebrow: { fontSize: 10.5, fontWeight: 900, letterSpacing: "0.12em", color: "#1B9E5A", marginBottom: 7 },
  modalTitle: { margin: 0, fontSize: 23, lineHeight: 1.2, color: "#0B4644", fontWeight: 850, overflowWrap: "anywhere" },
  modalSub: { marginTop: 6, color: "#64736B", fontSize: 13, overflowWrap: "anywhere" },
  modalClose: { flexShrink: 0, width: 38, height: 38, borderRadius: 12, border: "1px solid #D5E0D7", background: "#F7F9F6", color: "#0B4644", fontSize: 25, lineHeight: 1, cursor: "pointer" },
  modalActions: { display: "flex", flexWrap: "wrap", gap: 8, padding: "14px 24px", background: "#F7F9F6", borderBottom: "1px solid #E4E8E3" },
  modalBody: { overflowY: "auto", overscrollBehavior: "contain", padding: "18px 24px", display: "flex", flexDirection: "column", gap: 14 },
  dataSection: { padding: 16, borderRadius: 16, background: "#FFFFFF", border: "1px solid #E4E8E3" },
  dataSectionTitle: { margin: 0, color: "#0B4644", fontSize: 15, fontWeight: 850 },
  dataSectionSub: { margin: "3px 0 0", color: "#7A8981", fontSize: 12 },
  dataGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 230px), 1fr))", gap: 9 },
  dataField: { minWidth: 0, padding: "10px 12px", borderRadius: 11, background: "#F7F9F6", border: "1px solid #EDF0EB" },
  dataLabel: { marginBottom: 5, color: "#7A8981", fontSize: 10.5, fontWeight: 800, textTransform: "capitalize", letterSpacing: "0.04em" },
  dataValue: { color: "#263B35", fontSize: 12.5, lineHeight: 1.5, overflowWrap: "anywhere", whiteSpace: "pre-wrap" },
  dataValueCode: { color: "#263B35", fontSize: 11, lineHeight: 1.45, overflowWrap: "anywhere", whiteSpace: "pre-wrap", fontFamily: "ui-monospace, SFMono-Regular, monospace" },
  emptyData: { padding: 12, color: "#7A8981", fontSize: 13, background: "#F7F9F6", borderRadius: 10 },
  modalFooter: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "14px 24px", borderTop: "1px solid #E4E8E3", background: "#FFFFFF", color: "#7A8981", fontSize: 11.5 },
  dataBlock: { whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 260, overflowY: "auto", padding: 12, borderRadius: 10, background: "#F4F6F3", color: "#263B35", fontSize: 11.5, margin: "6px 0 14px" },
  rowCard: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 14, background: "#F9FAF8", border: "1px solid #E4E8E3", flexWrap: "wrap" },
  studentCard: { display: "flex", flexDirection: "column", alignItems: "stretch", gap: 8, padding: "14px 15px", borderRadius: 16, background: "#F9FAF8", border: "1px solid #E4E8E3" },
  metaChip: { display: "inline-block", padding: "3px 8px", borderRadius: 8, background: "#EEF2EE", color: "#475953", fontSize: 11.5, fontWeight: 700 },
  modalStatBox: { padding: "10px 12px", borderRadius: 12, background: "#FFFFFF", border: "1px solid #E4E8E3" },
  modalStatLabel: { fontSize: 10.5, fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.05em" },
  modalStatVal: { fontSize: 15, fontWeight: 900, color: "#0B4644", marginTop: 3 },
  modalListRow: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 11, background: "#F7F9F6", border: "1px solid #EDF0EB", flexWrap: "wrap" },
  input: { height: 42, borderRadius: 12, border: "1px solid #D5E0D7", padding: "0 12px", fontSize: 14, color: "#0B4644", background: "#FFFFFF", outline: "none" },
  primaryBtn: { height: 42, padding: "0 16px", borderRadius: 12, border: "none", background: "#0B4644", color: "#FFFDF8", fontWeight: 800, fontSize: 13.5, cursor: "pointer" },
  goldBtn: { height: 42, padding: "0 16px", borderRadius: 12, border: "none", background: "#FAB008", color: "#0B4644", fontWeight: 800, fontSize: 13.5, cursor: "pointer" },
  ghostBtn: { height: 38, padding: "0 14px", borderRadius: 12, border: "1px solid #D5E0D7", background: "#FFFFFF", color: "#0B4644", fontWeight: 700, fontSize: 13, cursor: "pointer" },
  smallPrimaryBtn: { padding: "7px 12px", borderRadius: 10, border: "none", background: "#0B4644", color: "#FFFDF8", fontWeight: 800, fontSize: 12, cursor: "pointer" },
  smallGreenBtn: { padding: "7px 12px", borderRadius: 10, border: "none", background: "#1B9E5A", color: "#FFFFFF", fontWeight: 800, fontSize: 12.5, cursor: "pointer" },
  smallDangerBtn: { padding: "7px 12px", borderRadius: 10, border: "none", background: "#FEE2E2", color: "#991B1B", fontWeight: 800, fontSize: 12.5, cursor: "pointer" },
  smallGhostBtn: { padding: "7px 11px", borderRadius: 10, border: "1px solid #D5E0D7", background: "#FFFFFF", color: "#0B4644", fontWeight: 700, fontSize: 12, cursor: "pointer" },
  badgeGold: { display: "inline-block", padding: "2px 8px", borderRadius: 999, background: "#FDF3D7", color: "#0B4644", fontSize: 11, fontWeight: 800 },
  badgeGreen: { display: "inline-block", padding: "4px 10px", borderRadius: 999, background: "#E6F4EC", color: "#16684A", fontSize: 12, fontWeight: 800 },
  badgeTrackJamb: { display: "inline-block", padding: "2px 8px", borderRadius: 999, background: "#FEF3C7", color: "#92400E", fontSize: 10.5, fontWeight: 800 },
  badgeTrackJupeb: { display: "inline-block", padding: "2px 8px", borderRadius: 999, background: "#D8F3E5", color: "#0B4644", fontSize: 10.5, fontWeight: 800 },
  badgeNeutral: { display: "inline-block", padding: "2px 8px", borderRadius: 999, background: "#EEF2EE", color: "#56645E", fontSize: 10.5, fontWeight: 800 },
  badgeTest: { display: "inline-block", padding: "2px 7px", borderRadius: 999, background: "#E0E7FF", color: "#3730A3", fontSize: 10.5, fontWeight: 800 },
};
