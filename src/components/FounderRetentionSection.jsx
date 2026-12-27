import React, { useState, useEffect, useCallback, useMemo } from "react";

const PRESETS = [
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "90d", label: "Last 90 days" },
  { id: "all", label: "All time" },
  { id: "custom", label: "Custom" },
];

const INSIGHT_TABS = [
  { id: "neverActive", label: "Registered, Never Active", countKey: "neverActiveCount", desc: "Registered in the selected period but have 0 completed meaningful learning activities." },
  { id: "oneSessionNeverReturned", label: "1 Session, Never Returned", countKey: "oneSessionNeverReturnedCount", desc: "Completed exactly 1 meaningful session and have not returned on any later day." },
  { id: "recentlyActiveNowInactive", label: "Recently Active → Inactive", countKey: "recentlyActiveNowInactiveCount", desc: "Were active within the last 30 days, but have been quiet for 7+ days." },
  { id: "consistentlyActive", label: "Consistently Active", countKey: "consistentlyActiveCount", desc: "Completed meaningful learning on 2+ distinct Lagos days in the last 14 days (or 3+ days in period)." },
];

function fmtPct(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "—";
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
  const [insightTab, setInsightTab] = useState("neverActive");
  const [showMethod, setShowMethod] = useState(false);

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
  const ov = data?.overview || {};
  const dailySeries = useMemo(() => (Array.isArray(data?.dailySeries) ? data.dailySeries : []), [data]);
  const weeklyCohorts = useMemo(() => (Array.isArray(data?.weeklyCohorts) ? data.weeklyCohorts : []), [data]);
  const tracks = useMemo(() => (Array.isArray(data?.examTracks?.tracks) ? data.examTracks.tracks : []), [data]);
  const dualTrackActivePeriod = Number(data?.examTracks?.dualTrackActivePeriod || 0);
  const insights = data?.insights || {};
  const pa = data?.productAnalytics || {};

  const activeInsightMeta = INSIGHT_TABS.find((t) => t.id === insightTab) || INSIGHT_TABS[0];
  const activeInsightList = Array.isArray(insights[insightTab]) ? insights[insightTab] : [];

  const funnel = pa.dropoffFunnel || {};
  const funnelSteps = [
    { label: "Registered (Period)", count: Number(funnel.registered || 0) },
    { label: "1st Meaningful Session", count: Number(funnel.completed_1st_session || 0) },
    { label: "2nd Meaningful Session", count: Number(funnel.completed_2nd_session || 0) },
    { label: "Returned on 2nd Day", count: Number(funnel.returned_2nd_day || 0) },
    { label: "3+ Active Days", count: Number(funnel.consistent_3plus_days || 0) },
  ];

  const voluntary = pa.voluntaryReturns || {};
  const scoreImp = pa.scoreImprovement || {};
  const returningFeatures = Array.isArray(pa.returningFeatures) ? pa.returningFeatures : [];
  const channelRetention = Array.isArray(pa.channelRetention) ? pa.channelRetention : [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* ── DATE FILTER & METHODOLOGY HEADER ──────────────────────────────── */}
      <div style={R.card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div>
            <div style={R.cardTitle}>Student Retention &amp; Engagement</div>
            <div style={R.cardSub}>
              Truthful cohort &amp; active-learner analytics based on real Supabase records · Timezone:{" "}
              <strong>{meta.timezone || "Africa/Lagos"}</strong>
              {meta.startDate && meta.endDate ? ` (${meta.startDate} → ${meta.endDate})` : ""}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700, color: "#475953", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={includeTest}
                onChange={(e) => setIncludeTest(e.target.checked)}
              />
              Include test accounts ({meta.excludedTestAccounts ?? 0})
            </label>
            <button type="button" onClick={() => setShowMethod((v) => !v)} style={R.ghostBtn}>
              {showMethod ? "Hide Definitions" : "Definitions"}
            </button>
            <button type="button" onClick={loadRetention} disabled={loading} style={R.primaryBtn}>
              {loading ? "Loading…" : "Refresh"}
            </button>
          </div>
        </div>

        {/* Date preset pills */}
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginTop: 14, alignItems: "center" }}>
          {PRESETS.map((p) => {
            const active = preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPreset(p.id)}
                style={{
                  padding: "7px 13px",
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
          {preset === "custom" && (
            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                style={R.dateInput}
                aria-label="Start date"
              />
              <span style={{ fontSize: 12, color: "#56645E", fontWeight: 700 }}>to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                style={R.dateInput}
                aria-label="End date"
              />
              <button
                type="button"
                disabled={loading || !customStart || !customEnd}
                onClick={loadRetention}
                style={R.goldBtn}
              >
                Apply
              </button>
            </div>
          )}
        </div>

        {/* Truthful data-boundary callout */}
        {meta.earliestReliableActivityDay && (
          <div style={R.infoBanner}>
            <strong>Data integrity note:</strong> Completed CBT/practice/theory sessions have reliable timestamps starting{" "}
            <strong>{meta.earliestReliableActivityDay}</strong>. Study lesson completions are tracked going forward in{" "}
            <code>learner_activity_events</code>.{" "}
            {Number(meta.legacyFirebaseProfiles || 0) > 0 && (
              <>
                ({meta.legacyFirebaseProfiles} legacy Firebase profiles from May–Aug 2026 did not migrate historical sessions;{" "}
                <strong>{meta.nativeSupabaseProfiles}</strong> native Supabase students are tracked end-to-end.)
              </>
            )}
          </div>
        )}

        {showMethod && (
          <div style={R.methodBox}>
            <div><strong>Meaningful Learning Activity:</strong> Only completed CBT/practice/mock/theory sessions (<code>learning_sessions.status = &apos;completed&apos;</code>) and deduplicated meaningful learning events (<code>learner_activity_events</code>). Passive app opens, logins, and incomplete sessions are excluded.</div>
            <div style={{ marginTop: 6 }}><strong>Consistent Bounded Cohort Windows ({meta.timezone || "Africa/Lagos"}):</strong></div>
            <ul style={{ margin: "4px 0 0 18px", padding: 0, lineHeight: 1.55 }}>
              <li><strong>Day 1 Retention:</strong> % of mature students (<code>signup_day ≤ today - 1</code>) who complete meaningful activity on <code>signup_day + 1</code>.</li>
              <li><strong>Day 7 Retention:</strong> % of mature students (<code>signup_day ≤ today - 7</code>) who return within <code>[signup_day + 1 .. signup_day + 7]</code>.</li>
              <li><strong>Day 30 Retention:</strong> % of mature students (<code>signup_day ≤ today - 30</code>) who return within <code>[signup_day + 1 .. signup_day + 30]</code>.</li>
              <li><strong>DAL / WAL / MAL:</strong> Unique <code>learner_id</code>s with meaningful learning activity on the period end day (1d), trailing 7 days, or trailing 30 days.</li>
            </ul>
          </div>
        )}
      </div>

      {/* ── ERROR / LOADING STATES ────────────────────────────────────────── */}
      {error && (
        <div style={R.errorBox}>
          <strong>Could not load retention analytics:</strong> {error}
        </div>
      )}

      {loading && !data && (
        <div style={{ ...R.card, textAlign: "center", padding: 36, color: "#56645E", fontWeight: 700 }}>
          Calculating real retention cohorts in Africa/Lagos timezone…
        </div>
      )}

      {data && (
        <>
          {/* ── OVERVIEW RETENTION & ACTIVE LEARNER CARDS ─────────────────── */}
          <div style={R.kpiGrid}>
            <MetricCard
              label="Day 1 Retention"
              value={fmtPct(ov.d1?.rate)}
              sub={
                ov.d1?.eligible > 0
                  ? `${ov.d1.retained} of ${ov.d1.eligible} mature`
                  : "No mature D1 cohort in range"
              }
              tip="Students who returned with meaningful learning on the day after signup (signup_day + 1)."
              highlight
            />
            <MetricCard
              label="Day 7 Retention"
              value={fmtPct(ov.d7?.rate)}
              sub={
                ov.d7?.eligible > 0
                  ? `${ov.d7.retained} of ${ov.d7.eligible} mature`
                  : "Cohort still maturing (< 7d)"
              }
              tip="Students who returned with meaningful learning within days 1–7 after signup. Immature cohorts excluded."
              highlight
            />
            <MetricCard
              label="Day 30 Retention"
              value={fmtPct(ov.d30?.rate)}
              sub={
                ov.d30?.eligible > 0
                  ? `${ov.d30.retained} of ${ov.d30.eligible} mature`
                  : "Cohort still maturing (< 30d)"
              }
              tip="Students who returned with meaningful learning within days 1–30 after signup. Immature cohorts excluded."
              highlight
            />
            <MetricCard
              label="DAL (Daily Active)"
              value={ov.dal ?? 0}
              sub={`On ${meta.endDate || "today"} (Lagos)`}
              tip="Unique learners with meaningful learning activity on the period end date."
            />
            <MetricCard
              label="WAL (Weekly Active)"
              value={ov.wal ?? 0}
              sub="Trailing 7 Lagos days"
              tip="Unique learners with meaningful learning activity in the last 7 Lagos days."
            />
            <MetricCard
              label="MAL (Monthly Active)"
              value={ov.mal ?? 0}
              sub="Trailing 30 Lagos days"
              tip="Unique learners with meaningful learning activity in the last 30 Lagos days."
            />
          </div>

          <div style={R.kpiGrid}>
            <MetricCard
              label="Total Registered"
              value={Number(ov.totalRegisteredStudents || 0).toLocaleString()}
              sub={`${meta.nativeSupabaseProfiles ?? 0} native · ${meta.legacyFirebaseProfiles ?? 0} legacy`}
              tip="All unique non-test registered learner profiles in Supabase."
            />
            <MetricCard
              label="New Students (Period)"
              value={ov.newStudents ?? 0}
              sub={`${meta.startDate} → ${meta.endDate}`}
              tip="Unique students who registered during the selected Lagos date range."
            />
            <MetricCard
              label="Returning Students"
              value={ov.returningStudents ?? 0}
              sub="Active after signup day"
              tip="Unique learners who performed meaningful activity during the period on a day strictly after their signup day."
            />
            <MetricCard
              label="Avg Sessions / Active"
              value={ov.avgSessionsPerActive ?? 0}
              sub={`${ov.sessionsInPeriod ?? 0} sessions / ${ov.activeInPeriod ?? 0} active`}
              tip="Average deduplicated meaningful learning sessions per active student in the selected period."
            />
            <MetricCard
              label="Avg Active Days / Active"
              value={ov.avgActiveDaysPerActive ?? 0}
              sub="Distinct Lagos days"
              tip="Average number of distinct calendar days each active student studied during the selected period."
            />
          </div>

          {/* ── CHARTS (2x2 GRID, REAL DATA ONLY) ─────────────────────────── */}
          <div style={R.twoCol}>
            {/* Chart 1: Daily New Active vs Returning Learners */}
            <div style={R.card}>
              <div style={R.cardTitle}>Daily New vs Returning Learners</div>
              <div style={R.cardSub}>Meaningful learners split by signup-day (new) vs post-signup-day (returning)</div>
              <StackedDailyBarChart
                series={dailySeries}
                seriesAKey="newActiveLearners"
                seriesALabel="New Active (Day 0)"
                seriesAColor="#FAB008"
                seriesBKey="returningLearners"
                seriesBLabel="Returning (> Day 0)"
                seriesBColor="#0B4644"
                emptyText="No meaningful learner activity recorded in this date range yet."
              />
            </div>

            {/* Chart 2: Active Learners Over Time */}
            <div style={R.card}>
              <div style={R.cardTitle}>Active Learners Over Time</div>
              <div style={R.cardSub}>Unique learners completing meaningful activity per Lagos calendar day</div>
              <LineTrendChart
                series={dailySeries}
                valueKey="activeLearners"
                stroke="#0B4644"
                fill="rgba(11, 70, 68, 0.12)"
                unit="learners"
                emptyText="No active learner days recorded in this date range yet."
              />
            </div>

            {/* Chart 3: Retention by Signup Cohort */}
            <div style={R.card}>
              <div style={R.cardTitle}>Retention by Signup Cohort</div>
              <div style={R.cardSub}>Mature weekly cohorts only (immature windows omitted to avoid distortion)</div>
              <CohortRetentionBarChart cohorts={weeklyCohorts} />
            </div>

            {/* Chart 4: Engagement Trends */}
            <div style={R.card}>
              <div style={R.cardTitle}>Engagement Trends (Sessions vs Signups)</div>
              <div style={R.cardSub}>Daily meaningful learning sessions compared against daily new registrations</div>
              <StackedDailyBarChart
                series={dailySeries}
                seriesAKey="newSignups"
                seriesALabel="New Signups"
                seriesAColor="#94A3B8"
                seriesBKey="meaningfulSessions"
                seriesBLabel="Meaningful Sessions"
                seriesBColor="#1B9E5A"
                emptyText="No signups or meaningful sessions in this period."
              />
            </div>
          </div>

          {/* ── WEEKLY SIGNUP COHORT TABLE ────────────────────────────────── */}
          <div style={R.card}>
            <div style={R.cardTitle}>Weekly Signup Cohort Analysis</div>
            <div style={R.cardSub}>
              Grouped by registration week (Monday start, Africa/Lagos). Cells marked <strong>Pending</strong> have not yet completed their 7-day or 30-day window.
            </div>
            {weeklyCohorts.length === 0 ? (
              <div style={R.emptyBox}>No registrations in this selected period.</div>
            ) : (
              <div style={{ overflowX: "auto", marginTop: 12 }}>
                <table style={R.table}>
                  <thead>
                    <tr>
                      <th style={R.th}>Signup Week</th>
                      <th style={R.thRight}>Students</th>
                      <th style={R.thRight}>Activated</th>
                      <th style={R.thRight}>Day 1</th>
                      <th style={R.thRight}>Day 7</th>
                      <th style={R.thRight}>Day 30</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weeklyCohorts.map((c) => (
                      <tr key={c.cohortWeek} style={{ borderTop: "1px solid #EDF0EB" }}>
                        <td style={R.tdStrong}>{fmtShortDate(c.cohortWeek)} ({c.cohortWeek})</td>
                        <td style={R.tdRight}>{c.cohortSize}</td>
                        <td style={R.tdRight}>
                          {c.activatedCount}{" "}
                          <span style={{ color: "#64748B", fontSize: 11.5 }}>
                            ({c.cohortSize > 0 ? Math.round((c.activatedCount / c.cohortSize) * 100) : 0}%)
                          </span>
                        </td>
                        <CohortCell mature={c.d1Mature} rate={c.d1Rate} retained={c.d1Retained} eligible={c.d1Eligible} />
                        <CohortCell mature={c.d7Mature} rate={c.d7Rate} retained={c.d7Retained} eligible={c.d7Eligible} />
                        <CohortCell mature={c.d30Mature} rate={c.d30Rate} retained={c.d30Retained} eligible={c.d30Eligible} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* ── EXAM TRACK BREAKDOWN (JAMB VS JUPEB) ─────────────────────── */}
          <div style={R.card}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div>
                <div style={R.cardTitle}>Exam Track Breakdown (JAMB vs JUPEB)</div>
                <div style={R.cardSub}>
                  Platform-wide unique totals deduplicate dual-track learners. Dual-track learners active in this period:{" "}
                  <strong>{dualTrackActivePeriod}</strong>.
                </div>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12, marginTop: 14 }}>
              {tracks.map((t) => (
                <div
                  key={t.track}
                  style={{
                    borderRadius: 16,
                    padding: 16,
                    background: t.track === "JUPEB" ? "#F3FAF6" : "#FFFBF0",
                    border: `1px solid ${t.track === "JUPEB" ? "#C5E4D3" : "#F5DF9D"}`,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                    <span style={{ fontWeight: 900, fontSize: 16, color: "#0B4644" }}>{t.track}</span>
                    <span style={R.pill}>{t.enrolledLearners} enrolled paths</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <MiniStat label="Active (Period)" value={t.activeLearnersPeriod} />
                    <MiniStat label="Returning (Period)" value={t.returningLearnersPeriod} />
                    <MiniStat label="Sessions (Period)" value={t.sessionsPeriod} />
                    <MiniStat label="WAL / MAL" value={`${t.wal} / ${t.mal}`} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── PRODUCT ANALYTICS INSIGHTS (THE 7 FOUNDER QUESTIONS) ─────── */}
          <div style={R.twoCol}>
            {/* Drop-off Funnel + Voluntary Returns */}
            <div style={R.card}>
              <div style={R.cardTitle}>Activation &amp; Drop-off Funnel</div>
              <div style={R.cardSub}>Where students registered in this period stop using CrediQ</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 9, marginTop: 14 }}>
                {funnelSteps.map((step) => {
                  const base = Math.max(1, funnelSteps[0].count);
                  const pct = funnelSteps[0].count > 0 ? Math.round((step.count / base) * 100) : 0;
                  return (
                    <div key={step.label}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 700, color: "#0B4644", marginBottom: 4 }}>
                        <span>{step.label}</span>
                        <span>{step.count} ({pct}%)</span>
                      </div>
                      <div style={{ height: 9, borderRadius: 99, background: "#EDF2EE", overflow: "hidden" }}>
                        <div style={{ width: `${pct}%`, height: "100%", borderRadius: 99, background: "#0B4644", transition: "width 240ms ease" }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid #EDF0EB", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div style={R.subBox}>
                  <div style={R.subBoxLabel}>Voluntary (Unreminded) Returns</div>
                  <div style={R.subBoxVal}>
                    {voluntary.total_returning_learner_days > 0
                      ? `${voluntary.unreminded_returning_learner_days} / ${voluntary.total_returning_learner_days} days`
                      : "Needs more data"}
                  </div>
                  <div style={R.subBoxHint}>Returning learner-days with no push/in-app reminder in the prior 24h</div>
                </div>
                <div style={R.subBox}>
                  <div style={R.subBoxLabel}>Practice → Score Trend</div>
                  <div style={R.subBoxVal}>
                    {Number(scoreImp.eligible_learner_tracks || 0) >= 3
                      ? `${scoreImp.improved_count}/${scoreImp.eligible_learner_tracks} improved (${Number(scoreImp.avg_delta_pct) >= 0 ? "+" : ""}${scoreImp.avg_delta_pct}%)`
                      : `${scoreImp.eligible_learner_tracks || 0} repeat learners (small sample)`}
                  </div>
                  <div style={R.subBoxHint}>Compares 1st vs latest scored session accuracy in the same exam track</div>
                </div>
              </div>
            </div>

            {/* Returning Features + Acquisition Channels */}
            <div style={R.card}>
              <div style={R.cardTitle}>Features Bringing Students Back</div>
              <div style={R.cardSub}>Meaningful activities completed by students on days after signup</div>
              {returningFeatures.length === 0 ? (
                <div style={R.emptyBox}>No post-signup returning activities recorded in this period yet.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
                  {returningFeatures.map((f) => (
                    <div key={f.feature} style={R.compactRow}>
                      <span style={{ fontWeight: 800, color: "#0B4644", fontSize: 13 }}>{f.feature}</span>
                      <span style={{ fontSize: 12.5, color: "#56645E", fontWeight: 700 }}>
                        {f.unique_learners} learner{f.unique_learners === 1 ? "" : "s"} · {f.sessions_count} session{f.sessions_count === 1 ? "" : "s"}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid #EDF0EB" }}>
                <div style={{ ...R.cardTitle, fontSize: 14.5 }}>Acquisition Channel Retention</div>
                <div style={R.cardSub}>Signups in period → Activated → Returned on a later day</div>
                {channelRetention.length === 0 ? (
                  <div style={R.emptyBox}>No channel signups in this period.</div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 7, marginTop: 10 }}>
                    {channelRetention.map((ch) => {
                      const retPct = ch.signups > 0 ? Math.round((ch.returned / ch.signups) * 100) : 0;
                      return (
                        <div key={ch.channel} style={R.compactRow}>
                          <span style={{ fontWeight: 800, color: "#0B4644", fontSize: 13 }}>{ch.channel}</span>
                          <span style={{ fontSize: 12.5, color: "#56645E", fontWeight: 700 }}>
                            {ch.signups} signups · {ch.activated} active · {ch.returned} returned ({retPct}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ── STUDENT ACTIVITY INSIGHTS (4 SEGMENTS, PRIVACY-SAFE) ──────── */}
          <div style={R.card}>
            <div style={R.cardTitle}>Student Activity Insights</div>
            <div style={R.cardSub}>
              Click any student to open their full Founder HQ profile. Email/WhatsApp are omitted here for privacy.
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
              {INSIGHT_TABS.map((t) => {
                const active = insightTab === t.id;
                const cnt = insights[t.countKey] ?? 0;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setInsightTab(t.id)}
                    style={{
                      padding: "8px 13px",
                      borderRadius: 12,
                      border: `1.5px solid ${active ? "#0B4644" : "#D5E0D7"}`,
                      background: active ? "#0B4644" : "#F9FAF8",
                      color: active ? "#FFFDF8" : "#0B4644",
                      fontWeight: 800,
                      fontSize: 12.5,
                      cursor: "pointer",
                    }}
                  >
                    {t.label} ({cnt})
                  </button>
                );
              })}
            </div>

            <div style={{ fontSize: 12.5, color: "#56645E", marginTop: 10, marginBottom: 12 }}>
              {activeInsightMeta.desc}
            </div>

            {activeInsightList.length === 0 ? (
              <div style={R.emptyBox}>No students currently in this segment.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {activeInsightList.map((st) => (
                  <button
                    key={st.learnerId}
                    type="button"
                    disabled={loadingStudent}
                    onClick={() => onSelectStudent && onSelectStudent(st.learnerId)}
                    style={R.studentRowBtn}
                  >
                    <div style={{ textAlign: "left", minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 14, color: "#0B4644", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <span>{st.displayName || "Scholar"}</span>
                        {Array.isArray(st.tracks) && st.tracks.map((tr) => (
                          <span key={tr} style={R.trackTag}>{tr}</span>
                        ))}
                      </div>
                      <div style={{ fontSize: 12, color: "#56645E", marginTop: 2 }}>
                        Joined {st.signupDay || "—"} · {st.sessionsCount || 0} session{st.sessionsCount === 1 ? "" : "s"} · {st.activeDays || 0} active day{st.activeDays === 1 ? "" : "s"}
                        {st.lastActiveDay ? ` · Last active ${st.lastActiveDay}` : " · Never active"}
                      </div>
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 800, color: "#0B4644", flexShrink: 0 }}>
                      Open Profile →
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ── SUB-COMPONENTS ──────────────────────────────────────────────────────── */

function MetricCard({ label, value, sub, tip, highlight = false }) {
  return (
    <div
      title={tip}
      style={{
        background: highlight ? "#0B4644" : "#FFFFFF",
        color: highlight ? "#FFFDF8" : "#0B4644",
        borderRadius: 18,
        padding: "15px 16px",
        border: highlight ? "1px solid rgba(250, 176, 8, 0.35)" : "1px solid #E4E8E3",
        boxShadow: "0 2px 10px rgba(11, 70, 68, 0.04)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
        <span style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em", color: highlight ? "rgba(255,253,248,0.78)" : "#56645E" }}>
          {label}
        </span>
        {tip && (
          <span
            title={tip}
            style={{
              fontSize: 10.5,
              fontWeight: 800,
              width: 17,
              height: 17,
              borderRadius: "50%",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              background: highlight ? "rgba(255,255,255,0.14)" : "#EDF2EE",
              color: highlight ? "#FAB008" : "#0B4644",
              cursor: "help",
              flexShrink: 0,
            }}
          >
            ?
          </span>
        )}
      </div>
      <div style={{ fontSize: 25, fontWeight: 900, marginTop: 6, color: highlight ? "#FAB008" : "#0B4644", lineHeight: 1.1 }}>
        {value}
      </div>
      {sub && (
        <div style={{ fontSize: 11.5, marginTop: 5, color: highlight ? "rgba(255,253,248,0.74)" : "#64748B", fontWeight: 600 }}>
          {sub}
        </div>
      )}
    </div>
  );
}

function MiniStat({ label, value }) {
  return (
    <div style={{ background: "#FFFFFF", borderRadius: 12, padding: "9px 11px", border: "1px solid rgba(11,70,68,0.08)" }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "#56645E" }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 900, color: "#0B4644", marginTop: 2 }}>{value}</div>
    </div>
  );
}

function CohortCell({ mature, rate, retained, eligible }) {
  if (!mature) {
    return (
      <td style={R.tdRight}>
        <span style={R.pendingPill} title="Cohort has not completed this retention window yet">
          Pending
        </span>
      </td>
    );
  }
  const pct = Number(rate || 0);
  const bg = pct >= 30 ? "#D8F3E5" : pct >= 15 ? "#FEF3C7" : pct > 0 ? "#F1F5F9" : "transparent";
  return (
    <td style={{ ...R.tdRight, background: bg, borderRadius: 6 }} title={`${retained} of ${eligible} students retained`}>
      <strong style={{ color: "#0B4644" }}>{fmtPct(rate)}</strong>
      <div style={{ fontSize: 10.5, color: "#64748B" }}>{retained}/{eligible}</div>
    </td>
  );
}

function StackedDailyBarChart({ series, seriesAKey, seriesALabel, seriesAColor, seriesBKey, seriesBLabel, seriesBColor, emptyText }) {
  const maxVal = series.reduce((m, d) => Math.max(m, Number(d[seriesAKey] || 0) + Number(d[seriesBKey] || 0)), 0);
  if (!series.length || maxVal === 0) {
    return <div style={R.emptyBox}>{emptyText}</div>;
  }

  const W = 440;
  const H = 160;
  const padL = 28;
  const padB = 22;
  const padT = 10;
  const chartW = W - padL - 8;
  const chartH = H - padB - padT;
  const step = chartW / Math.max(1, series.length);
  const barW = Math.max(3, Math.min(18, step * 0.72));

  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ display: "flex", gap: 14, fontSize: 11.5, fontWeight: 700, color: "#56645E", marginBottom: 6, flexWrap: "wrap" }}>
        <span><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: seriesAColor, marginRight: 5 }} />{seriesALabel}</span>
        <span><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: seriesBColor, marginRight: 5 }} />{seriesBLabel}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
        {[0, 0.5, 1].map((f) => {
          const y = padT + chartH * (1 - f);
          const lbl = Math.round(maxVal * f);
          return (
            <g key={f}>
              <line x1={padL} y1={y} x2={W - 8} y2={y} stroke="#E9EEEA" strokeWidth="1" />
              <text x={padL - 5} y={y + 3} textAnchor="end" fontSize="9.5" fill="#7A8981">{lbl}</text>
            </g>
          );
        })}
        {series.map((d, idx) => {
          const a = Number(d[seriesAKey] || 0);
          const b = Number(d[seriesBKey] || 0);
          const hA = (a / maxVal) * chartH;
          const hB = (b / maxVal) * chartH;
          const x = padL + idx * step + (step - barW) / 2;
          const yA = padT + chartH - hA;
          const yB = yA - hB;
          return (
            <g key={d.day}>
              {a > 0 && (
                <rect x={x} y={yA} width={barW} height={hA} rx="2" fill={seriesAColor}>
                  <title>{`${d.day}: ${seriesALabel} = ${a}, ${seriesBLabel} = ${b}`}</title>
                </rect>
              )}
              {b > 0 && (
                <rect x={x} y={yB} width={barW} height={hB} rx="2" fill={seriesBColor}>
                  <title>{`${d.day}: ${seriesALabel} = ${a}, ${seriesBLabel} = ${b}`}</title>
                </rect>
              )}
            </g>
          );
        })}
        <text x={padL} y={H - 5} fontSize="9.5" fill="#7A8981">{fmtShortDate(series[0]?.day)}</text>
        <text x={W - 8} y={H - 5} textAnchor="end" fontSize="9.5" fill="#7A8981">{fmtShortDate(series[series.length - 1]?.day)}</text>
      </svg>
    </div>
  );
}

function LineTrendChart({ series, valueKey, stroke, fill, unit, emptyText }) {
  const maxVal = series.reduce((m, d) => Math.max(m, Number(d[valueKey] || 0)), 0);
  if (!series.length || maxVal === 0) {
    return <div style={R.emptyBox}>{emptyText}</div>;
  }

  const W = 440;
  const H = 160;
  const padL = 28;
  const padB = 22;
  const padT = 12;
  const chartW = W - padL - 8;
  const chartH = H - padB - padT;

  const pts = series.map((d, idx) => {
    const x = padL + (series.length === 1 ? chartW / 2 : (idx / (series.length - 1)) * chartW);
    const y = padT + chartH - (Number(d[valueKey] || 0) / maxVal) * chartH;
    return { x, y, val: Number(d[valueKey] || 0), day: d.day };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${(padT + chartH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + chartH).toFixed(1)} Z`;

  return (
    <div style={{ marginTop: 12 }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
        {[0, 0.5, 1].map((f) => {
          const y = padT + chartH * (1 - f);
          return (
            <g key={f}>
              <line x1={padL} y1={y} x2={W - 8} y2={y} stroke="#E9EEEA" strokeWidth="1" />
              <text x={padL - 5} y={y + 3} textAnchor="end" fontSize="9.5" fill="#7A8981">{Math.round(maxVal * f)}</text>
            </g>
          );
        })}
        <path d={areaPath} fill={fill} />
        <path d={linePath} fill="none" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        {pts.map((p) => (
          p.val > 0 ? (
            <circle key={p.day} cx={p.x} cy={p.y} r="3.2" fill={stroke}>
              <title>{`${p.day}: ${p.val} ${unit}`}</title>
            </circle>
          ) : null
        ))}
        <text x={padL} y={H - 5} fontSize="9.5" fill="#7A8981">{fmtShortDate(series[0]?.day)}</text>
        <text x={W - 8} y={H - 5} textAnchor="end" fontSize="9.5" fill="#7A8981">{fmtShortDate(series[series.length - 1]?.day)}</text>
      </svg>
    </div>
  );
}

function CohortRetentionBarChart({ cohorts }) {
  const mature = cohorts.filter((c) => c.d1Mature || c.d7Mature || c.d30Mature).slice(0, 6).reverse();
  if (!mature.length) {
    return <div style={R.emptyBox}>No mature weekly cohorts in this range yet.</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
      <div style={{ display: "flex", gap: 12, fontSize: 11.5, fontWeight: 700, color: "#56645E" }}>
        <span><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: "#FAB008", marginRight: 4 }} />D1</span>
        <span><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: "#1B9E5A", marginRight: 4 }} />D7</span>
        <span><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: "#0B4644", marginRight: 4 }} />D30</span>
      </div>
      {mature.map((c) => (
        <div key={c.cohortWeek}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, fontWeight: 700, color: "#0B4644", marginBottom: 4 }}>
            <span>Wk {fmtShortDate(c.cohortWeek)} (n={c.cohortSize})</span>
            <span style={{ color: "#56645E" }}>
              D1: {c.d1Mature ? fmtPct(c.d1Rate) : "Pending"} · D7: {c.d7Mature ? fmtPct(c.d7Rate) : "Pending"} · D30: {c.d30Mature ? fmtPct(c.d30Rate) : "Pending"}
            </span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            {c.d1Mature && <BarRow pct={Number(c.d1Rate || 0)} color="#FAB008" />}
            {c.d7Mature && <BarRow pct={Number(c.d7Rate || 0)} color="#1B9E5A" />}
            {c.d30Mature && <BarRow pct={Number(c.d30Rate || 0)} color="#0B4644" />}
          </div>
        </div>
      ))}
    </div>
  );
}

function BarRow({ pct, color }) {
  return (
    <div style={{ height: 6, borderRadius: 99, background: "#EDF2EE", overflow: "hidden" }}>
      <div style={{ width: `${Math.min(100, Math.max(0, pct))}%`, height: "100%", background: color, borderRadius: 99 }} />
    </div>
  );
}

const R = {
  card: {
    background: "#FFFFFF",
    border: "1px solid #E4E8E3",
    borderRadius: 20,
    padding: 18,
    boxShadow: "0 2px 10px rgba(11,70,68,0.04)",
  },
  cardTitle: { fontSize: 16, fontWeight: 800, color: "#0B4644" },
  cardSub: { fontSize: 12.5, color: "#56645E", marginTop: 2, lineHeight: 1.45 },
  kpiGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 11 },
  twoCol: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 14 },
  infoBanner: {
    marginTop: 12,
    padding: "10px 13px",
    borderRadius: 12,
    background: "#F4F8F5",
    border: "1px solid #DCE7E0",
    fontSize: 12,
    color: "#263B35",
    lineHeight: 1.5,
  },
  methodBox: {
    marginTop: 10,
    padding: "12px 14px",
    borderRadius: 12,
    background: "#FFFBF0",
    border: "1px solid #F5DF9D",
    fontSize: 12,
    color: "#3F3518",
    lineHeight: 1.5,
  },
  errorBox: {
    padding: "12px 15px",
    borderRadius: 14,
    background: "#FEF2F2",
    border: "1px solid #FECACA",
    color: "#991B1B",
    fontSize: 13,
    fontWeight: 700,
  },
  emptyBox: {
    marginTop: 12,
    padding: "18px 14px",
    borderRadius: 12,
    background: "#F7F9F6",
    color: "#64748B",
    fontSize: 13,
    textAlign: "center",
    fontWeight: 600,
  },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th: { textAlign: "left", padding: "8px 10px", fontSize: 11, fontWeight: 800, color: "#56645E", textTransform: "uppercase", letterSpacing: "0.05em" },
  thRight: { textAlign: "right", padding: "8px 10px", fontSize: 11, fontWeight: 800, color: "#56645E", textTransform: "uppercase", letterSpacing: "0.05em" },
  tdStrong: { padding: "9px 10px", fontWeight: 800, color: "#0B4644", whiteSpace: "nowrap" },
  tdRight: { padding: "9px 10px", textAlign: "right", color: "#263B35", fontWeight: 600, whiteSpace: "nowrap" },
  pendingPill: {
    display: "inline-block",
    padding: "2px 8px",
    borderRadius: 999,
    background: "#F1F5F9",
    color: "#64748B",
    fontSize: 11,
    fontWeight: 700,
  },
  pill: {
    padding: "3px 9px",
    borderRadius: 999,
    background: "#FFFFFF",
    border: "1px solid rgba(11,70,68,0.12)",
    fontSize: 11.5,
    fontWeight: 800,
    color: "#0B4644",
  },
  subBox: { background: "#F7F9F6", border: "1px solid #E4E8E3", borderRadius: 12, padding: "11px 12px" },
  subBoxLabel: { fontSize: 11, fontWeight: 800, color: "#56645E", textTransform: "uppercase", letterSpacing: "0.04em" },
  subBoxVal: { fontSize: 15, fontWeight: 900, color: "#0B4644", marginTop: 4 },
  subBoxHint: { fontSize: 11, color: "#64748B", marginTop: 3, lineHeight: 1.4 },
  compactRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    padding: "9px 12px",
    borderRadius: 11,
    background: "#F7F9F6",
    border: "1px solid #EDF0EB",
    flexWrap: "wrap",
  },
  studentRowBtn: {
    width: "100%",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    padding: "11px 14px",
    borderRadius: 13,
    background: "#F9FAF8",
    border: "1px solid #E4E8E3",
    cursor: "pointer",
    fontFamily: "inherit",
  },
  trackTag: {
    padding: "2px 7px",
    borderRadius: 999,
    background: "#E6F4EC",
    color: "#0B4644",
    fontSize: 10.5,
    fontWeight: 800,
  },
  primaryBtn: { height: 36, padding: "0 14px", borderRadius: 11, border: "none", background: "#0B4644", color: "#FFFDF8", fontWeight: 800, fontSize: 12.5, cursor: "pointer" },
  goldBtn: { height: 36, padding: "0 14px", borderRadius: 11, border: "none", background: "#FAB008", color: "#0B4644", fontWeight: 800, fontSize: 12.5, cursor: "pointer" },
  ghostBtn: { height: 36, padding: "0 12px", borderRadius: 11, border: "1px solid #D5E0D7", background: "#FFFFFF", color: "#0B4644", fontWeight: 700, fontSize: 12.5, cursor: "pointer" },
  dateInput: { height: 36, borderRadius: 10, border: "1px solid #D5E0D7", padding: "0 10px", fontSize: 12.5, color: "#0B4644", background: "#FFFFFF" },
};
