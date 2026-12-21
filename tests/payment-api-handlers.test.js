/* global process */
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.PAYSTACK_SECRET_KEY = "sk_test_harness_only";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service_role_harness_only";

const SUPABASE = "https://glkzjciuoqdcfkkavioj.supabase.co";
const USER = { id: "learner-test-001", email: "learner@example.test" };
const handlers = await Promise.all([
  import("../api/verify-payment.js"),
  import("../api/webhook.js"),
]);
const verifyPayment = handlers[0].default;
const webhook = handlers[1].default;

function response(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
}

function makeReq({ method = "POST", body = {}, rawBody, headers = {} } = {}) {
  return {
    method,
    body,
    ...(rawBody !== undefined ? { rawBody: Buffer.from(rawBody) } : {}),
    headers: { "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 200) + 1}`, ...headers },
    socket: { remoteAddress: "198.51.100.10" },
  };
}

function successfulTransaction(overrides = {}) {
  return {
    id: 12345,
    status: "success",
    amount: 79000,
    currency: "NGN",
    reference: "harness-ref-0001",
    paid_at: "2026-12-20T10:00:00.000Z",
    customer: { email: USER.email },
    metadata: { uid: USER.id, purpose: "premium_single_monthly", examTrack: "JAMB" },
    ...overrides,
  };
}

function installFetch({ authStatus = 200, tx = successfulTransaction(), rpc = {}, learnerRows = [{ id: USER.id }], onRequest = () => {} } = {}) {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    const call = { url: href, options };
    calls.push(call);
    onRequest(call);

    if (href.endsWith("/auth/v1/user")) {
      return authStatus === 200 ? response(USER) : response({ message: "unauthorized" }, authStatus);
    }
    if (href.includes("api.paystack.co/transaction/verify/")) {
      const currentTransaction = typeof tx === "function" ? tx() : tx;
      return response({ status: true, data: currentTransaction });
    }
    if (href.includes("/rest/v1/learner_profiles?")) return response(learnerRows);
    if (href.includes("/rest/v1/rpc/")) {
      const fn = href.split("/").pop();
      const configured = rpc[fn];
      if (configured?.status && configured.status >= 400) return response({ message: configured.message || "RPC failed" }, configured.status);
      return response(configured?.data ?? [{ payment_id: "payment-harness", entitlement_id: "entitlement-harness" }]);
    }
    // Security event writes and monitor notifications are intentionally inert.
    return response({});
  };
  return {
    calls,
    restore() { globalThis.fetch = originalFetch; },
  };
}

test("verification reports safe diagnostics when the Supabase service-role key is missing", async () => {
  const original = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const fake = installFetch();
  try {
    const res = makeRes();
    await verifyPayment(makeReq({
      body: { reference: "harness-ref-0001" },
      headers: { authorization: "Bearer fake-jwt" },
    }), res);
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.code, "SUPABASE_SERVICE_ROLE_KEY_MISSING");
    assert.equal(res.body.diagnostics.serviceRoleKeyConfigured, false);
    assert.equal(res.body.diagnostics.vercelEnvironment, process.env.VERCEL_ENV || "unknown");
    assert.equal(fake.calls.some((c) => c.url.includes("api.paystack.co")), false);
  } finally {
    fake.restore();
    if (original === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = original;
  }
});

test("verification rejects unauthenticated requests before contacting Paystack", async () => {
  const fake = installFetch({ authStatus: 401 });
  try {
    const res = makeRes();
    await verifyPayment(makeReq({ body: { reference: "harness-ref-0001" } }), res);
    assert.equal(res.statusCode, 401);
    assert.equal(fake.calls.some((c) => c.url.includes("api.paystack.co")), false);
  } finally { fake.restore(); }
});

test("verification rejects a Paystack transaction below the configured threshold", async () => {
  const fake = installFetch({ tx: successfulTransaction({ amount: 78000 }) });
  try {
    const res = makeRes();
    await verifyPayment(makeReq({ body: { reference: "harness-ref-0001" }, headers: { authorization: "Bearer fake-jwt" } }), res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.verified, false);
    assert.equal(fake.calls.some((c) => c.url.includes("/rpc/record_verified_payment_and_grant_entitlement")), false);
  } finally { fake.restore(); }
});

