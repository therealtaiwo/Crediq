import React, { useState, useEffect, useCallback, useMemo } from "react";

const PRESETS = [
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
  { id: "all", label: "All time" },
  { id: "custom", label: "Custom" },
];

const INSIGHT_TABS = [
  {
    id: "neverActive",
    label: "Never Started",
    countKey: "neverActiveCount",
    desc: "Signed up in this period, but have not finished even 1 test or study lesson yet.",
  },
  {
    id: "oneSessionNeverReturned",
    label: "Tried Once & Left",
    countKey: "oneSessionNeverReturnedCount",
    desc: "Finished 1 session and have not come back on any later day.",
  },
  {
    id: "recentlyActiveNowInactive",
    label: "Went Quiet (7d+)",
    countKey: "recentlyActiveNowInactiveCount",
    desc: "Were active recently, but have not studied in 7 to 30 days.",
  },
  {
    id: "consistentlyActive",
    label: "Regulars",
    countKey: "consistentlyActiveCount",
    desc: "Studied on 2+ different days in the last 2 weeks (or 3+ days in this period).",
  },
];

const DEEP_TABS = [
  { id: "charts", label: "Charts" },
  { id: "cohorts", label: "Weekly Cohorts" },
  { id: "drivers", label: "What Brings Them Back" },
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
  const [insightTab, setInsightTab] = useState("neverActive");
  const [deepTab, setDeepTab] = useState("charts");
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
  const registeredInPeriod = Number(funnel.registered || 0);
  const triedFirst = Number(funnel.completed_1st_session || 0);
  const didSecond = Number(funnel.completed_2nd_session || 0);
  const cameBackDay2 = Number(funnel.returned_2nd_day || 0);
  const regular3Days = Number(funnel.consistent_3plus_days || 0);
  const neverStartedCount = Math.max(0, registeredInPeriod - triedFirst);
  const activationPct = registeredInPeriod > 0 ? Math.round((triedFirst / registeredInPeriod) * 100) : 0;

  const funnelSteps = [
    { label: "Signed up", count: registeredInPeriod, color: "#94A3B8" },
    { label: "Finished 1st test or lesson", count: triedFirst, color: "#FAB008" },
    { label: "Finished a 2nd session", count: didSecond, color: "#1B9E5A" },
    { label: "Came back on another day", count: cameBackDay2, color: "#0B4644" },
    { label: "Studied on 3+ days", count: regular3Days, color: "#073331" },
  ];

  // Auto plain-English headline diagnosis from real numbers
  const diagnosisText = useMemo(() => {
    if (!data) return "";
    if (registeredInPeriod === 0) {
      return "No new student signups in this date range.";
    }
    if (triedFirst === 0) {
      return `Biggest leak: none of the ${registeredInPeriod} new signups finished a test or lesson yet.`;
    }
    if (neverStartedCount > triedFirst) {
      return `Biggest leak: ${neverStartedCount} of ${registeredInPeriod} new signups never finished even 1 session.`;
    }
    if (cameBackDay2 === 0) {
      return `Students try CrediQ (${triedFirst} finished a session), but none have returned on a second day yet.`;
    }
    return `${cameBackDay2} of ${triedFirst} active new students came back on another day on their own.`;
  }, [data, registeredInPeriod, triedFirst, neverStartedCount, cameBackDay2]);

  const voluntary = pa.voluntaryReturns || {};
  const scoreImp = pa.scoreImprovement || {};
  const returningFeatures = Array.isArray(pa.returningFeatures) ? pa.returningFeatures : [];
  const channelRetention = Array.isArray(pa.channelRetention) ? pa.channelRetention : [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* ── DATE FILTER BAR (CLEAN & COMPACT) ─────────────────────────────── */}
      <div style={R.card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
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
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button type="button" onClick={() => setShowMethod((v) => !v)} style={R.ghostBtn}>
              {showMethod ? "Hide How It Works" : "How It Works"}
            </button>
            <button type="button" onClick={loadRetention} disabled={loading} style={R.primaryBtn}>
              {loading ? "Loading…" : "Refresh"}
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

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 10, fontSize: 12, color: "#56645E" }}>
          <span>
            Showing <strong>{meta.startDate || "—"}</strong> to <strong>{meta.endDate || "—"}</strong> (Lagos time)
          </span>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 700, cursor: "pointer" }}>
            <input type="checkbox" checked={includeTest} onChange={(e) => setIncludeTest(e.target.checked)} />
            Include test accounts ({meta.excludedTestAccounts ?? 0} hidden)
          </label>
        </div>

        {showMethod && (
          <div style={R.methodBox}>
            <div><strong>What counts as real studying?</strong> Only finishing a CBT test, practice session, theory question, or Study lesson. Just opening the app or logging in does NOT count.</div>
            <div style={{ marginTop: 6 }}><strong>What do Day 1, Day 7, Day 30 mean?</strong></div>
            <ul style={{ margin: "4px 0 0 18px", padding: 0, lineHeight: 1.55 }}>
              <li><strong>Next Day (Day 1):</strong> Out of students who joined at least 1 day ago, how many came back and studied the very next day.</li>
              <li><strong>Within 7 Days (Day 7):</strong> Out of students who joined at least 7 days ago, how many came back and studied during days 1–7.</li>
              <li><strong>Within 30 Days (Day 30):</strong> Out of students who joined at least 30 days ago, how many came back during days 1–30.</li>
            </ul>
            {meta.earliestReliableActivityDay && (
              <div style={{ marginTop: 6, color: "#56645E" }}>
                Real session tracking starts <strong>{meta.earliestReliableActivityDay}</strong> ({meta.nativeSupabaseProfiles} native accounts; {meta.legacyFirebaseProfiles} older Firebase accounts did not have old sessions migrated).
              </div>
            )}
          </div>
        )}
      </div>

      {error && (
        <div style={R.errorBox}>
          <strong>Could not load retention data:</strong> {error}
        </div>
      )}

      {loading && !data && (
        <div style={{ ...R.card, textAlign: "center", padding: 34, color: "#56645E", fontWeight: 700 }}>
          Loading real student retention numbers…
        </div>
      )}

      {data && (
        <>
          {/* ── 1. PLAIN-ENGLISH STORY CARD (READ THIS IN 5 SECONDS) ──────── */}
          <div style={R.storyCard}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.1em", color: "#FAB008", textTransform: "uppercase" }}>
              THE HONEST PICTURE ({preset.toUpperCase()})
            </div>
            <div style={{ fontSize: 19, fontWeight: 850, lineHeight: 1.35, marginTop: 8, color: "#FFFDF8" }}>
              Out of <span style={{ color: "#FAB008" }}>{registeredInPeriod}</span> new students,{" "}
              <span style={{ color: "#FAB008" }}>{triedFirst}</span> finished a real session ({activationPct}%), and{" "}
              <span style={{ color: "#FAB008" }}>{cameBackDay2}</span> came back on another day.
            </div>
            <div style={{ fontSize: 13.5, color: "rgba(255, 253, 248, 0.85)", marginTop: 10, lineHeight: 1.5 }}>
              {diagnosisText}
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
              <span style={R.storyChip}>Studied today: <strong>{ov.dal ?? 0}</strong></span>
              <span style={R.storyChip}>Studied this week: <strong>{ov.wal ?? 0}</strong></span>
              <span style={R.storyChip}>Studied this month: <strong>{ov.mal ?? 0}</strong></span>
            </div>
          </div>

          {/* ── 2. ARE STUDENTS COMING BACK? (3 CLEAR CARDS) ──────────────── */}
          <div style={R.card}>
            <div style={R.cardTitle}>1. Are new students coming back?</div>
            <div style={R.cardSub}>Only counts students who have been here long enough for each window (no fake numbers).</div>
            <div style={R.threeCol}>
              <SimpleStatCard
                title="Came back next day"
                badge="Day 1"
                value={fmtPct(ov.d1?.rate)}
                detail={
                  ov.d1?.eligible > 0
                    ? `${ov.d1.retained} out of ${ov.d1.eligible} students`
                    : "Waiting for 1 full day"
                }
                accent="#FAB008"
              />
              <SimpleStatCard
                title="Came back in 7 days"
                badge="Day 7"
                value={fmtPct(ov.d7?.rate)}
                detail={
                  ov.d7?.eligible > 0
                    ? `${ov.d7.retained} out of ${ov.d7.eligible} students`
                    : "Too early (< 7 days old)"
                }
                accent="#1B9E5A"
              />
              <SimpleStatCard
                title="Came back in 30 days"
                badge="Day 30"
                value={fmtPct(ov.d30?.rate)}
                detail={
                  ov.d30?.eligible > 0
                    ? `${ov.d30.retained} out of ${ov.d30.eligible} students`
                    : "Too early (< 30 days old)"
                }
                accent="#0B4644"
              />
            </div>

            {/* Clean compact summary strip for the remaining activity numbers */}
            <div style={R.stripRow}>
              <StripItem label="Total Registered" value={Number(ov.totalRegisteredStudents || 0).toLocaleString()} />
              <StripItem label="New in Period" value={ov.newStudents ?? 0} />
              <StripItem label="Returning in Period" value={ov.returningStudents ?? 0} />
              <StripItem label="Avg Sessions / Active" value={ov.avgSessionsPerActive ?? 0} />
              <StripItem label="Avg Days / Active" value={ov.avgActiveDaysPerActive ?? 0} />
            </div>
          </div>

          {/* ── 3. WHERE DO STUDENTS STOP? (VISUAL FUNNEL) ────────────────── */}
          <div style={R.card}>
            <div style={R.cardTitle}>2. Where do students drop off?</div>
            <div style={R.cardSub}>Follow the {registeredInPeriod} students who signed up in this period step by step.</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 11, marginTop: 14 }}>
              {funnelSteps.map((step, i) => {
                const base = Math.max(1, registeredInPeriod);
                const pct = registeredInPeriod > 0 ? Math.round((step.count / base) * 100) : 0;
                return (
                  <div key={step.label}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 13, fontWeight: 800, color: "#0B4644", marginBottom: 4 }}>
                      <span>{i + 1}. {step.label}</span>
                      <span>
                        {step.count}{" "}
                        <span style={{ color: "#64748B", fontWeight: 700, fontSize: 12 }}>({pct}%)</span>
                      </span>
                    </div>
                    <div style={{ height: 11, borderRadius: 99, background: "#EDF2EE", overflow: "hidden" }}>
                      <div style={{ width: `${pct}%`, height: "100%", borderRadius: 99, background: step.color, transition: "width 240ms ease" }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── 4. WHO NEEDS YOUR ATTENTION? (4 CLICKABLE LISTS) ─────────── */}
          <div style={R.card}>
            <div style={R.cardTitle}>3. See the actual students</div>
            <div style={R.cardSub}>Tap any group below, then tap a student to open their full profile.</div>

            <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginTop: 12 }}>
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
              <div style={R.emptyBox}>No students in this group right now.</div>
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
                        Joined {fmtShortDate(st.signupDay)} · {st.sessionsCount || 0} session{st.sessionsCount === 1 ? "" : "s"}
                        {st.lastActiveDay ? ` · Last studied ${fmtShortDate(st.lastActiveDay)}` : " · Never studied"}
                      </div>
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 800, color: "#0B4644", flexShrink: 0 }}>
                      Open →
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ── 5. JAMB VS JUPEB ──────────────────────────────────────────── */}
          <div style={R.card}>
            <div style={R.cardTitle}>4. JAMB vs JUPEB</div>
            <div style={R.cardSub}>
              Which exam track is actually sticking?{" "}
              {dualTrackActivePeriod > 0
                ? `(${dualTrackActivePeriod} student uses both and is only counted once in totals.)`
                : ""}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12, marginTop: 12 }}>
              {tracks.map((t) => (
                <div
                  key={t.track}
                  style={{
                    borderRadius: 16,
                    padding: 15,
                    background: t.track === "JUPEB" ? "#F3FAF6" : "#FFFBF0",
                    border: `1px solid ${t.track === "JUPEB" ? "#C5E4D3" : "#F5DF9D"}`,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                    <span style={{ fontWeight: 900, fontSize: 16, color: "#0B4644" }}>{t.track}</span>
                    <span style={R.pill}>{t.enrolledLearners} signed up</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <MiniStat label="Active" value={t.activeLearnersPeriod} />
                    <MiniStat label="Came Back" value={t.returningLearnersPeriod} />
                    <MiniStat label="Sessions" value={t.sessionsPeriod} />
                    <MiniStat label="This Week / Month" value={`${t.wal} / ${t.mal}`} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── 6. DEEP DIVE (TABBED SO IT NEVER OVERWHELMS THE SCREEN) ───── */}
          <div style={R.card}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
              <div>
                <div style={R.cardTitle}>5. Deep Dive Details</div>
                <div style={R.cardSub}>Switch tabs to inspect charts, weekly cohorts, and what brings students back.</div>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {DEEP_TABS.map((dt) => {
                  const active = deepTab === dt.id;
                  return (
                    <button
                      key={dt.id}
                      type="button"
                      onClick={() => setDeepTab(dt.id)}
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
                      {dt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {deepTab === "charts" && (
              <div style={R.twoCol}>
                <div style={R.innerCard}>
                  <div style={R.innerTitle}>New vs Returning Learners (Daily)</div>
                  <StackedDailyBarChart
                    series={dailySeries}
                    seriesAKey="newActiveLearners"
                    seriesALabel="First-day learners"
                    seriesAColor="#FAB008"
                    seriesBKey="returningLearners"
                    seriesBLabel="Came back later"
                    seriesBColor="#0B4644"
                    emptyText="No studying recorded in this date range yet."
                  />
                </div>
                <div style={R.innerCard}>
                  <div style={R.innerTitle}>Active Learners Over Time</div>
                  <LineTrendChart
                    series={dailySeries}
                    valueKey="activeLearners"
                    stroke="#0B4644"
                    fill="rgba(11, 70, 68, 0.12)"
                    unit="learners"
                    emptyText="No active learner days in this range yet."
                  />
                </div>
                <div style={R.innerCard}>
                  <div style={R.innerTitle}>Signups vs Sessions (Daily)</div>
                  <StackedDailyBarChart
                    series={dailySeries}
                    seriesAKey="newSignups"
                    seriesALabel="New signups"
                    seriesAColor="#94A3B8"
                    seriesBKey="meaningfulSessions"
                    seriesBLabel="Completed sessions"
                    seriesBColor="#1B9E5A"
                    emptyText="No signups or sessions in this range."
                  />
                </div>
                <div style={R.innerCard}>
                  <div style={R.innerTitle}>Retention by Signup Week</div>
                  <CohortRetentionBarChart cohorts={weeklyCohorts} />
                </div>
              </div>
            )}

            {deepTab === "cohorts" && (
              <div>
                <div style={{ fontSize: 12.5, color: "#56645E", marginBottom: 10 }}>
                  Each row is a group of students who joined in the same week. <strong>Waiting</strong> means that week hasn&apos;t finished its 7-day or 30-day window yet.
                </div>
                {weeklyCohorts.length === 0 ? (
                  <div style={R.emptyBox}>No registrations in this period.</div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table style={R.table}>
                      <thead>
                        <tr>
                          <th style={R.th}>Week Joined</th>
                          <th style={R.thRight}>Joined</th>
                          <th style={R.thRight}>Tried 1st</th>
                          <th style={R.thRight}>Next Day</th>
                          <th style={R.thRight}>In 7 Days</th>
                          <th style={R.thRight}>In 30 Days</th>
                        </tr>
                      </thead>
                      <tbody>
                        {weeklyCohorts.map((c) => (
                          <tr key={c.cohortWeek} style={{ borderTop: "1px solid #EDF0EB" }}>
                            <td style={R.tdStrong}>Wk of {fmtShortDate(c.cohortWeek)}</td>
                            <td style={R.tdRight}>{c.cohortSize}</td>
                            <td style={R.tdRight}>
                              {c.activatedCount} ({c.cohortSize > 0 ? Math.round((c.activatedCount / c.cohortSize) * 100) : 0}%)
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
            )}

            {deepTab === "drivers" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
                  <div style={R.subBox}>
                    <div style={R.subBoxLabel}>Came back without a reminder</div>
                    <div style={R.subBoxVal}>
                      {voluntary.total_returning_learner_days > 0
                        ? `${voluntary.unreminded_returning_learner_days} of ${voluntary.total_returning_learner_days} return days`
                        : "Not enough return days yet"}
                    </div>
                    <div style={R.subBoxHint}>No push or in-app reminder was sent in the 24h before they studied.</div>
                  </div>
                  <div style={R.subBox}>
                    <div style={R.subBoxLabel}>Are repeat students improving?</div>
                    <div style={R.subBoxVal}>
                      {Number(scoreImp.eligible_learner_tracks || 0) >= 3
                        ? `${scoreImp.improved_count} of ${scoreImp.eligible_learner_tracks} improved (${Number(scoreImp.avg_delta_pct) >= 0 ? "+" : ""}${scoreImp.avg_delta_pct}%)`
                        : `${scoreImp.eligible_learner_tracks || 0} repeat students (too small yet)`}
                    </div>
                    <div style={R.subBoxHint}>Compares 1st vs latest test score in the same exam track.</div>
                  </div>
                </div>

                <div>
                  <div style={R.innerTitle}>Features that brought students back</div>
                  {returningFeatures.length === 0 ? (
                    <div style={R.emptyBox}>No post-signup returning sessions yet in this period.</div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 7, marginTop: 8 }}>
                      {returningFeatures.map((f) => (
                        <div key={f.feature} style={R.compactRow}>
                          <strong style={{ color: "#0B4644", fontSize: 13 }}>{f.feature}</strong>
                          <span style={{ fontSize: 12.5, color: "#56645E", fontWeight: 700 }}>
                            {f.unique_learners} student{f.unique_learners === 1 ? "" : "s"} · {f.sessions_count} session{f.sessions_count === 1 ? "" : "s"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div style={R.innerTitle}>Where retained students came from</div>
                  {channelRetention.length === 0 ? (
                    <div style={R.emptyBox}>No signups in this period.</div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 7, marginTop: 8 }}>
                      {channelRetention.map((ch) => (
                        <div key={ch.channel} style={R.compactRow}>
                          <strong style={{ color: "#0B4644", fontSize: 13 }}>{ch.channel}</strong>
                          <span style={{ fontSize: 12.5, color: "#56645E", fontWeight: 700 }}>
                            {ch.signups} joined → {ch.activated} tried → {ch.returned} came back
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ── SUB-COMPONENTS ──────────────────────────────────────────────────────── */

function SimpleStatCard({ title, badge, value, detail, accent }) {
  return (
    <div style={{ background: "#F9FAF8", border: "1px solid #E4E8E3", borderRadius: 16, padding: "14px 15px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
        <span style={{ fontSize: 12.5, fontWeight: 800, color: "#334740" }}>{title}</span>
        <span style={{ padding: "2px 8px", borderRadius: 999, background: accent, color: accent === "#FAB008" ? "#0B4644" : "#FFFDF8", fontSize: 10.5, fontWeight: 800 }}>
          {badge}
        </span>
      </div>
      <div style={{ fontSize: 28, fontWeight: 900, color: "#0B4644", marginTop: 8, lineHeight: 1.05 }}>{value}</div>
      <div style={{ fontSize: 12, color: "#64748B", marginTop: 5, fontWeight: 600 }}>{detail}</div>
    </div>
  );
}

function StripItem({ label, value }) {
  return (
    <div style={{ minWidth: 100 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "#64748B" }}>{label}</div>
      <div style={{ fontSize: 16, fontWeight: 900, color: "#0B4644", marginTop: 2 }}>{value}</div>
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
        <span style={R.pendingPill}>Waiting</span>
      </td>
    );
  }
  const pct = Number(rate || 0);
  const bg = pct >= 30 ? "#D8F3E5" : pct >= 15 ? "#FEF3C7" : pct > 0 ? "#F1F5F9" : "transparent";
  return (
    <td style={{ ...R.tdRight, background: bg, borderRadius: 6 }} title={`${retained} of ${eligible} students`}>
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

  const W = 420;
  const H = 150;
  const padL = 26;
  const padB = 20;
  const padT = 8;
  const chartW = W - padL - 8;
  const chartH = H - padB - padT;
  const step = chartW / Math.max(1, series.length);
  const barW = Math.max(3, Math.min(18, step * 0.72));

  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: "flex", gap: 12, fontSize: 11.5, fontWeight: 700, color: "#56645E", marginBottom: 6, flexWrap: "wrap" }}>
        <span><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: seriesAColor, marginRight: 5 }} />{seriesALabel}</span>
        <span><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: seriesBColor, marginRight: 5 }} />{seriesBLabel}</span>
      </div>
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
  if (!series.length || maxVal === 0) {
    return <div style={R.emptyBox}>{emptyText}</div>;
  }

  const W = 420;
  const H = 150;
  const padL = 26;
  const padB = 20;
  const padT = 10;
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
    <div style={{ marginTop: 10 }}>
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
          p.val > 0 ? <circle key={p.day} cx={p.x} cy={p.y} r="3.2" fill={stroke}><title>{`${p.day}: ${p.val} ${unit}`}</title></circle> : null
        ))}
        <text x={padL} y={H - 4} fontSize="9.5" fill="#7A8981">{fmtShortDate(series[0]?.day)}</text>
        <text x={W - 8} y={H - 4} textAnchor="end" fontSize="9.5" fill="#7A8981">{fmtShortDate(series[series.length - 1]?.day)}</text>
      </svg>
    </div>
  );
}

function CohortRetentionBarChart({ cohorts }) {
  const mature = cohorts.filter((c) => c.d1Mature || c.d7Mature || c.d30Mature).slice(0, 6).reverse();
  if (!mature.length) {
    return <div style={R.emptyBox}>No completed weekly cohorts in this range yet.</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
      <div style={{ display: "flex", gap: 12, fontSize: 11.5, fontWeight: 700, color: "#56645E" }}>
        <span><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: "#FAB008", marginRight: 4 }} />Next Day</span>
        <span><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: "#1B9E5A", marginRight: 4 }} />7 Days</span>
        <span><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: "#0B4644", marginRight: 4 }} />30 Days</span>
      </div>
      {mature.map((c) => (
        <div key={c.cohortWeek}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, fontWeight: 700, color: "#0B4644", marginBottom: 4, gap: 6, flexWrap: "wrap" }}>
            <span>Wk {fmtShortDate(c.cohortWeek)} ({c.cohortSize})</span>
            <span style={{ color: "#56645E" }}>
              D1: {c.d1Mature ? fmtPct(c.d1Rate) : "Waiting"} · D7: {c.d7Mature ? fmtPct(c.d7Rate) : "Waiting"}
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
  storyCard: {
    borderRadius: 22,
    padding: "20px 20px",
    background: "linear-gradient(155deg, #0B4644 0%, #073331 100%)",
    border: "1px solid rgba(250, 176, 8, 0.3)",
    boxShadow: "0 14px 32px rgba(11, 70, 68, 0.16)",
  },
  storyChip: {
    padding: "6px 11px",
    borderRadius: 999,
    background: "rgba(255, 255, 255, 0.1)",
    border: "1px solid rgba(255, 255, 255, 0.16)",
    color: "#FFFDF8",
    fontSize: 12.5,
  },
  card: {
    background: "#FFFFFF",
    border: "1px solid #E4E8E3",
    borderRadius: 20,
    padding: 18,
    boxShadow: "0 2px 10px rgba(11,70,68,0.04)",
  },
  innerCard: {
    background: "#F9FAF8",
    border: "1px solid #E8ECE7",
    borderRadius: 15,
    padding: 14,
  },
  innerTitle: { fontSize: 13.5, fontWeight: 800, color: "#0B4644" },
  cardTitle: { fontSize: 16, fontWeight: 850, color: "#0B4644" },
  cardSub: { fontSize: 12.5, color: "#56645E", marginTop: 3, lineHeight: 1.45 },
  threeCol: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 10, marginTop: 12 },
  twoCol: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 },
  stripRow: {
    display: "flex",
    gap: 18,
    flexWrap: "wrap",
    marginTop: 14,
    paddingTop: 12,
    borderTop: "1px solid #EDF0EB",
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
    marginTop: 10,
    padding: "16px 12px",
    borderRadius: 12,
    background: "#F7F9F6",
    color: "#64748B",
    fontSize: 13,
    textAlign: "center",
    fontWeight: 600,
  },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th: { textAlign: "left", padding: "8px 10px", fontSize: 11, fontWeight: 800, color: "#56645E", textTransform: "uppercase" },
  thRight: { textAlign: "right", padding: "8px 10px", fontSize: 11, fontWeight: 800, color: "#56645E", textTransform: "uppercase" },
  tdStrong: { padding: "9px 10px", fontWeight: 800, color: "#0B4644", whiteSpace: "nowrap" },
  tdRight: { padding: "9px 10px", textAlign: "right", color: "#263B35", fontWeight: 600, whiteSpace: "nowrap" },
  pendingPill: { display: "inline-block", padding: "2px 8px", borderRadius: 999, background: "#F1F5F9", color: "#64748B", fontSize: 11, fontWeight: 700 },
  pill: { padding: "3px 9px", borderRadius: 999, background: "#FFFFFF", border: "1px solid rgba(11,70,68,0.12)", fontSize: 11.5, fontWeight: 800, color: "#0B4644" },
  subBox: { background: "#F7F9F6", border: "1px solid #E4E8E3", borderRadius: 12, padding: "11px 12px" },
  subBoxLabel: { fontSize: 11.5, fontWeight: 800, color: "#56645E" },
  subBoxVal: { fontSize: 15.5, fontWeight: 900, color: "#0B4644", marginTop: 4 },
  subBoxHint: { fontSize: 11.5, color: "#64748B", marginTop: 3, lineHeight: 1.4 },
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
  trackTag: { padding: "2px 7px", borderRadius: 999, background: "#E6F4EC", color: "#0B4644", fontSize: 10.5, fontWeight: 800 },
  primaryBtn: { height: 34, padding: "0 13px", borderRadius: 10, border: "none", background: "#0B4644", color: "#FFFDF8", fontWeight: 800, fontSize: 12.5, cursor: "pointer" },
  goldBtn: { height: 34, padding: "0 13px", borderRadius: 10, border: "none", background: "#FAB008", color: "#0B4644", fontWeight: 800, fontSize: 12.5, cursor: "pointer" },
  ghostBtn: { height: 34, padding: "0 11px", borderRadius: 10, border: "1px solid #D5E0D7", background: "#FFFFFF", color: "#0B4644", fontWeight: 700, fontSize: 12, cursor: "pointer" },
  dateInput: { height: 34, borderRadius: 10, border: "1px solid #D5E0D7", padding: "0 10px", fontSize: 12.5, color: "#0B4644", background: "#FFFFFF" },
};
