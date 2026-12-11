import React, { useEffect, useState, useCallback } from "react";
import supabase from "../config/supabase";

const FOUNDER_EMAIL = "taiwooloyedewrites@gmail.com";

export default function FounderHQScreen({ onExit }) {
  const [session, setSession] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [tab, setTab] = useState("overview"); // overview | users | payments | issues

  // Overview state
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [paystackPing, setPaystackPing] = useState(null);

  // Users state
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [grantEmail, setGrantEmail] = useState("");
  const [grantDays, setGrantDays] = useState(31);

  // Payments state
  const [payments, setPayments] = useState([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [verifyRef, setVerifyRef] = useState("");
  const [verifyEmail, setVerifyEmail] = useState("");

  // Anomalies & Push state
  const [anomalies, setAnomalies] = useState([]);
  const [loadingAnomalies, setLoadingAnomalies] = useState(false);
  const [pushTitle, setPushTitle] = useState("Q misses you! 📚");
  const [pushBody, setPushBody] = useState("5 quick questions today keeps your streak alive.");
  const [pushTestOnly, setPushTestOnly] = useState(true);

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);

  const notify = (msg, kind = "ok") => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 4200);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const s = data?.session || null;
      setSession(s);
      setCheckingAuth(false);
      // Immediately bounce non-founder signed-in users back to student app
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

  useEffect(() => {
    if (!session?.user?.email || session.user.email.toLowerCase() !== FOUNDER_EMAIL) return;
    if (tab === "overview") loadOverview();
    if (tab === "users") loadUsers(userSearch);
    if (tab === "payments") loadPayments();
    if (tab === "issues") loadAnomalies();
  }, [tab, session, loadOverview, loadUsers, loadPayments, loadAnomalies]);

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

  // Auth gate UI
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
          <div style={{ fontSize: 12, fontWeight: 800, color: "#FAB008", letterSpacing: "0.1em" }}>
            CREDIQ FOUNDER HQ
          </div>
          <h2 style={{ margin: "8px 0 10px", fontSize: 22, color: "#0B4644" }}>
            Restricted Access
          </h2>
          <p style={{ fontSize: 14, color: "#56645E", lineHeight: 1.5, marginBottom: 18 }}>
            Sign in with your verified founder account inside the app first, then return to this private URL.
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
        {/* Top Bar */}
        <header style={S.header}>
          <div>
            <div style={S.eyebrow}>PRIVATE SERVER-GATED CONSOLE</div>
            <h1 style={S.title}>
              CrediQ Founder HQ<span style={{ color: "#FAB008" }}>.</span>
            </h1>
            <div style={{ fontSize: 12.5, color: "#56645E", marginTop: 2 }}>
              Signed in as <strong>{session.user.email}</strong>
            </div>
          </div>
          <button type="button" onClick={onExit} style={S.ghostBtn}>
            ← Back to App
          </button>
        </header>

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

        {/* Navigation Tabs */}
        <div style={S.tabRow}>
          {[
            { id: "overview", label: "Overview" },
            { id: "users", label: "Students" },
            { id: "payments", label: "Payments" },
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
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ── TAB 1: OVERVIEW & SYSTEM HEALTH ─────────────────────────────── */}
        {tab === "overview" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={S.kpiGrid}>
              <KpiCard label="Total Students" value={stats.totalStudents ?? "—"} />
              <KpiCard label="Active Paid Passes" value={stats.activePremiumCount ?? "—"} accent />
              <KpiCard
                label="Verified Revenue"
                value={`₦${Number(stats.totalRevenueNgn || 0).toLocaleString()}`}
                accent
              />
              <KpiCard label="Study Sessions" value={stats.totalSessions ?? "—"} />
              <KpiCard label="Question Bank" value={Number(stats.totalQuestions || 0).toLocaleString()} />
              <KpiCard label="Push Devices" value={stats.activePushDevices ?? "—"} />
              <KpiCard label="Cached Notes / AI" value={`${stats.cachedNotes ?? 0} / ${stats.cachedAiExplanations ?? 0}`} />
              <KpiCard label="Open Anomalies" value={stats.openAnomalies ?? "—"} warn={(stats.openAnomalies || 0) > 0} />
            </div>

            <div style={S.card}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
                <div>
                  <div style={S.cardTitle}>Live Backend & Payment Diagnostics</div>
                  <div style={S.cardSub}>Real-time check of Vercel secrets & Paystack connectivity</div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" onClick={loadOverview} disabled={loadingOverview} style={S.ghostBtn}>
                    {loadingOverview ? "Refreshing…" : "Refresh"}
                  </button>
                  <button type="button" onClick={handleTestPaystack} disabled={busy} style={S.goldBtn}>
                    {busy ? "Testing…" : "Ping Paystack Live →"}
                  </button>
                </div>
              </div>

              <div style={S.healthGrid}>
                <HealthPill label="Paystack Key" ok={health.paystackSecretKey} detail={health.paystackMode || "—"} />
                <HealthPill label="Paid Mode" ok={!health.freeLaunchMode} detail={health.freeLaunchMode ? "FREE MODE" : "PAID LIVE"} />
                <HealthPill label="Supabase Admin" ok={health.supabaseServiceRole} detail={health.supabaseServiceRole ? "Connected" : "Missing"} />
                <HealthPill label="Groq AI (120B/70B)" ok={health.groqAi} detail={health.groqAi ? "Ready" : "Missing"} />
                <HealthPill label="Gemini 2.5 AI" ok={health.geminiAi} detail={health.geminiAi ? "Ready" : "Missing"} />
                <HealthPill label="Web Push VAPID" ok={health.vapidPush} detail={health.vapidPush ? "Ready" : "Missing"} />
              </div>

              {paystackPing && (
                <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: "#F4F6F3", fontSize: 13, color: "#0B4644" }}>
                  <strong>Paystack Ping ({paystackPing.mode}):</strong> {paystackPing.ok ? "Connected & responding cleanly" : paystackPing.error || paystackPing.message} · Recent transactions visible: {paystackPing.recentCount}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── TAB 2: STUDENTS & MANUAL PASS CONTROL ───────────────────────── */}
        {tab === "users" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={S.card}>
              <div style={S.cardTitle}>Quick Grant CrediQ Pass (Bank Transfer / VIP / Giveaway)</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                <input
                  value={grantEmail}
                  onChange={(e) => setGrantEmail(e.target.value)}
                  placeholder="Student email (e.g. scholar@gmail.com)"
                  style={{ ...S.input, flex: "1 1 220px" }}
                />
                <select
                  value={grantDays}
                  onChange={(e) => setGrantDays(Number(e.target.value))}
                  style={{ ...S.input, width: 150 }}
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

            <div style={S.card}>
              <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
                <input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search students by name or email…"
                  style={{ ...S.input, flex: 1 }}
                />
                <button type="button" onClick={() => loadUsers(userSearch)} style={S.primaryBtn}>
                  {loadingUsers ? "…" : "Search"}
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {users.map((u) => (
                  <div key={u.id} style={S.rowCard}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 800, color: "#0B4644", fontSize: 15 }}>
                        {u.display_name || "Unnamed Scholar"}{" "}
                        {u.activePass && (
                          <span style={S.badgeGold}>
                            PRO · {u.activePass.expires_at ? new Date(u.activePass.expires_at).toLocaleDateString() : "Lifetime"}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 13, color: "#56645E", wordBreak: "break-all" }}>
                        {u.email || "No email"} · {u.learner_group || u.course || "Student"}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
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
                ))}
                {!loadingUsers && users.length === 0 && (
                  <div style={{ textAlign: "center", color: "#56645E", padding: 20 }}>No students found.</div>
                )}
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

        {/* ── TAB 4: CONTENT ANOMALIES & PUSH BROADCAST ───────────────────── */}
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
      </div>
    </div>
  );
}