test("verified transaction metadata overrides a client-supplied purpose", async () => {
  let recordedArgs;
  const fake = installFetch({
    onRequest(call) {
      if (call.url.endsWith("/rpc/record_verified_payment_and_grant_entitlement")) recordedArgs = JSON.parse(call.options.body);
    },
  });
  try {
    const res = makeRes();
    await verifyPayment(makeReq({
      body: { reference: "harness-ref-0001", purpose: "profile_edit" },
      headers: { authorization: "Bearer fake-jwt" },
    }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.verified, true);
    assert.equal(res.body.purpose, "premium_single_monthly");
    assert.equal(recordedArgs.p_entitlement_type, "premium");
    assert.equal(fake.calls.some((c) => c.url.endsWith("/rpc/credit_referral_conversion_for_payment_v2")), true);
  } finally { fake.restore(); }
});

test("verification rejects a transaction whose metadata UID belongs to another learner", async () => {
  const fake = installFetch({ tx: successfulTransaction({ metadata: { uid: "someone-else", purpose: "premium_single_monthly" } }) });
  try {
    const res = makeRes();
    await verifyPayment(makeReq({ body: { reference: "harness-ref-0001" }, headers: { authorization: "Bearer fake-jwt" } }), res);
    assert.equal(res.statusCode, 403);
    assert.equal(fake.calls.some((c) => c.url.endsWith("/rpc/record_verified_payment_and_grant_entitlement")), false);
  } finally { fake.restore(); }
});

test("verification rejects a transaction with no UID or customer email identity anchor", async () => {
  const fake = installFetch({
    tx: successfulTransaction({ customer: {}, metadata: { purpose: "premium_single_monthly", examTrack: "JAMB" } }),
  });
  try {
    const res = makeRes();
    await verifyPayment(makeReq({
      body: { reference: "harness-ref-0001" },
      headers: { authorization: "Bearer fake-jwt" },
    }), res);
    assert.equal(res.statusCode, 403);
    assert.match(res.body.error, /could not verify that this payment belongs/i);
    assert.equal(fake.calls.some((c) => c.url.endsWith("/rpc/record_verified_payment_and_grant_entitlement")), false);
    assert.ok(fake.calls.some((c) => c.url.includes("/rest/v1/security_events")));
  } finally { fake.restore(); }
});

test("verification does not report success when the payment entitlement RPC fails", async () => {
  const fake = installFetch({ rpc: { record_verified_payment_and_grant_entitlement: { status: 500, message: "synthetic DB failure" } } });
  try {
    const res = makeRes();
    await verifyPayment(makeReq({ body: { reference: "harness-ref-0001" }, headers: { authorization: "Bearer fake-jwt" } }), res);
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.verified, false);
    assert.equal(res.body.code, "ENTITLEMENT_GRANT_RETRYABLE");
  } finally { fake.restore(); }
});

test("pending Paystack transaction is returned as retryable, not a permanent failure", async () => {
  const fake = installFetch({ tx: successfulTransaction({ status: "pending" }) });
  try {
    const res = makeRes();
    await verifyPayment(makeReq({ body: { reference: "harness-ref-0001" }, headers: { authorization: "Bearer fake-jwt" } }), res);
    assert.equal(res.statusCode, 202);
    assert.equal(res.body.verified, false);
    assert.equal(res.body.code, "PAYMENT_PENDING");
    assert.equal(fake.calls.some((c) => c.url.endsWith("/rpc/record_verified_payment_and_grant_entitlement")), false);
  } finally { fake.restore(); }
});

