// Select Paystack credentials by deployment environment.
// Preview must fail closed: never fall back to a live key when the test key is missing.
export function getPaystackSecretKey() {
  if (process.env.VERCEL_ENV === "preview") {
    return process.env.PAYSTACK_TEST_SECRET_KEY || "";
  }

  if (process.env.VERCEL_ENV === "production") {
    return process.env.PAYSTACK_SECRET_KEY || "";
  }

  // Local development and non-Vercel deployments retain the existing behavior.
  return process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_TEST_SECRET_KEY || "";
}

export function getPaystackMode() {
  const key = getPaystackSecretKey();
  if (key.startsWith("sk_test_")) return "TEST";
  if (key.startsWith("sk_live_")) return "LIVE";
  return "UNSET";
}
