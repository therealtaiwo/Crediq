import React, { useEffect, useState, useCallback } from "react";
import { QMascotImage } from "./CrediQIcons";
import { reportAppEvent } from "../services/monitoring.js";

function logParentEvent(eventName, meta = {}) {
  try {
    reportAppEvent({
      eventName,
      severity: "info",
      feature: "parent_support_payment",
      examTrack: meta.examTrack || null,
      message: eventName,
      metadata: meta,
    });
  } catch {}
}

function LockIcon({ size = 14, color = "#16684A" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function CheckIcon({ size = 15, color = "#FFFFFF" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export default function ParentPayScreen({ token }) {
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [request, setRequest] = useState(null);
  const [justVerified, setJustVerified] = useState(false);

  const urlParams =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search || "") : null;
  const returnedReference = (urlParams?.get("reference") || urlParams?.get("trxref") || "").trim();

  const loadRequest = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/parent-pay?token=${encodeURIComponent(token)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.request) {
        setError(data?.error || "We could not find this payment request.");
        setRequest(null);
        return;
      }
      setRequest(data.request);
      logParentEvent("parent_payment_page_opened", {
        status: data.request.status,
        examTrack: data.request.examTrack,
        amountNgn: data.request.amountNgn,
      });
      if (data.request.status === "expired") {
        logParentEvent("parent_payment_request_expired", { examTrack: data.request.examTrack });
      }
    } catch {
      setError("Network error while loading this payment request. Please check your connection and refresh.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  const verifyPayment = useCallback(
    async (refToVerify) => {
      setVerifying(true);
      setError("");
      try {
        const res = await fetch("/api/parent-pay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "verify",
            token,
            reference: refToVerify || returnedReference || "",
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.verified && data?.request) {
          setRequest(data.request);
          setJustVerified(true);
          logParentEvent("parent_payment_succeeded", {
            examTrack: data.request.examTrack,
            amountNgn: data.request.amountNgn,
          });
          try {
            window.history.replaceState({}, "", `/parent-pay/${encodeURIComponent(token)}`);
          } catch {}
        } else if (data?.pending) {
          setError("Your payment is still being confirmed by Paystack. Please wait a few seconds and tap Check Payment Status.");
        } else {
          setError(data?.error || "Payment has not been confirmed yet. If you were debited, please wait a moment and tap Check Payment Status.");
          logParentEvent("parent_payment_failed", { reason: data?.error || "unverified" });
        }
      } catch {
        setError("Could not reach CrediQ to confirm payment. Please check your connection and retry.");
      } finally {
        setVerifying(false);
      }
    },
    [token, returnedReference]
  );

  useEffect(() => {
    loadRequest();
  }, [loadRequest]);

  useEffect(() => {
    if (!loading && request && request.status === "pending" && returnedReference) {
      verifyPayment(returnedReference);
    }
  }, [loading, request, returnedReference, verifyPayment]);

  const handleCheckout = async () => {
    if (!request || paying) return;
    setPaying(true);
    setError("");
    logParentEvent("parent_checkout_started", {
      examTrack: request.examTrack,
      amountNgn: request.amountNgn,
    });
    try {
      const res = await fetch("/api/parent-pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "checkout",
          token,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.code === "ALREADY_PAID" && data?.request) {
        setRequest(data.request);
        return;
      }
      if (!res.ok || !data?.authorizationUrl) {
        setError(data?.error || "Could not open Paystack checkout. Please try again.");
        setPaying(false);
        return;
      }
      window.location.href = data.authorizationUrl;
    } catch {
      setError("Network error while opening Paystack checkout. Please try again.");
      setPaying(false);
    }
  };

  const studentName = request?.studentName || "Your child";
  const possessiveName = studentName === "Your child" ? "your child's" : `${studentName}'s`;
  const isPaid = request?.status === "paid";
  const isExpired = request?.status === "expired";

  return (
    <div
      style={{
        minHeight: "100dvh",
        background: "#FFFCF3",
        color: "#0B4644",
        fontFamily: "'Onest', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        padding: "0 16px 64px",
      }}
    >
      {/* Top CrediQ Institutional Header */}
      <header
        style={{
          maxWidth: 520,
          margin: "0 auto",
          padding: "20px 0 10px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <a
          href="https://crediq.com.ng"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "baseline",
            textDecoration: "none",
            fontSize: 24,
            fontWeight: 900,
            color: "#0B4644",
            letterSpacing: "-0.03em",
          }}
        >
          CrediQ<span style={{ color: "#FAB008" }}>.</span>
        </a>

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 12,
            fontWeight: 700,
            color: "#16684A",
            background: "#FFFFFF",
            border: "1px solid #DCE5E0",
            padding: "6px 12px",
            borderRadius: 999,
          }}
        >
          <LockIcon size={13} color="#16684A" />
          <span>Secured by Paystack</span>
        </div>
      </header>

      <main style={{ maxWidth: 520, margin: "0 auto" }}>
        {loading ? (
          <div
            style={{
              marginTop: 18,
              background: "#FFFFFF",
              borderRadius: 20,
              padding: "48px 24px",
              textAlign: "center",
              border: "1px solid #E4EAE5",
              color: "#56645E",
              fontSize: 14.5,
              fontWeight: 600,
            }}
          >
            Loading payment details…
          </div>
        ) : !request ? (
          <div
            style={{
              marginTop: 18,
              background: "#FFFFFF",
              borderRadius: 20,
              padding: "36px 24px",
              textAlign: "center",
              border: "1px solid #E4EAE5",
            }}
          >
            <h1 style={{ margin: "0 0 8px", fontSize: 19, fontWeight: 800, color: "#0B4644" }}>
              Payment link not found
            </h1>
            <p style={{ margin: "0 0 20px", fontSize: 14, color: "#56645E", lineHeight: 1.55 }}>
              {error || "This link may be incomplete or invalid. Please ask the student to share a fresh link from CrediQ."}
            </p>
            <a
              href="https://crediq.com.ng"
              style={{
                display: "inline-block",
                padding: "11px 20px",
                borderRadius: 12,
                background: "#0B4644",
                color: "#FFFFFF",
                fontWeight: 700,
                fontSize: 14,
                textDecoration: "none",
              }}
            >
              Visit crediq.com.ng
            </a>
          </div>
        ) : (
          <>
            {/* SIGNATURE CREDIQ PERCH — Q tucked BEHIND top-right of Deep Forest card */}
            <div style={{ marginTop: 6, marginBottom: 16 }}>
              <div
                className="cq-mascot-perch"
                style={{
                  display: "flex",
                  alignItems: "flex-end",
                  justifyContent: "flex-end",
                  gap: 10,
                  paddingRight: 14,
                  marginBottom: -18,
                  position: "relative",
                  zIndex: 1,
                }}
              >
                <div
                  className="cq-speech-bubble"
                  style={{
                    maxWidth: 210,
                    fontSize: 13,
                    lineHeight: 1.35,
                    padding: "9px 13px",
                    marginBottom: 22,
                    background: "#FFFFFF",
                    color: "#0B4644",
                    border: "1px solid #DCE5E0",
                    borderRadius: "16px 16px 4px 16px",
                    boxShadow: "0 6px 16px rgba(11, 70, 68, 0.08)",
                  }}
                >
                  <div>{isPaid ? "Payment confirmed" : "Official study pass"}</div>
                  <div style={{ fontWeight: 800 }}>
                    {isPaid ? `for ${studentName}.` : `for ${studentName}.`}
                  </div>
                </div>
                <div
                  className="cq-mascot-crop"
                  style={{
                    width: 112,
                    height: 104,
                    overflow: "hidden",
                    flexShrink: 0,
                  }}
                >
                  <QMascotImage
                    pose={isPaid ? "celebration" : "proud"}
                    size={384}
                    alt="CrediQ Mascot Q"
                    style={{
                      width: "100%",
                      height: "120%",
                      objectFit: "contain",
                      objectPosition: "top center",
                    }}
                  />
                </div>
              </div>

              <div
                className="cq-nbs-card"
                style={{
                  background: "#0B4644",
                  color: "#FFFCF3",
                  borderRadius: 24,
                  padding: "24px 22px 22px",
                  position: "relative",
                  zIndex: 2,
                  boxShadow: "0 14px 32px rgba(11, 70, 68, 0.16)",
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    color: "#FAB008",
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    marginBottom: 6,
                  }}
                >
                  {isPaid ? "PAYMENT CONFIRMED" : "CREDIQ PARENT SUPPORT"}
                </div>
                <h1
                  style={{
                    margin: "0 0 8px",
                    fontSize: 23,
                    fontWeight: 800,
                    color: "#FFFFFF",
                    lineHeight: 1.2,
                    letterSpacing: "-0.02em",
                  }}
                >
                  {isPaid
                    ? `${studentName}'s CrediQ Pass is active.`
                    : `Support ${possessiveName} ${request.examTrack} preparation.`}
                </h1>
                <p
                  style={{
                    margin: 0,
                    fontSize: 13.5,
                    color: "rgba(255, 252, 243, 0.86)",
                    lineHeight: 1.52,
                  }}
                >
                  CrediQ is an online exam preparation platform helping Nigerian students practise past questions, understand difficult topics step by step, and track their real readiness before exam day.
                </p>
              </div>
            </div>

            {/* Bank-Grade Unified Invoice & Checkout Card */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 20,
                border: "1px solid #E1E8E4",
                boxShadow: "0 8px 26px rgba(11, 70, 68, 0.05)",
                overflow: "hidden",
                marginBottom: 16,
              }}
            >
              {/* Status Banner when Paid */}
              {isPaid && (
                <div
                  style={{
                    margin: "18px 20px 0",
                    padding: "16px",
                    borderRadius: 14,
                    background: "#F0FDF4",
                    border: "1px solid #BBF7D0",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <span
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: "50%",
                        background: "#16684A",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <CheckIcon size={14} color="#FFFFFF" />
                    </span>
                    <span style={{ fontSize: 14.5, fontWeight: 800, color: "#14532D" }}>
                      {justVerified ? "Payment Verified — Access Activated" : "Already Paid — No Further Payment Needed"}
                    </span>
                  </div>
                  <p style={{ margin: "0 0 10px", fontSize: 13, color: "#166534", lineHeight: 1.5 }}>
                    <strong>{studentName}</strong>&apos;s CrediQ account has been upgraded automatically. No receipt upload is required.
                  </p>
                  {request.reference && (
                    <div style={{ fontSize: 12, color: "#166534", marginBottom: 12 }}>
                      Transaction Reference: <code style={{ fontWeight: 700 }}>{request.reference}</code>
                    </div>
                  )}
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `I have just completed payment for your CrediQ ${request.examTrack} study plan (${request.planLabel}). Refresh CrediQ to start studying.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "inline-block",
                      padding: "10px 16px",
                      borderRadius: 10,
                      background: "#16684A",
                      color: "#FFFFFF",
                      fontSize: 13,
                      fontWeight: 700,
                      textDecoration: "none",
                    }}
                  >
                    Notify {studentName} on WhatsApp
                  </a>
                </div>
              )}

              {/* Status Banner when Expired */}
              {isExpired && (
                <div
                  style={{
                    margin: "18px 20px 0",
                    padding: "15px 16px",
                    borderRadius: 14,
                    background: "#FEF2F2",
                    border: "1px solid #FECACA",
                  }}
                >
                  <div style={{ fontSize: 14, fontWeight: 800, color: "#991B1B", marginBottom: 4 }}>
                    This payment link has expired
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: "#7F1D1D", lineHeight: 1.5 }}>
                    For security, payment links expire after 72 hours. Please ask <strong>{studentName}</strong> to open CrediQ and generate a new link.
                  </p>
                </div>
              )}

              {/* Structured Invoice Details Table */}
              <div style={{ padding: "20px 20px 18px" }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: "#56645E",
                    marginBottom: 14,
                  }}
                >
                  Payment Summary
                </div>

                <div style={{ display: "grid", gap: 12, fontSize: 13.5 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
                    <span style={{ color: "#5A6B68" }}>Student account</span>
                    <strong style={{ color: "#0B4644", textAlign: "right" }}>{studentName}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
                    <span style={{ color: "#5A6B68" }}>Examination</span>
                    <strong style={{ color: "#0B4644", textAlign: "right" }}>{request.examTrack} 2027</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
                    <span style={{ color: "#5A6B68" }}>Selected plan</span>
                    <strong style={{ color: "#0B4644", textAlign: "right" }}>{request.planLabel}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
                    <span style={{ color: "#5A6B68" }}>Billing terms</span>
                    <span style={{ color: "#16684A", fontWeight: 700, textAlign: "right" }}>
                      One-time payment (No auto-debit)
                    </span>
                  </div>
                  {request.sessionsCompleted > 0 && (
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
                      <span style={{ color: "#5A6B68" }}>Verified study activity</span>
                      <span style={{ color: "#0B4644", fontWeight: 700, textAlign: "right" }}>
                        {request.sessionsCompleted} practice {request.sessionsCompleted === 1 ? "session" : "sessions"} completed
                      </span>
                    </div>
                  )}
                </div>

                <div
                  style={{
                    marginTop: 16,
                    paddingTop: 14,
                    borderTop: "1px dashed #D5DFDA",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "baseline",
                    gap: 12,
                  }}
                >
                  <span style={{ fontSize: 14.5, fontWeight: 800, color: "#0B4644" }}>
                    Amount payable
                  </span>
                  <span
                    style={{
                      fontSize: 30,
                      fontWeight: 900,
                      color: "#0B4644",
                      letterSpacing: "-0.03em",
                    }}
                  >
                    ₦{Number(request.amountNgn || 0).toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Payment Action Section (Pending only) */}
              {!isPaid && !isExpired && (
                <div
                  style={{
                    borderTop: "1px solid #EDF1EF",
                    background: "#FAFBF9",
                    padding: "18px 20px 22px",
                  }}
                >
                  {error && (
                    <div
                      style={{
                        background: "#FEF2F2",
                        border: "1px solid #FECACA",
                        color: "#991B1B",
                        borderRadius: 10,
                        padding: "11px 13px",
                        fontSize: 13,
                        fontWeight: 600,
                        marginBottom: 14,
                      }}
                    >
                      {error}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleCheckout}
                    disabled={paying || verifying}
                    style={{
                      width: "100%",
                      height: 52,
                      borderRadius: 14,
                      border: "none",
                      background: paying || verifying ? "#64748B" : "#0B4644",
                      color: "#FFFFFF",
                      fontFamily: "'Onest', sans-serif",
                      fontSize: 15.5,
                      fontWeight: 800,
                      cursor: paying || verifying ? "wait" : "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                    }}
                  >
                    <LockIcon size={15} color="#FAB008" />
                    <span>
                      {verifying
                        ? "Confirming payment…"
                        : paying
                        ? "Redirecting to Paystack…"
                        : `Pay ₦${Number(request.amountNgn || 0).toLocaleString()} Securely`}
                    </span>
                  </button>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "center",
                      flexWrap: "wrap",
                      gap: 6,
                      marginTop: 12,
                    }}
                  >
                    {["Bank Transfer", "OPay", "PalmPay", "Debit Card", "USSD"].map((m) => (
                      <span
                        key={m}
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: "#3F5754",
                          background: "#FFFFFF",
                          border: "1px solid #DCE5E0",
                          padding: "4px 9px",
                          borderRadius: 999,
                        }}
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                  <div
                    style={{
                      marginTop: 9,
                      textAlign: "center",
                      fontSize: 11.5,
                      color: "#5A6B68",
                      lineHeight: 1.45,
                    }}
                  >
                    No CrediQ account required. Card and bank details are processed exclusively by Paystack.
                  </div>

                  {returnedReference && (
                    <button
                      type="button"
                      onClick={() => verifyPayment(returnedReference)}
                      disabled={verifying}
                      style={{
                        width: "100%",
                        marginTop: 12,
                        height: 42,
                        borderRadius: 12,
                        border: "1px solid #0B4644",
                        background: "#FFFFFF",
                        color: "#0B4644",
                        fontFamily: "'Onest', sans-serif",
                        fontSize: 13.5,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {verifying ? "Checking status…" : "Already completed transfer? Check Payment Status"}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Quiet Verification & 3-Step Assurance Footer */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 18,
                border: "1px solid #E1E8E4",
                padding: "18px 18px",
                fontSize: 12.5,
                color: "#4B5D5A",
                lineHeight: 1.55,
              }}
            >
              <div style={{ fontWeight: 800, color: "#0B4644", marginBottom: 12, fontSize: 13 }}>
                How this works
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 14 }}>
                {[
                  { n: "1", t: `Confirm with ${studentName} if unsure` },
                  { n: "2", t: "Complete one-time payment on Paystack" },
                  { n: "3", t: `${studentName}'s Pass unlocks in seconds` },
                ].map((s) => (
                  <div
                    key={s.n}
                    style={{
                      background: "#FAFBF9",
                      border: "1px solid #E8EFEA",
                      borderRadius: 12,
                      padding: "10px 10px",
                    }}
                  >
                    <div
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: "50%",
                        background: "#0B4644",
                        color: "#FAB008",
                        fontSize: 11.5,
                        fontWeight: 900,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        marginBottom: 6,
                      }}
                    >
                      {s.n}
                    </div>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: "#0B4644", lineHeight: 1.35 }}>
                      {s.t}
                    </div>
                  </div>
                ))}
              </div>
              <div
                style={{
                  paddingTop: 11,
                  borderTop: "1px solid #EDF1EF",
                  display: "flex",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 8,
                  fontSize: 12,
                }}
              >
                <span>
                  Official site:{" "}
                  <a href="https://crediq.com.ng" target="_blank" rel="noopener noreferrer" style={{ color: "#0B4644", fontWeight: 700 }}>
                    crediq.com.ng
                  </a>
                </span>
                <span>
                  Support:{" "}
                  <a
                    href="https://wa.me/2348028278538?text=Hello%20CrediQ%20Support%2C%20I%20am%20a%20parent%20inquiring%20about%20a%20payment%20request."
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "#0B4644", fontWeight: 700 }}
                  >
                    +234 802 827 8538
                  </a>
                </span>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
