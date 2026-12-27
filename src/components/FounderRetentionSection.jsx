import React, { useState, useEffect, useCallback, useMemo } from "react";

const PRESETS = [
  { id: "7d", label: "7d" },
  { id: "30d", label: "30d" },
  { id: "90d", label: "90d" },
  { id: "all", label: "All" },
  { id: "custom", label: "Custom" },
];

const STUDENT_BUCKETS = [
  { id: "activeToday", label: "Active Today", countKey: "activeTodayCount", desc: "Finished a real test or study lesson today (Lagos time)." },
  { id: "tookSession", label: "Took a Session", countKey: "tookSessionCount", desc: "Signed up and completed at least 1 real session." },
  { id: "paidOrPro", label: "Paid / Pro", countKey: "paidOrProCount", desc: "Paid via Paystack or currently hold an active CrediQ Pass." },
  { id: "hitNotification", label: "Hit Notification", countKey: "hitNotificationCount", desc: "Turned on push notifications or received a CrediQ notification." },
  { id: "neverActive", label: "Never Started", countKey: "neverActiveCount", desc: "Signed up in this period but have 0 completed sessions." },
  { id: "oneSessionNeverReturned", label: "Tried Once & Left", countKey: "oneSessionNeverReturnedCount", desc: "Finished 1 session and haven't returned since." },
  { id: "recentlyActiveNowInactive", label: "Went Quiet (7d+)", countKey: "recentlyActiveNowInactiveCount", desc: "Studied in the last 30 days, but quiet for 7+ days." },
  { id: "consistentlyActive", label: "Regulars", countKey: "consistentlyActiveCount", desc: "Studied on 2+ days in the last 2 weeks." },
];

const MORE_TABS = [
  { id: "funnel", label: "Drop-off & Tracks" },
  { id: "charts", label: "Charts" },
  { id: "cohorts", label: "Weekly Cohorts" },
  { id: "drivers", label: "Channels & Features" },
];

function fmtPct(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "Waiting";
  return `${Number(val).toFixed(1)}%`;
}

function fmtShortDate(iso) {
  if (!iso) return "—";
  const parts = String(iso).split("-");
  if (parts.length !== 3) return iso;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const m = months[Number(parts[1]) - 1] || parts[1];
  return `${m} ${Number(parts[2])}`;
}

