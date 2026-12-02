import { confirmPayment } from "@/lib/checkout/payments";
import { validWebhookSignature } from "@/lib/payments/paystack";

// Paystack's server-to-server notice (set this URL in Paystack → Settings → API Keys & Webhooks:
// https://<your-site>/api/paystack/webhook). It confirms payments even if the customer closes the
// tab before coming back. Only requests signed with our secret key are accepted, and the payment is
// still re-checked with Paystack before an order is marked paid.
export async function POST(request) {
  const raw = await request.text();
  if (!validWebhookSignature(raw, request.headers.get("x-paystack-signature"))) {
    return new Response("Invalid signature", { status: 401 });
  }
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (event?.event === "charge.success" && event.data?.reference) {
    await confirmPayment(event.data.reference);
  }
  return new Response("OK"); // Paystack retries anything that isn't a 200
}
