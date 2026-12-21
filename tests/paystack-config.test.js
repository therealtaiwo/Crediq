import test from "node:test";
import assert from "node:assert/strict";
import { getPaystackSecretKey, getPaystackMode } from "../api/_lib/paystackConfig.js";

const original = {
  vercelEnv: process.env.VERCEL_ENV,
  live: process.env.PAYSTACK_SECRET_KEY,
  test: process.env.PAYSTACK_TEST_SECRET_KEY,
};

function restore() {
  for (const [key, value] of [
    ["VERCEL_ENV", original.vercelEnv],
    ["PAYSTACK_SECRET_KEY", original.live],
    ["PAYSTACK_TEST_SECRET_KEY", original.test],
  ]) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

test("Preview selects the test key and never falls back to the live key", () => {
  process.env.VERCEL_ENV = "preview";
  process.env.PAYSTACK_SECRET_KEY = "sk_live_do_not_use";
  process.env.PAYSTACK_TEST_SECRET_KEY = "sk_test_preview";
  try {
    assert.equal(getPaystackSecretKey(), "sk_test_preview");
    assert.equal(getPaystackMode(), "TEST");
    delete process.env.PAYSTACK_TEST_SECRET_KEY;
    assert.equal(getPaystackSecretKey(), "");
    assert.equal(getPaystackMode(), "UNSET");
  } finally { restore(); }
});

test("Production selects only the live key", () => {
  process.env.VERCEL_ENV = "production";
  process.env.PAYSTACK_SECRET_KEY = "sk_live_production";
  process.env.PAYSTACK_TEST_SECRET_KEY = "sk_test_do_not_use";
  try {
    assert.equal(getPaystackSecretKey(), "sk_live_production");
    assert.equal(getPaystackMode(), "LIVE");
  } finally { restore(); }
});

test("Local development preserves the existing secret-key behavior", () => {
  delete process.env.VERCEL_ENV;
  process.env.PAYSTACK_SECRET_KEY = "sk_test_local";
  process.env.PAYSTACK_TEST_SECRET_KEY = "sk_test_preview";
  try {
    assert.equal(getPaystackSecretKey(), "sk_test_local");
    assert.equal(getPaystackMode(), "TEST");
  } finally { restore(); }
});