function KpiCard({ label, value, accent = false, warn = false }) {
  return (
    <div
      style={{
        background: accent ? "#0B4644" : "#FFFFFF",
        color: accent ? "#FFFDF8" : "#0B4644",
        borderRadius: 18,
        padding: "16px 18px",
        border: warn ? "1.5px solid #F59E0B" : "1px solid #E4E8E3",
      }}
    >
      <div style={{ fontSize: 11.5, fontWeight: 700, opacity: accent ? 0.78 : 0.68, textTransform: "uppercase", letterSpacing: "0.06em" }}>
        {label}
      </div>
      <div style={{ fontSize: 24, fontWeight: 800, marginTop: 6, color: accent ? "#FAB008" : "#0B4644" }}>
        {value}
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
    padding: "20px 16px 48px",
  },
  wrap: { maxWidth: 860, margin: "0 auto" },
  centerBox: { textAlign: "center", paddingTop: 120, fontWeight: 700, color: "#0B4644" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 18, flexWrap: "wrap" },
  eyebrow: { fontSize: 11, fontWeight: 800, letterSpacing: "0.1em", color: "#1B9E5A" },
  title: { margin: "2px 0 0", fontSize: 28, fontWeight: 800, letterSpacing: "-0.03em", color: "#0B4644" },
  tabRow: { display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" },
  tabBtn: { padding: "10px 16px", borderRadius: 999, border: "1px solid #D5E0D7", fontWeight: 800, fontSize: 13.5, cursor: "pointer" },
  kpiGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 },
  healthGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 },
  card: { background: "#FFFFFF", border: "1px solid #E4E8E3", borderRadius: 20, padding: 18, boxShadow: "0 2px 10px rgba(11,70,68,0.04)" },
  cardTitle: { fontSize: 16, fontWeight: 800, color: "#0B4644" },
  cardSub: { fontSize: 13, color: "#56645E", marginTop: 2 },
  rowCard: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 14, background: "#F9FAF8", border: "1px solid #E4E8E3" },
  input: { height: 42, borderRadius: 12, border: "1px solid #D5E0D7", padding: "0 12px", fontSize: 14, color: "#0B4644", background: "#FFFFFF", outline: "none" },
  primaryBtn: { height: 42, padding: "0 16px", borderRadius: 12, border: "none", background: "#0B4644", color: "#FFFDF8", fontWeight: 800, fontSize: 13.5, cursor: "pointer" },
  goldBtn: { height: 42, padding: "0 16px", borderRadius: 12, border: "none", background: "#FAB008", color: "#0B4644", fontWeight: 800, fontSize: 13.5, cursor: "pointer" },
  ghostBtn: { height: 38, padding: "0 14px", borderRadius: 12, border: "1px solid #D5E0D7", background: "#FFFFFF", color: "#0B4644", fontWeight: 700, fontSize: 13, cursor: "pointer" },
  smallGreenBtn: { padding: "7px 12px", borderRadius: 10, border: "none", background: "#1B9E5A", color: "#FFFFFF", fontWeight: 800, fontSize: 12.5, cursor: "pointer" },
  smallDangerBtn: { padding: "7px 12px", borderRadius: 10, border: "none", background: "#FEE2E2", color: "#991B1B", fontWeight: 800, fontSize: 12.5, cursor: "pointer" },
  badgeGold: { display: "inline-block", marginLeft: 6, padding: "2px 8px", borderRadius: 999, background: "#FDF3D7", color: "#0B4644", fontSize: 11, fontWeight: 800 },
  badgeGreen: { display: "inline-block", padding: "4px 10px", borderRadius: 999, background: "#E6F4EC", color: "#16684A", fontSize: 12, fontWeight: 800 },
};