test("an already-pending payment can be rechecked and recovered after Paystack confirms it", async () => {
  let transactionStatus = "pending";
  let entitlementGrantCalls = 0;
  const fake = installFetch({
    tx: () => successfulTransaction({ status: transactionStatus }),
    onRequest(call) {
      if (call.url.endsWith("/rpc/record_verified_payment_and_grant_entitlement")) entitlementGrantCalls += 1;
    },
  });
  try {
    const request = () => makeReq({
      body: { reference: "existing-pending-reference" },
      headers: { authorization: "Bearer fake-jwt" },
    });
    const firstResponse = makeRes();
    await verifyPayment(request(), firstResponse);
    assert.equal(firstResponse.statusCode, 202);
    assert.equal(firstResponse.body.code, "PAYMENT_PENDING");
    assert.equal(entitlementGrantCalls, 0);
    transactionStatus = "success";
    const recoveryResponse = makeRes();
    await verifyPayment(request(), recoveryResponse);
    assert.equal(recoveryResponse.statusCode, 200);
    assert.equal(recoveryResponse.body.verified, true);
    assert.equal(recoveryResponse.body.reference, "existing-pending-reference");
    assert.equal(entitlementGrantCalls, 1);
  } finally { fake.restore(); }
});
test("referral RPC failure does not turn a verified student payment into a failure", async () => {
  const fake = installFetch({ rpc: { credit_referral_conversion_for_payment_v2: { status: 503, message: "synthetic referral outage" } } });
  try {
    const res = makeRes();
    await verifyPayment(makeReq({ body: { reference: "harness-ref-0001" }, headers: { authorization: "Bearer fake-jwt" } }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.verified, true);
  } finally { fake.restore(); }
});

test("full refund webhook delegates atomic reconciliation to the refund RPC", async () => {
  const event = {
    event: "refund.processed",
    data: {
      transaction_reference: "refund-reference-0001",
      amount: 79000,
      customer: { email: USER.email },
    },
  };
  const signature = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
    .update(JSON.stringify(event)).digest("hex");
  let refundArgs;
  const fake = installFetch({
    rpc: {
      process_paystack_refund: {
        data: [{
          payment_id: "payment-harness",
          payment_status: "refunded",
          revoked_entitlements: 1,
          reversed_commissions: 1,
          outcome: "refunded",
        }],
      },
    },
    onRequest(call) {
      if (call.url.endsWith("/rpc/process_paystack_refund")) {
        refundArgs = JSON.parse(call.options.body);
      }
    },
  });
  try {
    const res = makeRes();
    await webhook(makeReq({ body: event, headers: { "x-paystack-signature": signature } }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.event, "refund.processed");
    assert.deepEqual(refundArgs, {
      p_provider_transaction_id: "refund-reference-0001",
      p_refund_amount: 790,
    });
    assert.equal(fake.calls.some(call => /\/rest\/v1\/(payments|entitlements)\?/.test(call.url)), false);
  } finally { fake.restore(); }
});

test("refund webhook asks Paystack to retry when atomic database processing fails", async () => {
  const event = {
    event: "refund.processed",
    data: { transaction_reference: "refund-reference-0002", amount: 79000 },
  };
  const signature = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
    .update(JSON.stringify(event)).digest("hex");
  const fake = installFetch({
    rpc: { process_paystack_refund: { status: 503, message: "synthetic refund DB outage" } },
  });
  try {
    const res = makeRes();
    await webhook(makeReq({ body: event, headers: { "x-paystack-signature": signature } }), res);
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.retryable, true);
  } finally { fake.restore(); }
});

test("partial refund webhook is flagged for review without revoking the entitlement", async () => {
  const event = {
    event: "refund.processed",
    data: { transaction_reference: "refund-reference-0003", amount: 30000 },
  };
  const signature = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
    .update(JSON.stringify(event)).digest("hex");
  const fake = installFetch({
    rpc: {
      process_paystack_refund: {
        data: [{
          payment_id: "payment-harness",
          payment_status: "verified",
          revoked_entitlements: 0,
          reversed_commissions: 0,
          outcome: "partial_refund_review_required",
        }],
      },
    },
  });
  try {
    const res = makeRes();
    await webhook(makeReq({ body: event, headers: { "x-paystack-signature": signature } }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.reconciliationRequired, true);
  } finally { fake.restore(); }
});

test("refund webhook with missing reference is logged for manual reconciliation", async () => {
  const event = { event: "refund.processed", data: { amount: 79000 } };
  const signature = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
    .update(JSON.stringify(event)).digest("hex");
  const fake = installFetch();
  try {
    const res = makeRes();
    await webhook(makeReq({ body: event, headers: { "x-paystack-signature": signature } }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.reconciliationRequired, true);
    assert.equal(fake.calls.some(call => call.url.endsWith("/rpc/process_paystack_refund")), false);
    assert.ok(fake.calls.some(call => call.url.includes("/rest/v1/security_events")));
  } finally { fake.restore(); }
});

test("webhook rejects an invalid HMAC signature", async () => {
  const fake = installFetch();
  try {
    const res = makeRes();
    await webhook(makeReq({ body: { event: "charge.success", data: {} }, headers: { "x-paystack-signature": "not-a-valid-signature" } }), res);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.error, "Invalid signature");
    assert.equal(fake.calls.some((c) => c.url.includes("/rpc/")), false);
  } finally { fake.restore(); }
});

test("webhook verifies the exact raw request bytes instead of re-serialized JSON", async () => {
  const rawBody = '{  "event" : "charge.success", "data" : ' +
    JSON.stringify(successfulTransaction()) + '  }';
  const event = JSON.parse(rawBody);
  const signature = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY).update(rawBody).digest("hex");
  const fake = installFetch();
  try {
    const res = makeRes();
    await webhook(makeReq({ body: event, rawBody, headers: { "x-paystack-signature": signature } }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.granted, true);
  } finally { fake.restore(); }
});

test("webhook accepts a valid HMAC fixture and records payment before referral credit", async () => {
  const event = { event: "charge.success", data: successfulTransaction() };
  const signature = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY).update(JSON.stringify(event)).digest("hex");
  const rpcOrder = [];
  const fake = installFetch({
    onRequest(call) {
      if (call.url.includes("/rest/v1/rpc/")) rpcOrder.push(call.url.split("/").pop());
    },
  });
  try {
    const res = makeRes();
    await webhook(makeReq({ body: event, headers: { "x-paystack-signature": signature } }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.granted, true);
    assert.deepEqual(rpcOrder, [
      "record_verified_payment_and_grant_entitlement",
      "credit_referral_conversion_for_payment_v2",
    ]);
  } finally { fake.restore(); }
});

test("webhook asks Paystack to retry when referral commission processing fails", async () => {
  const event = { event: "charge.success", data: successfulTransaction() };
  const signature = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY).update(JSON.stringify(event)).digest("hex");
  const fake = installFetch({ rpc: { credit_referral_conversion_for_payment_v2: { status: 503, message: "synthetic referral outage" } } });
  try {
    const res = makeRes();
    await webhook(makeReq({ body: event, headers: { "x-paystack-signature": signature } }), res);
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.error, "Referral commission processing deferred");
  } finally { fake.restore(); }
});

