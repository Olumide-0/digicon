// Order payments (server only): starting a Paystack payment for an order, and confirming it when
// the customer comes back (or Paystack's webhook arrives). Never trusts the browser: every
// confirmation is checked with Paystack, including the amount and currency.
import { getProducts, takeStockForOrder } from "@/lib/catalog/store";
import { sendOrderPaidEmail, siteUrl } from "@/lib/email";
import { initializePayment, newReference, verifyPayment } from "@/lib/payments/paystack";
import { claimStock, findOrder, findOrderByReference, markOrderPaid, markPaymentFailed, startPaymentAttempt } from "./orders";

// Something in the order that can no longer be bought (deleted, unpublished or not enough stock).
async function unavailableItem(order) {
  const products = await getProducts();
  for (const it of order.items) {
    const p = products.find((x) => x.id === it.id);
    if (!p || (typeof p.stock === "number" && p.stock < it.qty)) return it.name;
  }
  return null;
}

// Sends the customer to Paystack. origin: the address the customer is using (e.g. http://localhost:3000),
// so they come back to the same place, still signed in. Returns { url } or { error }.
export async function startPayment(order, origin) {
  if (order.paymentStatus === "paid") return { error: "This order is already paid." };
  if (order.status === "cancelled") return { error: "This order was cancelled." };
  const missing = await unavailableItem(order);
  if (missing) return { error: `Sorry, ${missing} is no longer available in that quantity. Please contact us or place a new order.` };
  const reference = newReference(order.id);
  await startPaymentAttempt(order.id, reference);
  try {
    const url = await initializePayment({
      email: order.email,
      amount: order.total,
      reference,
      orderId: order.id,
      callbackUrl: `${origin || siteUrl()}/api/paystack/callback`,
    });
    return { url };
  } catch (err) {
    console.error(`[paystack] couldn't start payment for ${order.id}: ${err.message}`);
    return { error: "We couldn't reach the payment service. Please try again in a moment." };
  }
}

// What to do once an order is paid: take its units out of stock (once) and email a receipt.
async function fulfil(order) {
  if (await claimStock(order.id)) await takeStockForOrder(order.items.map((i) => ({ id: i.id, qty: i.qty })), order.id);
  const paid = await findOrder(order.id);
  await sendOrderPaidEmail(paid);
}

// Checks a payment with Paystack and updates the order. Returns { order, outcome } where outcome is
// "paid" | "already_paid" | "failed" | "pending" | "mismatch" | "unknown".
export async function confirmPayment(reference) {
  // References are "<order id>-<6 characters>"; an older attempt can still succeed, so fall back to the id.
  const order = (await findOrderByReference(reference)) ?? (await findOrder(String(reference ?? "").replace(/-[0-9A-F]{6}$/, "")));
  if (!order || !String(reference).startsWith(`${order.id}-`)) return { order: null, outcome: "unknown" };
  if (order.paymentStatus === "paid") return { order, outcome: "already_paid" };

  let tx;
  try {
    tx = await verifyPayment(reference);
  } catch (err) {
    console.error(`[paystack] couldn't verify ${reference}: ${err.message}`);
    return { order, outcome: "pending" };
  }
  if (tx.status === "success") {
    if (tx.currency !== "NGN" || Math.round(tx.amount) !== Math.round(order.total)) {
      console.error(`[paystack] ${reference}: paid ${tx.currency} ${tx.amount} but order ${order.id} is NGN ${order.total} — not marked paid.`);
      return { order, outcome: "mismatch" };
    }
    if (await markOrderPaid(order.id, { channel: tx.channel, paidAt: tx.paidAt })) {
      await fulfil(order);
      return { order: await findOrder(order.id), outcome: "paid" };
    }
    return { order, outcome: "already_paid" };
  }
  if (tx.status === "failed" || tx.status === "reversed") {
    await markPaymentFailed(order.id);
    return { order, outcome: "failed" };
  }
  return { order, outcome: "pending" }; // abandoned / still processing: leave it for a retry
}

// Admin set an order to paid by hand (e.g. bank transfer): take its stock if that hasn't happened.
export async function fulfilManualPayment(orderId) {
  const order = await findOrder(orderId);
  if (order && order.paymentStatus === "paid" && (await claimStock(order.id))) {
    await takeStockForOrder(order.items.map((i) => ({ id: i.id, qty: i.qty })), order.id);
  }
}