export default function FounderRetentionSection({ apiCall, onSelectStudent, loadingStudent }) {
  const [preset, setPreset] = useState("30d");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [includeTest, setIncludeTest] = useState(false);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [bucket, setBucket] = useState("tookSession");
  const [showMore, setShowMore] = useState(false);
  const [moreTab, setMoreTab] = useState("funnel");
  const [copiedExport, setCopiedExport] = useState(false);

  const handleExportJson = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `crediq-analytics-${meta.startDate || "start"}-to-${meta.endDate || "end"}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopySummary = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
      setCopiedExport(true);
      setTimeout(() => setCopiedExport(false), 2600);
    } catch {
      handleExportJson();
    }
  };

  const loadRetention = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        view: "retention",
        preset,
        includeTest: String(includeTest),
      });
      if (preset === "custom") {
        if (customStart) params.set("startDate", customStart);
        if (customEnd) params.set("endDate", customEnd);
      }
      const res = await apiCall("GET", `/api/admin?${params.toString()}`);
      setData(res);
    } catch (e) {
      setError(e?.message || "Could not load retention analytics.");
    } finally {
      setLoading(false);
    }
  }, [apiCall, preset, customStart, customEnd, includeTest]);

  useEffect(() => {
    if (preset === "custom" && (!customStart || !customEnd)) return;
    loadRetention();
  }, [loadRetention, preset, customStart, customEnd]);

  const meta = data?.meta || {};
  const pulse = data?.pulse || {};
  const ov = data?.overview || {};
  const dailySeries = useMemo(() => (Array.isArray(data?.dailySeries) ? data.dailySeries : []), [data]);
  const weeklyCohorts = useMemo(() => (Array.isArray(data?.weeklyCohorts) ? data.weeklyCohorts : []), [data]);
  const tracks = useMemo(() => (Array.isArray(data?.examTracks?.tracks) ? data.examTracks.tracks : []), [data]);
  const dualTrackActivePeriod = Number(data?.examTracks?.dualTrackActivePeriod || 0);
  const insights = data?.insights || {};
  const pa = data?.productAnalytics || {};
  const vf = data?.visitorFunnel || null;
  const vfSteps = vf?.steps || {};
  const vfSources = Array.isArray(vf?.bySource) ? vf.bySource : [];
  const vfPartnerLinks = Array.isArray(vf?.partnerLinks) ? vf.partnerLinks : [];
  const totalPartnerClicks = Number(vf?.totalPartnerClicks || 0);
  const visitorJourney = [
    { label: "Visited CrediQ", count: Number(vfSteps.site_visit || 0), color: "#64748B" },
    { label: "Started Onboarding", count: Number(vfSteps.onboarding_started || 0), color: "#94A3B8" },
    { label: "Completed Onboarding", count: Number(vfSteps.onboarding_completed || 0), color: "#0284C7" },
    { label: "Signed Up", count: Number(vfSteps.signup_completed || 0), color: "#FAB008" },
    { label: "Saw Home Screen", count: Number(vfSteps.home_viewed || 0), color: "#0E7490" },
    { label: "Started a Test", count: Number(vfSteps.first_test_started || 0), color: "#1B9E5A" },
    { label: "Finished a Test", count: Number(vfSteps.first_test_completed || 0), color: "#0B4644" },
    { label: "Opened Pricing", count: Number(vfSteps.paywall_viewed || 0), color: "#D97706" },
    { label: "Tapped Paystack", count: Number(vfSteps.checkout_started || 0), color: "#073331" },
  ];

  const activeBucketMeta = STUDENT_BUCKETS.find((b) => b.id === bucket) || STUDENT_BUCKETS[0];
  const activeBucketList = Array.isArray(insights[bucket]) ? insights[bucket] : [];

  const funnel = pa.dropoffFunnel || {};
  const registeredInPeriod = Number(funnel.registered || 0);
  const funnelSteps = [
    { label: "Signed up", count: registeredInPeriod, color: "#94A3B8" },
    { label: "Took 1st session", count: Number(funnel.completed_1st_session || 0), color: "#FAB008" },
    { label: "Took 2nd session", count: Number(funnel.completed_2nd_session || 0), color: "#1B9E5A" },
    { label: "Came back another day", count: Number(funnel.returned_2nd_day || 0), color: "#0B4644" },
    { label: "Studied 3+ days", count: Number(funnel.consistent_3plus_days || 0), color: "#073331" },
  ];

  const voluntary = pa.voluntaryReturns || {};
  const scoreImp = pa.scoreImprovement || {};
  const returningFeatures = Array.isArray(pa.returningFeatures) ? pa.returningFeatures : [];
  const channelRetention = Array.isArray(pa.channelRetention) ? pa.channelRetention : [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* ── COMPACT DATE BAR ──────────────────────────────────────────────── */}
      <div style={R.card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {PRESETS.map((p) => {
              const active = preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreset(p.id)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 999,
                    border: `1.5px solid ${active ? "#0B4644" : "#D5E0D7"}`,
                    background: active ? "#0B4644" : "#FFFFFF",
                    color: active ? "#FFFDF8" : "#0B4644",
                    fontWeight: 800,
                    fontSize: 12.5,
                    cursor: "pointer",
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, color: "#56645E", cursor: "pointer" }}>
              <input type="checkbox" checked={includeTest} onChange={(e) => setIncludeTest(e.target.checked)} />
              +Test
            </label>
            {data && (
              <>
                <button type="button" onClick={handleCopySummary} style={R.ghostBtn} title="Copy full analytics JSON to clipboard">
                  {copiedExport ? "Copied ✓" : "Copy Data"}
                </button>
                <button type="button" onClick={handleExportJson} style={R.ghostBtn} title="Download full analytics JSON file">
                  Export JSON
                </button>
              </>
            )}
            <button type="button" onClick={loadRetention} disabled={loading} style={R.primaryBtn}>
              {loading ? "…" : "Refresh"}
            </button>
          </div>
        </div>

        {preset === "custom" && (
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 10 }}>
            <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} style={R.dateInput} aria-label="Start date" />
            <span style={{ fontSize: 12, color: "#56645E", fontWeight: 700 }}>to</span>
            <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} style={R.dateInput} aria-label="End date" />
            <button type="button" disabled={loading || !customStart || !customEnd} onClick={loadRetention} style={R.goldBtn}>
              Apply
            </button>
          </div>
        )}
      </div>

      {error && <div style={R.errorBox}>{error}</div>}
      {loading && !data && <div style={{ ...R.card, textAlign: "center", padding: 30, color: "#56645E", fontWeight: 700 }}>Loading…</div>}

      {data && (
        <>
          {/* ── 1. THE 4 THINGS YOU CHECK EVERY DAY (TAPPABLE!) ───────────── */}
          <div style={R.fourGrid}>
            <PulseTile
              label="Active Today"
              value={pulse.activeToday ?? 0}
              sub={`${pulse.signedUpToday ?? 0} joined today`}
              selected={bucket === "activeToday"}
              accent="#1B9E5A"
              onClick={() => setBucket("activeToday")}
            />
            <PulseTile
              label="Took a Session"
              value={pulse.tookSessionAfterSignup ?? 0}
              sub={`of ${ov.newStudents ?? 0} new (${ov.newStudents > 0 ? Math.round(((pulse.tookSessionAfterSignup || 0) / ov.newStudents) * 100) : 0}%)`}
              selected={bucket === "tookSession"}
              accent="#FAB008"
              onClick={() => setBucket("tookSession")}
            />
            <PulseTile
              label="Paid / Pro"
              value={pulse.paidOrProCount ?? 0}
              sub={`${pulse.paidVerifiedCount ?? 0} paid · active Pro`}
              selected={bucket === "paidOrPro"}
              accent="#0B4644"
              onClick={() => setBucket("paidOrPro")}
            />
            <PulseTile
              label="Hit Notification"
              value={pulse.notifiedCount ?? 0}
              sub={`${pulse.pushEnabledCount ?? 0} push enabled`}
              selected={bucket === "hitNotification"}
              accent="#0E7490"
              onClick={() => setBucket("hitNotification")}
            />
          </div>

          {/* ── 2. SIMPLE RETENTION & ACTIVE STRIP ────────────────────────── */}
          <div style={R.card}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
              <div style={R.cardTitle}>Coming Back &amp; Active</div>
              <span style={{ fontSize: 11.5, color: "#64748B", fontWeight: 700 }}>
                {meta.startDate} → {meta.endDate} (Lagos)
              </span>
            </div>
            <div style={R.compactGrid}>
              <MiniMetric label="Next Day (D1)" value={fmtPct(ov.d1?.rate)} sub={ov.d1?.eligible > 0 ? `${ov.d1.retained}/${ov.d1.eligible}` : "Waiting"} />
              <MiniMetric label="7 Days (D7)" value={fmtPct(ov.d7?.rate)} sub={ov.d7?.eligible > 0 ? `${ov.d7.retained}/${ov.d7.eligible}` : "Waiting"} />
              <MiniMetric label="30 Days (D30)" value={fmtPct(ov.d30?.rate)} sub={ov.d30?.eligible > 0 ? `${ov.d30.retained}/${ov.d30.eligible}` : "Waiting"} />
              <MiniMetric label="This Week" value={ov.wal ?? 0} sub="Active learners" />
              <MiniMetric label="This Month" value={ov.mal ?? 0} sub="Active learners" />
              <MiniMetric label="Came Back" value={ov.returningStudents ?? 0} sub="After signup day" />
            </div>
          </div>

          {/* ── 2B. VISITOR-TO-TEST FUNNEL (CLICKS -> ONBOARDING -> SIGNUP -> TEST) ─ */}
          <div style={R.card}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div>
                <div style={R.cardTitle}>Visitor Journey (Clicks → Onboarding → Signup → Test)</div>
                <div style={R.cardSub}>
                  {totalPartnerClicks > 0 ? `${totalPartnerClicks} tracked partner link clicks · ` : ""}
                  {vf?.trackingStartedAt
                    ? `Live step funnel since ${fmtShortDate(String(vf.trackingStartedAt).slice(0, 10))}`
                    : "Live step tracking active from today forward."}
                </div>
              </div>
            </div>

            {/* Historical & Live Partner Link Clicks -> Signups -> Onboarded -> Finished Test */}
            {vfPartnerLinks.length > 0 && (
              <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: 12, background: "#FFFBF0", border: "1px solid #F5DF9D" }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: "#8A5300", marginBottom: 6 }}>
                  TRACKED LINK CLICKS ({totalPartnerClicks} total)
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {vfPartnerLinks.map((pl) => (
                    <div key={pl.code} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12.5 }}>
                      <strong style={{ color: "#0B4644" }}>{pl.partner_name} ({pl.code})</strong>
                      <span style={{ color: "#56645E", fontWeight: 700 }}>
                        {pl.clicks} clicks → {pl.signups} signups → {pl.onboarded} onboarded → {pl.finished_test} finished test
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {visitorJourney.every((s) => s.count === 0) ? (
              <div style={R.emptyBox}>
                Waiting for first tracked visitors (starts counting every step from today forward).
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
                {visitorJourney.map((step) => {
                  const base = Math.max(1, ...visitorJourney.map((s) => s.count));
                  const pct = Math.round((step.count / base) * 100);
                  return (
                    <div key={step.label}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 800, color: "#0B4644", marginBottom: 3 }}>
                        <span>{step.label}</span>
                        <span>{step.count} ({pct}%)</span>
                      </div>
                      <div style={{ height: 8, borderRadius: 99, background: "#EDF2EE", overflow: "hidden" }}>
                        <div style={{ width: `${pct}%`, height: "100%", borderRadius: 99, background: step.color }} />
                      </div>
                    </div>
                  );
                })}
                {vfSources.length > 0 && (
                  <div style={{ marginTop: 8, paddingTop: 10, borderTop: "1px solid #EDF0EB" }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: "#56645E", marginBottom: 6 }}>Live Funnel by Source</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {vfSources.map((src) => (
                        <div key={src.source} style={R.compactRow}>
                          <strong style={{ fontSize: 12.5, color: "#0B4644" }}>{src.source}</strong>
                          <span style={{ fontSize: 12, color: "#56645E", fontWeight: 700 }}>
                            {src.visited} visited → {src.completed_onboarding} onboarded → {src.signed_up} signed up → {src.finished_test} finished test
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── 3. STUDENT LISTS (TAP ANY CATEGORY, TAP ANY STUDENT) ──────── */}
          <div style={R.card}>
            <div style={R.cardTitle}>Students ({activeBucketMeta.label})</div>
            <div style={R.cardSub}>{activeBucketMeta.desc}</div>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10, marginBottom: 12 }}>
              {STUDENT_BUCKETS.map((b) => {
                const active = bucket === b.id;
                const cnt = insights[b.countKey] ?? 0;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBucket(b.id)}
                    style={{
                      padding: "7px 11px",
                      borderRadius: 10,
                      border: `1.5px solid ${active ? "#0B4644" : "#D5E0D7"}`,
                      background: active ? "#0B4644" : "#F9FAF8",
                      color: active ? "#FFFDF8" : "#0B4644",
                      fontWeight: 800,
                      fontSize: 12,
                      cursor: "pointer",
                    }}
                  >
                    {b.label} ({cnt})
                  </button>
                );
              })}
            </div>

            {activeBucketList.length === 0 ? (
              <div style={R.emptyBox}>No students in &ldquo;{activeBucketMeta.label}&rdquo; right now.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {activeBucketList.map((st) => (
                  <button
                    key={st.learnerId}
                    type="button"
                    disabled={loadingStudent}
                    onClick={() => onSelectStudent && onSelectStudent(st.learnerId)}
                    style={R.studentRowBtn}
                  >
                    <div style={{ textAlign: "left", minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 14, color: "#0B4644", display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
                        <span>{st.displayName || "Scholar"}</span>
                        {Array.isArray(st.tracks) && st.tracks.map((tr) => (
                          <span key={tr} style={R.trackTag}>{tr}</span>
                        ))}
                        {st.isPro && <span style={R.proTag}>PRO</span>}
                        {st.hasPush && <span style={R.pushTag}>PUSH</span>}
                      </div>
                      <div style={{ fontSize: 12, color: "#56645E", marginTop: 2 }}>
                        Joined {fmtShortDate(st.signupDay)} · {st.sessionsCount || 0} session{st.sessionsCount === 1 ? "" : "s"}
                        {st.lastActiveDay ? ` · Last studied ${fmtShortDate(st.lastActiveDay)}` : " · Never studied"}
                      </div>
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 800, color: "#0B4644", flexShrink: 0 }}>Open →</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ── 4. MORE ANALYTICS (COLLAPSIBLE SO SCREEN STAYS CLEAN!) ───── */}
          <div style={R.card}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div>
                <div style={R.cardTitle}>More Analytics</div>
                <div style={R.cardSub}>Drop-off funnel, JAMB vs JUPEB, charts, weekly cohorts &amp; channels</div>
              </div>
              <button type="button" onClick={() => setShowMore((v) => !v)} style={R.ghostBtn}>
                {showMore ? "Hide ▲" : "Show ▼"}
              </button>
            </div>

            {showMore && (
              <div style={{ marginTop: 14 }}>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
                  {MORE_TABS.map((mt) => {
                    const active = moreTab === mt.id;
                    return (
                      <button
                        key={mt.id}
                        type="button"
                        onClick={() => setMoreTab(mt.id)}
                        style={{
                          padding: "7px 12px",
                          borderRadius: 999,
                          border: `1.5px solid ${active ? "#0B4644" : "#D5E0D7"}`,
                          background: active ? "#0B4644" : "#FFFFFF",
                          color: active ? "#FFFDF8" : "#0B4644",
                          fontSize: 12,
                          fontWeight: 800,
                          cursor: "pointer",
                        }}
                      >
                        {mt.label}
                      </button>
                    );
                  })}
                </div>

                {moreTab === "funnel" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <div>
                      <div style={R.innerTitle}>Where New Students Drop Off ({registeredInPeriod} joined)</div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 9, marginTop: 10 }}>
                        {funnelSteps.map((step, i) => {
                          const base = Math.max(1, registeredInPeriod);
                          const pct = registeredInPeriod > 0 ? Math.round((step.count / base) * 100) : 0;
                          return (
                            <div key={step.label}>
                              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 800, color: "#0B4644", marginBottom: 3 }}>
                                <span>{i + 1}. {step.label}</span>
                                <span>{step.count} ({pct}%)</span>
                              </div>
                              <div style={{ height: 9, borderRadius: 99, background: "#EDF2EE", overflow: "hidden" }}>
                                <div style={{ width: `${pct}%`, height: "100%", borderRadius: 99, background: step.color }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div style={R.innerTitle}>
                        JAMB vs JUPEB {dualTrackActivePeriod > 0 ? `(${dualTrackActivePeriod} uses both)` : ""}
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, marginTop: 10 }}>
                        {tracks.map((t) => (
                          <div key={t.track} style={R.innerCard}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                              <strong style={{ fontSize: 15, color: "#0B4644" }}>{t.track}</strong>
                              <span style={R.pill}>{t.enrolledLearners} enrolled</span>
                            </div>
                            <div style={{ fontSize: 12.5, color: "#334740", lineHeight: 1.65 }}>
                              Active: <strong>{t.activeLearnersPeriod}</strong> · Came back: <strong>{t.returningLearnersPeriod}</strong><br />
                              Sessions: <strong>{t.sessionsPeriod}</strong> · Week/Month: <strong>{t.wal} / {t.mal}</strong>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {moreTab === "charts" && (
                  <div style={R.twoCol}>
                    <div style={R.innerCard}>
                      <div style={R.innerTitle}>New vs Returning Learners (Daily)</div>
                      <StackedDailyBarChart series={dailySeries} seriesAKey="newActiveLearners" seriesALabel="Day-0 learners" seriesAColor="#FAB008" seriesBKey="returningLearners" seriesBLabel="Returning" seriesBColor="#0B4644" emptyText="No studying recorded in this range." />
                    </div>
                    <div style={R.innerCard}>
                      <div style={R.innerTitle}>Active Learners Over Time</div>
                      <LineTrendChart series={dailySeries} valueKey="activeLearners" stroke="#0B4644" fill="rgba(11, 70, 68, 0.12)" unit="learners" emptyText="No active days in this range." />
                    </div>
                    <div style={R.innerCard}>
                      <div style={R.innerTitle}>Signups vs Completed Sessions</div>
                      <StackedDailyBarChart series={dailySeries} seriesAKey="newSignups" seriesALabel="Signups" seriesAColor="#94A3B8" seriesBKey="meaningfulSessions" seriesBLabel="Sessions" seriesBColor="#1B9E5A" emptyText="No signups or sessions." />
                    </div>
                    <div style={R.innerCard}>
                      <div style={R.innerTitle}>Retention by Signup Week</div>
                      <CohortRetentionBarChart cohorts={weeklyCohorts} />
                    </div>
                  </div>
                )}

                {moreTab === "cohorts" && (
                  weeklyCohorts.length === 0 ? (
                    <div style={R.emptyBox}>No registrations in this period.</div>
                  ) : (
                    <div style={{ overflowX: "auto" }}>
                      <table style={R.table}>
                        <thead>
                          <tr>
                            <th style={R.th}>Week Joined</th>
                            <th style={R.thRight}>Joined</th>
                            <th style={R.thRight}>Tried</th>
                            <th style={R.thRight}>D1</th>
                            <th style={R.thRight}>D7</th>
                            <th style={R.thRight}>D30</th>
                          </tr>
                        </thead>
                        <tbody>
                          {weeklyCohorts.map((c) => (
                            <tr key={c.cohortWeek} style={{ borderTop: "1px solid #EDF0EB" }}>
                              <td style={R.tdStrong}>Wk {fmtShortDate(c.cohortWeek)}</td>
                              <td style={R.tdRight}>{c.cohortSize}</td>
                              <td style={R.tdRight}>{c.activatedCount}</td>
                              <CohortCell mature={c.d1Mature} rate={c.d1Rate} retained={c.d1Retained} eligible={c.d1Eligible} />
                              <CohortCell mature={c.d7Mature} rate={c.d7Rate} retained={c.d7Retained} eligible={c.d7Eligible} />
                              <CohortCell mature={c.d30Mature} rate={c.d30Rate} retained={c.d30Retained} eligible={c.d30Eligible} />
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                )}

                {moreTab === "drivers" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
                      <div style={R.innerCard}>
                        <div style={{ fontSize: 11.5, fontWeight: 800, color: "#56645E" }}>Unreminded Returns</div>
                        <div style={{ fontSize: 15, fontWeight: 900, color: "#0B4644", marginTop: 4 }}>
                          {voluntary.total_returning_learner_days > 0
                            ? `${voluntary.unreminded_returning_learner_days} of ${voluntary.total_returning_learner_days} days`
                            : "Not enough data yet"}
                        </div>
                      </div>
                      <div style={R.innerCard}>
                        <div style={{ fontSize: 11.5, fontWeight: 800, color: "#56645E" }}>Repeat Score Trend</div>
                        <div style={{ fontSize: 15, fontWeight: 900, color: "#0B4644", marginTop: 4 }}>
                          {Number(scoreImp.eligible_learner_tracks || 0) >= 3
                            ? `${scoreImp.improved_count}/${scoreImp.eligible_learner_tracks} improved (${Number(scoreImp.avg_delta_pct) >= 0 ? "+" : ""}${scoreImp.avg_delta_pct}%)`
                            : `${scoreImp.eligible_learner_tracks || 0} repeat learners`}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div style={R.innerTitle}>Features Bringing Students Back</div>
                      {returningFeatures.length === 0 ? (
                        <div style={R.emptyBox}>No post-signup returning sessions yet.</div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
                          {returningFeatures.map((f) => (
                            <div key={f.feature} style={R.compactRow}>
                              <strong style={{ color: "#0B4644", fontSize: 13 }}>{f.feature}</strong>
                              <span style={{ fontSize: 12.5, color: "#56645E", fontWeight: 700 }}>{f.unique_learners} students · {f.sessions_count} sessions</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div style={R.innerTitle}>Acquisition Channels</div>
                      {channelRetention.length === 0 ? (
                        <div style={R.emptyBox}>No signups in this period.</div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
                          {channelRetention.map((ch) => (
                            <div key={ch.channel} style={R.compactRow}>
                              <strong style={{ color: "#0B4644", fontSize: 13 }}>{ch.channel}</strong>
                              <span style={{ fontSize: 12.5, color: "#56645E", fontWeight: 700 }}>{ch.signups} joined → {ch.activated} tried → {ch.returned} returned</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ── SUB-COMPONENTS ──────────────────────────────────────────────────────── */

function PulseTile({ label, value, sub, selected, accent, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        textAlign: "left",
        fontFamily: "inherit",
        cursor: "pointer",
        borderRadius: 18,
        padding: "14px 15px",
        background: selected ? "#0B4644" : "#FFFFFF",
        color: selected ? "#FFFDF8" : "#0B4644",
        border: selected ? "2px solid #FAB008" : "1px solid #E4E8E3",
        boxShadow: selected ? "0 8px 20px rgba(11, 70, 68, 0.16)" : "0 2px 8px rgba(11, 70, 68, 0.04)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: accent, flexShrink: 0 }} />
        <span style={{ fontSize: 11.5, fontWeight: 800, color: selected ? "rgba(255,253,248,0.82)" : "#56645E" }}>
          {label}
        </span>
      </div>
      <div style={{ fontSize: 28, fontWeight: 900, marginTop: 6, lineHeight: 1.05, color: selected ? "#FAB008" : "#0B4644" }}>
        {value}
      </div>
      <div style={{ fontSize: 11.5, marginTop: 4, color: selected ? "rgba(255,253,248,0.75)" : "#64748B", fontWeight: 600 }}>
        {sub}
      </div>
    </button>
  );
}

function MiniMetric({ label, value, sub }) {
  return (
    <div style={{ background: "#F9FAF8", border: "1px solid #E8ECE7", borderRadius: 12, padding: "10px 11px" }}>
      <div style={{ fontSize: 11, fontWeight: 800, color: "#56645E" }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 900, color: "#0B4644", marginTop: 3 }}>{value}</div>
      <div style={{ fontSize: 11, color: "#7A8981", marginTop: 2 }}>{sub}</div>
    </div>
  );
}

function CohortCell({ mature, rate, retained, eligible }) {
  if (!mature) {
    return <td style={R.tdRight}><span style={R.pendingPill}>Waiting</span></td>;
  }
  const pct = Number(rate || 0);
  const bg = pct >= 30 ? "#D8F3E5" : pct >= 15 ? "#FEF3C7" : pct > 0 ? "#F1F5F9" : "transparent";
  return (
    <td style={{ ...R.tdRight, background: bg, borderRadius: 6 }}>
      <strong style={{ color: "#0B4644" }}>{fmtPct(rate)}</strong>
      <div style={{ fontSize: 10.5, color: "#64748B" }}>{retained}/{eligible}</div>
    </td>
  );
}

function StackedDailyBarChart({ series, seriesAKey, seriesALabel, seriesAColor, seriesBKey, seriesBLabel, seriesBColor, emptyText }) {
  const maxVal = series.reduce((m, d) => Math.max(m, Number(d[seriesAKey] || 0) + Number(d[seriesBKey] || 0)), 0);
  if (!series.length || maxVal === 0) return <div style={R.emptyBox}>{emptyText}</div>;
  const W = 420, H = 145, padL = 26, padB = 20, padT = 8, chartW = W - padL - 8, chartH = H - padB - padT;
  const step = chartW / Math.max(1, series.length);
  const barW = Math.max(3, Math.min(18, step * 0.72));
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: "flex", gap: 12, fontSize: 11, fontWeight: 700, color: "#56645E", marginBottom: 5, flexWrap: "wrap" }}>
        <span><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: seriesAColor, marginRight: 4 }} />{seriesALabel}</span>
        <span><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: seriesBColor, marginRight: 4 }} />{seriesBLabel}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
        {[0, 0.5, 1].map((f) => {
          const y = padT + chartH * (1 - f);
          return <g key={f}><line x1={padL} y1={y} x2={W - 8} y2={y} stroke="#E9EEEA" strokeWidth="1" /><text x={padL - 5} y={y + 3} textAnchor="end" fontSize="9.5" fill="#7A8981">{Math.round(maxVal * f)}</text></g>;
        })}
        {series.map((d, idx) => {
          const a = Number(d[seriesAKey] || 0), b = Number(d[seriesBKey] || 0);
          const hA = (a / maxVal) * chartH, hB = (b / maxVal) * chartH;
          const x = padL + idx * step + (step - barW) / 2;
          const yA = padT + chartH - hA, yB = yA - hB;
          return (
            <g key={d.day}>
              {a > 0 && <rect x={x} y={yA} width={barW} height={hA} rx="2" fill={seriesAColor}><title>{`${d.day}: ${seriesALabel} = ${a}, ${seriesBLabel} = ${b}`}</title></rect>}
              {b > 0 && <rect x={x} y={yB} width={barW} height={hB} rx="2" fill={seriesBColor}><title>{`${d.day}: ${seriesALabel} = ${a}, ${seriesBLabel} = ${b}`}</title></rect>}
            </g>
          );
        })}
        <text x={padL} y={H - 4} fontSize="9.5" fill="#7A8981">{fmtShortDate(series[0]?.day)}</text>
        <text x={W - 8} y={H - 4} textAnchor="end" fontSize="9.5" fill="#7A8981">{fmtShortDate(series[series.length - 1]?.day)}</text>
      </svg>
    </div>
  );
}

function LineTrendChart({ series, valueKey, stroke, fill, unit, emptyText }) {
  const maxVal = series.reduce((m, d) => Math.max(m, Number(d[valueKey] || 0)), 0);
  if (!series.length || maxVal === 0) return <div style={R.emptyBox}>{emptyText}</div>;
  const W = 420, H = 145, padL = 26, padB = 20, padT = 10, chartW = W - padL - 8, chartH = H - padB - padT;
  const pts = series.map((d, idx) => ({
    x: padL + (series.length === 1 ? chartW / 2 : (idx / (series.length - 1)) * chartW),
    y: padT + chartH - (Number(d[valueKey] || 0) / maxVal) * chartH,
    val: Number(d[valueKey] || 0),
    day: d.day,
  }));
  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${(padT + chartH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + chartH).toFixed(1)} Z`;
  return (
    <div style={{ marginTop: 8 }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
        {[0, 0.5, 1].map((f) => {
          const y = padT + chartH * (1 - f);
          return <g key={f}><line x1={padL} y1={y} x2={W - 8} y2={y} stroke="#E9EEEA" strokeWidth="1" /><text x={padL - 5} y={y + 3} textAnchor="end" fontSize="9.5" fill="#7A8981">{Math.round(maxVal * f)}</text></g>;
        })}
        <path d={areaPath} fill={fill} />
        <path d={linePath} fill="none" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        {pts.map((p) => (p.val > 0 ? <circle key={p.day} cx={p.x} cy={p.y} r="3" fill={stroke}><title>{`${p.day}: ${p.val} ${unit}`}</title></circle> : null))}
        <text x={padL} y={H - 4} fontSize="9.5" fill="#7A8981">{fmtShortDate(series[0]?.day)}</text>
        <text x={W - 8} y={H - 4} textAnchor="end" fontSize="9.5" fill="#7A8981">{fmtShortDate(series[series.length - 1]?.day)}</text>
      </svg>
    </div>
  );
}

function CohortRetentionBarChart({ cohorts }) {
  const mature = cohorts.filter((c) => c.d1Mature || c.d7Mature || c.d30Mature).slice(0, 6).reverse();
  if (!mature.length) return <div style={R.emptyBox}>No completed weekly cohorts yet.</div>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 9, marginTop: 8 }}>
      {mature.map((c) => (
        <div key={c.cohortWeek}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, fontWeight: 700, color: "#0B4644", marginBottom: 3 }}>
            <span>Wk {fmtShortDate(c.cohortWeek)} ({c.cohortSize})</span>
            <span style={{ color: "#56645E" }}>D1: {c.d1Mature ? fmtPct(c.d1Rate) : "Waiting"} · D7: {c.d7Mature ? fmtPct(c.d7Rate) : "Waiting"}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            {c.d1Mature && <div style={{ height: 6, borderRadius: 99, background: "#EDF2EE", overflow: "hidden" }}><div style={{ width: `${Math.min(100, Number(c.d1Rate || 0))}%`, height: "100%", background: "#FAB008" }} /></div>}
            {c.d7Mature && <div style={{ height: 6, borderRadius: 99, background: "#EDF2EE", overflow: "hidden" }}><div style={{ width: `${Math.min(100, Number(c.d7Rate || 0))}%`, height: "100%", background: "#1B9E5A" }} /></div>}
          </div>
        </div>
      ))}
    </div>
  );
}

