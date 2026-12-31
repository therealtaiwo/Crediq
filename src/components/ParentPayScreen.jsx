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

export default function ParentPayScreen({ token }) {
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [request, setRequest] = useState(null);
  const [parentEmail, setParentEmail] = useState("");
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
      setError("Network error while loading this payment request. Please check your connection and reload.");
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
          // Clean query params so refresh stays neat
          try {
            window.history.replaceState({}, "", `/parent-pay/${encodeURIComponent(token)}`);
          } catch {}
        } else if (data?.pending) {
          setError("Your payment is still being confirmed by Paystack. Wait 10 seconds and tap Check Status again.");
        } else {
          setError(data?.error || "Payment has not been confirmed yet. If you were debited, please wait a moment and tap Check Status.");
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
          parentEmail: parentEmail.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.code === "ALREADY_PAID" && data?.request) {
        setRequest(data.request);
        return;
      }
      if (!res.ok || !data?.authorizationUrl) {
        setError(data?.error || "Could not open secure Paystack checkout. Please try again.");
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
  const isPaid = request?.status === "paid";
  const isExpired = request?.status === "expired";

  return (
    <div
      style={{
        minHeight: "100dvh",
        background: "#FFFCF3",
        color: "#0B4644",
        fontFamily: "'Onest', -apple-system, BlinkMacSystemFont, sans-serif",
        padding: "20px 16px 56px",
      }}
    >
      <div style={{ maxWidth: 520, margin: "0 auto" }}>
        {/* Official CrediQ Header */}
        <header
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingBottom: 16,
            marginBottom: 20,
            borderBottom: "1px solid #E4EAE5",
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
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: "#16684A",
              background: "#ECF8F1",
              border: "1px solid #C5E5D2",
              padding: "5px 11px",
              borderRadius: 999,
            }}
          >
            Official Parent Support
          </span>
        </header>

        {loading ? (
          <div
            style={{
              background: "#FFFFFF",
              borderRadius: 24,
              padding: "42px 24px",
              textAlign: "center",
              border: "1px solid #E4EAE5",
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 700, color: "#0B4644" }}>
              Loading payment details…
            </div>
          </div>
        ) : !request ? (
          <div
            style={{
              background: "#FFFFFF",
              borderRadius: 24,
              padding: "32px 22px",
              textAlign: "center",
              border: "1px solid #E4EAE5",
            }}
          >
            <div style={{ fontSize: 20, fontWeight: 800, marginBottom: 8 }}>
              Payment link not found
            </div>
            <p style={{ fontSize: 14, color: "#56645E", lineHeight: 1.55, marginBottom: 18 }}>
              {error || "This link may be incomplete or invalid. Please ask your child to share a fresh link from CrediQ."}
            </p>
            <a
              href="https://crediq.com.ng"
              style={{
                display: "inline-block",
                padding: "12px 22px",
                borderRadius: 14,
                background: "#0B4644",
                color: "#FFFFFF",
                fontWeight: 800,
                fontSize: 14,
                textDecoration: "none",
              }}
            >
              Visit crediq.com.ng
            </a>
          </div>
        ) : (
          <>
            {/* Hero Intro Card */}
            <div
              style={{
                background: "linear-gradient(155deg, #0B4644 0%, #052928 100%)",
                color: "#FFFDF8",
                borderRadius: 24,
                padding: "24px 22px",
                marginBottom: 16,
                border: "1.5px solid rgba(250, 176, 8, 0.35)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <div style={{ width: 72, height: 72, flexShrink: 0 }}>
                  <QMascotImage
                    pose={isPaid ? "celebration" : "proud"}
                    size={256}
                    alt="CrediQ Mascot Q"
                    style={{ width: "100%", height: "100%", objectFit: "contain" }}
                  />
                </div>
                <div>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: "#FAB008",
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      marginBottom: 4,
                    }}
                  >
                    {isPaid ? "PAYMENT CONFIRMED" : "CREDIQ PARENT SUPPORT"}
                  </div>
                  <h1
                    style={{
                      margin: 0,
                      fontSize: 22,
                      fontWeight: 900,
                      lineHeight: 1.2,
                      letterSpacing: "-0.02em",
                    }}
                  >
                    {isPaid
                      ? `${studentName}'s Premium access is now active.`
                      : "Support your child's preparation."}
                  </h1>
                </div>
              </div>
              <p
                style={{
                  margin: "14px 0 0",
                  fontSize: 13.5,
                  color: "rgba(255, 253, 248, 0.84)",
                  lineHeight: 1.5,
                }}
              >
                CrediQ helps students practise real {request.examTrack} past questions, understand difficult topics step by step, and track their exam readiness before exam day.
              </p>
            </div>

            {/* Verified Success Banner */}
            {isPaid && (
              <div
                style={{
                  background: "#ECF8F1",
                  border: "1.5px solid #86EFAC",
                  borderRadius: 20,
                  padding: "18px 18px",
                  marginBottom: 16,
                }}
              >
                <div style={{ fontSize: 15, fontWeight: 900, color: "#14532D", marginBottom: 6 }}>
                  ✅ {justVerified ? "Thank you! Payment verified." : "Already paid — no further payment needed."}
                </div>
                <p style={{ margin: "0 0 12px", fontSize: 13.5, color: "#166534", lineHeight: 1.5 }}>
                  <strong>{studentName}</strong> now has full CrediQ Premium access automatically on their account. No receipt upload is required.
                </p>
                {request.reference && (
                  <div style={{ fontSize: 12, color: "#166534", marginBottom: 12 }}>
                    Paystack Reference: <strong>{request.reference}</strong>
                  </div>
                )}
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `I've just paid for your CrediQ ${request.examTrack} Premium access (${request.planLabel}). Refresh CrediQ and keep studying well!`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "block",
                    width: "100%",
                    textAlign: "center",
                    padding: "12px 16px",
                    borderRadius: 14,
                    background: "#16684A",
                    color: "#FFFFFF",
                    fontWeight: 800,
                    fontSize: 14,
                    textDecoration: "none",
                  }}
                >
                  Let {studentName} know on WhatsApp →
                </a>
              </div>
            )}

            {/* Expired Banner */}
            {isExpired && (
              <div
                style={{
                  background: "#FEF2F2",
                  border: "1.5px solid #FECACA",
                  borderRadius: 20,
                  padding: "18px 18px",
                  marginBottom: 16,
                }}
              >
                <div style={{ fontSize: 15, fontWeight: 900, color: "#991B1B", marginBottom: 6 }}>
                  This payment request has expired
                </div>
                <p style={{ margin: 0, fontSize: 13.5, color: "#7F1D1D", lineHeight: 1.5 }}>
                  For your security, parent support links expire after 72 hours. Please ask <strong>{studentName}</strong> to open CrediQ and share a fresh link.
                </p>
              </div>
            )}

            {/* Read-Only Request Summary Card */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 22,
                padding: "20px 18px",
                border: "1px solid #E4EAE5",
                boxShadow: "0 10px 28px rgba(11, 70, 68, 0.06)",
                marginBottom: 16,
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  color: "#56645E",
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  marginBottom: 12,
                }}
              >
                Payment Request Summary
              </div>

              <div style={{ display: "grid", gap: 11, fontSize: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, borderBottom: "1px solid #F1F5F2", paddingBottom: 9 }}>
                  <span style={{ color: "#56645E" }}>Student receiving access</span>
                  <strong style={{ textAlign: "right" }}>{studentName}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, borderBottom: "1px solid #F1F5F2", paddingBottom: 9 }}>
                  <span style={{ color: "#56645E" }}>Exam track</span>
                  <strong>{request.examTrack} 2027</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, borderBottom: "1px solid #F1F5F2", paddingBottom: 9 }}>
                  <span style={{ color: "#56645E" }}>Selected plan</span>
                  <strong style={{ textAlign: "right" }}>{request.planLabel}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, borderBottom: "1px solid #F1F5F2", paddingBottom: 9 }}>
                  <span style={{ color: "#56645E" }}>Access duration</span>
                  <span style={{ textAlign: "right", fontWeight: 600, maxWidth: 260 }}>
                    {request.durationLabel}
                  </span>
                </div>
                {request.sessionsCompleted > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, borderBottom: "1px solid #F1F5F2", paddingBottom: 9 }}>
                    <span style={{ color: "#56645E" }}>Study activity on CrediQ</span>
                    <strong style={{ color: "#16684A", textAlign: "right" }}>
                      {request.sessionsCompleted} practice {request.sessionsCompleted === 1 ? "session" : "sessions"} completed
                    </strong>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, paddingTop: 4 }}>
                  <span style={{ fontSize: 15, fontWeight: 800 }}>Exact amount payable</span>
                  <span style={{ fontSize: 28, fontWeight: 900, color: "#0B4644", letterSpacing: "-0.03em" }}>
                    ₦{Number(request.amountNgn || 0).toLocaleString()}
                  </span>
                </div>
              </div>

              <div
                style={{
                  marginTop: 14,
                  background: "#F2FAF5",
                  border: "1px solid #CBE6D5",
                  borderRadius: 14,
                  padding: "10px 12px",
                  fontSize: 12.5,
                  color: "#16684A",
                  fontWeight: 700,
                }}
              >
                ✓ One-time payment · Zero auto-debit · Your card or bank is never charged again.
              </div>
            </div>

            {error && (
              <div
                style={{
                  background: "#FEF2F2",
                  border: "1px solid #FECACA",
                  color: "#991B1B",
                  borderRadius: 14,
                  padding: "12px 14px",
                  fontSize: 13,
                  fontWeight: 600,
                  marginBottom: 14,
                }}
              >
                {error}
              </div>
            )}

            {/* Pending Checkout Controls */}
            {!isPaid && !isExpired && (
              <div
                style={{
                  background: "#FFFFFF",
                  borderRadius: 22,
                  padding: "18px 18px 20px",
                  border: "1px solid #E4EAE5",
                  marginBottom: 16,
                }}
              >
                <label
                  htmlFor="parent-receipt-email"
                  style={{
                    display: "block",
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: "#0B4644",
                    marginBottom: 6,
                  }}
                >
                  Your email for payment receipt <span style={{ color: "#64748B", fontWeight: 500 }}>(optional)</span>
                </label>
                <input
                  id="parent-receipt-email"
                  type="email"
                  value={parentEmail}
                  onChange={(e) => setParentEmail(e.target.value)}
                  placeholder="e.g. parent@gmail.com"
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    height: 46,
                    borderRadius: 12,
                    border: "1px solid #CBD5CE",
                    padding: "0 13px",
                    fontSize: 14,
                    fontFamily: "'Onest', sans-serif",
                    color: "#0B4644",
                    marginBottom: 14,
                  }}
                />

                <button
                  type="button"
                  onClick={handleCheckout}
                  disabled={paying || verifying}
                  style={{
                    width: "100%",
                    height: 54,
                    borderRadius: 16,
                    border: "none",
                    background: paying || verifying ? "#94A3B8" : "#FAB008",
                    color: "#042F2E",
                    fontFamily: "'Onest', sans-serif",
                    fontSize: 16,
                    fontWeight: 900,
                    cursor: paying || verifying ? "wait" : "pointer",
                    boxShadow: "0 12px 26px rgba(250, 176, 8, 0.32)",
                  }}
                >
                  {verifying
                    ? "Confirming your payment…"
                    : paying
                    ? "Opening Secure Paystack…"
                    : `Continue to Secure Payment · ₦${Number(request.amountNgn || 0).toLocaleString()} →`}
                </button>

                <div style={{ textAlign: "center", fontSize: 12, color: "#56645E", marginTop: 10 }}>
                  Secured by <strong>Paystack</strong> · Pay with Bank Transfer, OPay, PalmPay, Card or USSD · No CrediQ account needed.
                </div>

                {returnedReference && (
                  <button
                    type="button"
                    onClick={() => verifyPayment(returnedReference)}
                    disabled={verifying}
                    style={{
                      width: "100%",
                      marginTop: 10,
                      height: 42,
                      borderRadius: 12,
                      border: "1px solid #0B4644",
                      background: "transparent",
                      color: "#0B4644",
                      fontFamily: "'Onest', sans-serif",
                      fontSize: 13.5,
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    {verifying ? "Checking…" : "Already completed transfer? Check Payment Status"}
                  </button>
                )}
              </div>
            )}

            {/* Calm Trust, Safety & Verification Box */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 20,
                padding: "18px 18px",
                border: "1px solid #E4EAE5",
                fontSize: 13,
                color: "#475569",
                lineHeight: 1.55,
              }}
            >
              <div style={{ fontWeight: 800, color: "#0B4644", marginBottom: 8, fontSize: 14 }}>
                How to verify &amp; what happens after payment
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 7 }}>
                <li>
                  <strong>Confirm with your child first:</strong> If you are unsure about this link, please call or message <strong>{studentName}</strong> directly before paying.
                </li>
                <li>
                  <strong>Automatic activation:</strong> As soon as Paystack confirms payment, <strong>{studentName}</strong>&apos;s CrediQ account upgrades automatically within seconds.
                </li>
                <li>
                  <strong>Safe &amp; private:</strong> CrediQ never sees or stores your card or bank details. Payment is processed directly by Paystack.
                </li>
                <li>
                  <strong>Verify CrediQ independently:</strong> Visit{" "}
                  <a href="https://crediq.com.ng" target="_blank" rel="noopener noreferrer" style={{ color: "#16684A", fontWeight: 700 }}>
                    crediq.com.ng
                  </a>{" "}
                  or reach official support on{" "}
                  <a
                    href="https://wa.me/2348028278538?text=Hello%20CrediQ%20Support%2C%20I%20am%20a%20parent%20inquiring%20about%20a%20payment%20request."
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "#16684A", fontWeight: 700 }}
                  >
                    WhatsApp (+234 802 827 8538)
                  </a>.
                </li>
              </ul>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
