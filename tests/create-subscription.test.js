import test from "node:test";
import assert from "node:assert/strict";

process.env.VERCEL_ENV = "preview";
process.env.PAYSTACK_TEST_SECRET_KEY = "sk_test_checkout_harness";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service_role_checkout_harness";

const { default: createSubscription } = await import("../api/create-subscription.js");

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
}

function makeReq(body) {
  return {
    method: "POST",
    body,
    headers: { authorization: "Bearer fake-user-jwt" },
  };
}

function installFetch() {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: "learner-test", email: "learner@example.test" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (String(url).includes("api.paystack.co/transaction/initialize")) {
      return new Response(JSON.stringify({
        status: true,
        data: { authorization_url: "https://checkout.example.test", reference: "test-reference" },
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error(`Unexpected network request: ${url}`);
  };
  return { calls, restore() { globalThis.fetch = original; } };
}

test("checkout rejects an unsupported explicit purpose without contacting Paystack", async () => {
  const fake = installFetch();
  try {
    const res = makeRes();
    await createSubscription(makeReq({ purpose: "unrecognized_purchase", examTrack: "JAMB" }), res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, "UNSUPPORTED_PAYMENT_PURPOSE");
    assert.equal(fake.calls.some((call) => call.url.includes("api.paystack.co")), false);
  } finally {
    fake.restore();
  }
});

test("checkout rejects an unsupported exam track without contacting Paystack", async () => {
  const fake = installFetch();
  try {
    const res = makeRes();
    await createSubscription(makeReq({ purpose: "premium_single_monthly", examTrack: "WAEC" }), res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, "UNSUPPORTED_EXAM_TRACK");
    assert.equal(fake.calls.some((call) => call.url.includes("api.paystack.co")), false);
  } finally {
    fake.restore();
  }
});

test("checkout initializes the exact supported single-monthly plan in Preview test mode", async () => {
  const fake = installFetch();
  try {
    const res = makeRes();
    await createSubscription(makeReq({ purpose: "premium_single_monthly", examTrack: "JAMB" }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.purpose, "premium_single_monthly");
    assert.equal(res.body.amountKobo, 79000);
    const call = fake.calls.find((item) => item.url.includes("api.paystack.co"));
    assert.ok(call);
    assert.equal(call.options.headers.Authorization, "Bearer sk_test_checkout_harness");
    const payload = JSON.parse(call.options.body);
    assert.equal(payload.amount, 79000);
    assert.equal(payload.metadata.purpose, "premium_single_monthly");
    assert.equal(payload.metadata.examTrack, "JAMB");
  } finally {
    fake.restore();
  }
});

test("legacy planType-only combo checkout remains supported", async () => {
  const fake = installFetch();
  try {
    const res = makeRes();
    await createSubscription(makeReq({ planType: "combo", examTrack: "JUPEB" }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.purpose, "premium_pro_combo");
    assert.equal(res.body.amountKobo, 120900);
  } finally {
    fake.restore();
  }
});