const R = {
  card: { background: "#FFFFFF", border: "1px solid #E4E8E3", borderRadius: 20, padding: 16, boxShadow: "0 2px 10px rgba(11,70,68,0.04)" },
  fourGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 },
  compactGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(115px, 1fr))", gap: 8 },
  twoCol: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: 12 },
  innerCard: { background: "#F9FAF8", border: "1px solid #E8ECE7", borderRadius: 14, padding: 13 },
  innerTitle: { fontSize: 13.5, fontWeight: 800, color: "#0B4644" },
  cardTitle: { fontSize: 15.5, fontWeight: 850, color: "#0B4644" },
  cardSub: { fontSize: 12.5, color: "#56645E", marginTop: 2, lineHeight: 1.4 },
  errorBox: { padding: "12px 14px", borderRadius: 14, background: "#FEF2F2", border: "1px solid #FECACA", color: "#991B1B", fontSize: 13, fontWeight: 700 },
  emptyBox: { marginTop: 8, padding: "16px 12px", borderRadius: 12, background: "#F7F9F6", color: "#64748B", fontSize: 13, textAlign: "center", fontWeight: 600 },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th: { textAlign: "left", padding: "8px 8px", fontSize: 11, fontWeight: 800, color: "#56645E", textTransform: "uppercase" },
  thRight: { textAlign: "right", padding: "8px 8px", fontSize: 11, fontWeight: 800, color: "#56645E", textTransform: "uppercase" },
  tdStrong: { padding: "8px 8px", fontWeight: 800, color: "#0B4644", whiteSpace: "nowrap" },
  tdRight: { padding: "8px 8px", textAlign: "right", color: "#263B35", fontWeight: 600, whiteSpace: "nowrap" },
  pendingPill: { display: "inline-block", padding: "2px 7px", borderRadius: 999, background: "#F1F5F9", color: "#64748B", fontSize: 11, fontWeight: 700 },
  pill: { padding: "2px 8px", borderRadius: 999, background: "#FFFFFF", border: "1px solid rgba(11,70,68,0.12)", fontSize: 11, fontWeight: 800, color: "#0B4644" },
  compactRow: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "9px 11px", borderRadius: 11, background: "#F7F9F6", border: "1px solid #EDF0EB", flexWrap: "wrap" },
  studentRowBtn: { width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "11px 13px", borderRadius: 13, background: "#F9FAF8", border: "1px solid #E4E8E3", cursor: "pointer", fontFamily: "inherit" },
  trackTag: { padding: "2px 7px", borderRadius: 999, background: "#E6F4EC", color: "#0B4644", fontSize: 10.5, fontWeight: 800 },
  proTag: { padding: "2px 7px", borderRadius: 999, background: "#FDF3D7", color: "#8A5300", fontSize: 10, fontWeight: 800 },
  pushTag: { padding: "2px 7px", borderRadius: 999, background: "#E0F2FE", color: "#0369A1", fontSize: 10, fontWeight: 800 },
  primaryBtn: { height: 32, padding: "0 12px", borderRadius: 10, border: "none", background: "#0B4644", color: "#FFFDF8", fontWeight: 800, fontSize: 12, cursor: "pointer" },
  goldBtn: { height: 32, padding: "0 12px", borderRadius: 10, border: "none", background: "#FAB008", color: "#0B4644", fontWeight: 800, fontSize: 12, cursor: "pointer" },
  ghostBtn: { height: 32, padding: "0 11px", borderRadius: 10, border: "1px solid #D5E0D7", background: "#FFFFFF", color: "#0B4644", fontWeight: 700, fontSize: 12, cursor: "pointer" },
  dateInput: { height: 32, borderRadius: 9, border: "1px solid #D5E0D7", padding: "0 8px", fontSize: 12, color: "#0B4644", background: "#FFFFFF" },
};
