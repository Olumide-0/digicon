// Paystack (server only). https://paystack.com/docs/api/
// Needs PAYSTACK_SECRET_KEY in .env.local (sk_test_… while testing, sk_live_… when the shop is live).
// Without it, checkout keeps working the old way: orders are saved as "Payment pending".
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// PAYSTACK_API_URL is only for automated tests against a stand-in server; leave it unset.
const API = process.env.PAYSTACK_API_URL || "https://api.paystack.co";
const secret = () => process.env.PAYSTACK_SECRET_KEY?.trim() || null;

export const paystackEnabled = () => Boolean(secret());
export const isTestMode = () => secret()?.startsWith("sk_test_") ?? false;

async function call(path, init = {}) {
  const res = await fetch(API + path, {
    ...init,
    headers: { Authorization: `Bearer ${secret()}`, "Content-Type": "application/json", ...init.headers },
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.status) throw new Error(body.message || `Paystack error ${res.status}`);
  return body.data;
}

// A fresh reference for each payment attempt, e.g. "DGC-0EC60BEF-7F3A2C".
export const newReference = (orderId) => `${orderId}-${randomBytes(3).toString("hex").toUpperCase()}`;

// Starts a payment. amount is in naira; Paystack works in kobo. Returns the page to send the customer to.
export async function initializePayment({ email, amount, reference, callbackUrl, orderId }) {
  const data = await call("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email,
      amount: Math.round(amount * 100),
      currency: "NGN",
      reference,
      callback_url: callbackUrl,
      metadata: { order_id: orderId, cancel_action: callbackUrl.replace(/\/api\/paystack\/callback.*/, `/order/${orderId}?payment=cancelled`) },
    }),
  });
  return data.authorization_url;
}

// Asks Paystack what really happened to a payment. Returns { status, amount (naira), currency, channel, paidAt, reference }.
// status: "success" | "failed" | "abandoned" | "ongoing" | "pending" | …
export async function verifyPayment(reference) {
  const data = await call(`/transaction/verify/${encodeURIComponent(reference)}`);
  return {
    status: data.status,
    amount: data.amount / 100,
    currency: data.currency,
    channel: data.channel,
    paidAt: data.paid_at || data.paidAt || null,
    reference: data.reference,
  };
}

// Webhooks: Paystack signs the raw body with HMAC-SHA512 using the secret key.
export function validWebhookSignature(rawBody, signature) {
  if (!secret() || !signature) return false;
  const expected = Buffer.from(createHmac("sha512", secret()).update(rawBody).digest("hex"));
  const given = Buffer.from(String(signature));
  return expected.length === given.length && timingSafeEqual(expected, given);
}