test("webhook requests retry when a successful payment cannot yet be mapped to a learner", async () => {
  const event = { event: "charge.success", data: successfulTransaction() };
  const signature = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY).update(JSON.stringify(event)).digest("hex");
  const fake = installFetch({ learnerRows: [] });
  try {
    const res = makeRes();
    await webhook(makeReq({ body: event, headers: { "x-paystack-signature": signature } }), res);
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.retryable, true);
    assert.equal(fake.calls.some((c) => c.url.endsWith("/rpc/record_verified_payment_and_grant_entitlement")), false);
  } finally { fake.restore(); }
});

test("webhook returns retryable failure when payment entitlement recording fails", async () => {
  const event = { event: "charge.success", data: successfulTransaction() };
  const signature = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY).update(JSON.stringify(event)).digest("hex");
  const fake = installFetch({ rpc: { record_verified_payment_and_grant_entitlement: { status: 500, message: "synthetic DB failure" } } });
  try {
    const res = makeRes();
    await webhook(makeReq({ body: event, headers: { "x-paystack-signature": signature } }), res);
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.error, "Database entitlement grant failed");
  } finally { fake.restore(); }
});

test("subject-change payment grants only a temporary subject_change entitlement, never Premium", async () => {
  let recordedArgs;
  const fake = installFetch({
    tx: successfulTransaction({
      amount: 45000,
      metadata: { uid: USER.id, purpose: "subject_change", examTrack: "JAMB" },
    }),
    onRequest(call) {
      if (call.url.endsWith("/rpc/record_verified_payment_and_grant_entitlement")) {
        recordedArgs = JSON.parse(call.options.body);
      }
    },
  });
  try {
    const before = Date.now();
    const res = makeRes();
    await verifyPayment(makeReq({
      body: { reference: "subject-change-ref-01", purpose: "premium_single_monthly" },
      headers: { authorization: "Bearer fake-jwt" },
    }), res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.verified, true);
    assert.equal(res.body.purpose, "subject_change");
    assert.equal(recordedArgs.p_entitlement_type, "subject_change");
    assert.equal(recordedArgs.p_amount, 450);
    assert.equal(fake.calls.some((c) => c.url.endsWith("/rpc/credit_referral_conversion_for_payment_v2")), false);
    const expiry = Date.parse(recordedArgs.p_expires_at);
    assert.ok(expiry >= before + 23 * 60 * 60 * 1000);
    assert.ok(expiry <= Date.now() + 25 * 60 * 60 * 1000);
  } finally { fake.restore(); }
});

