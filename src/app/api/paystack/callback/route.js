import { confirmPayment } from "@/lib/checkout/payments";

// Paystack sends the customer back here after the payment page: /api/paystack/callback?reference=…
// The payment is checked with Paystack (never trusted from the URL), then the customer lands on
// their order page with the result.
export async function GET(request) {
  const url = new URL(request.url);
  const reference = url.searchParams.get("reference") || url.searchParams.get("trxref");
  if (!reference) return Response.redirect(new URL("/account?tab=orders", url), 303);
  const { order, outcome } = await confirmPayment(reference);
  if (!order) return Response.redirect(new URL("/account?tab=orders", url), 303);
  const result = outcome === "already_paid" ? "paid" : outcome;
  return Response.redirect(new URL(`/order/${encodeURIComponent(order.id)}?payment=${result}`, url), 303);
}