test("replaying the same successful webhook reference repeats the idempotent RPC keys", async () => {
  const event = { event: "charge.success", data: successfulTransaction({ reference: "duplicate-webhook-ref-01" }) };
  const signature = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY).update(JSON.stringify(event)).digest("hex");
  const rpcCalls = [];
  const fake = installFetch({
    onRequest(call) {
      if (call.url.includes("/rest/v1/rpc/")) {
        rpcCalls.push({ name: call.url.split("/").pop(), args: JSON.parse(call.options.body) });
      }
    },
  });
  try {
    const first = makeRes();
    const second = makeRes();
    await webhook(makeReq({ body: event, headers: { "x-paystack-signature": signature } }), first);
    await webhook(makeReq({ body: event, headers: { "x-paystack-signature": signature } }), second);

    assert.equal(first.statusCode, 200);
    assert.equal(second.statusCode, 200);
    assert.equal(first.body.granted, true);
    assert.equal(second.body.granted, true);
    const paymentCalls = rpcCalls.filter((c) => c.name === "record_verified_payment_and_grant_entitlement");
    const commissionCalls = rpcCalls.filter((c) => c.name === "credit_referral_conversion_for_payment_v2");
    assert.equal(paymentCalls.length, 2);
    assert.equal(commissionCalls.length, 2);
    assert.ok(paymentCalls.every((c) => c.args.p_provider_transaction_id === "duplicate-webhook-ref-01"));
    assert.ok(commissionCalls.every((c) => c.args.p_provider_transaction_id === "duplicate-webhook-ref-01"));
  } finally { fake.restore(); }
});



test("webhook records and alerts on successful Paystack charges with unsupported purpose or amount", async () => {
  const event = {
    event: "charge.success",
    data: successfulTransaction({
      amount: 1000,
      metadata: { uid: USER.id, purpose: "unrecognized_purchase" },
    }),
  };
  const signature = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
    .update(JSON.stringify(event)).digest("hex");
  const fake = installFetch();
  try {
    const res = makeRes();
    await webhook(makeReq({ body: event, headers: { "x-paystack-signature": signature } }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.skipped, "manual_reconciliation_required");
    const alertCall = fake.calls.find((call) => call.url.includes("/rest/v1/security_events"));
    assert.ok(alertCall, "expected durable security-event record");
    const payload = JSON.parse(alertCall.options.body);
    assert.equal(payload.event_type, "paystack_payment_reconciliation_required");
    assert.equal(payload.severity, "high");
    assert.equal(payload.metadata.purpose, "unrecognized_purchase");
  } finally { fake.restore(); }
});
