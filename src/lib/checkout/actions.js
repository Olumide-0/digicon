"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "../auth/session";
import { findUserById } from "../auth/users";
import { validateDelivery } from "./validate";
import { computeTotals, resolveLines } from "./pricing";
import { getProducts, takeStockForOrder } from "@/lib/catalog/store";
import { claimStock, findOrder, saveOrder } from "./orders";
import { startPayment } from "./payments";
import { paystackEnabled } from "@/lib/payments/paystack";

const field = (formData, name) => String(formData.get(name) ?? "");

// "Pay Now": re-checks everything on the server, prices the cart from the catalogue, saves the order
// (status "pending", payment "pending") and sends the customer to Paystack to pay — or, if Paystack
// isn't set up, straight to the order's page.
export async function placeOrder(_prev, formData) {
  const session = await getSession();
  const user = session && (await findUserById(session.userId));
  if (!user) redirect("/signin?next=/checkout");
  if (user.customerStatus === "inactive") return { errors: { form: "This account has been deactivated, so it can't place orders. Please contact us." } };

  const values = Object.fromEntries(
    ["country", "firstName", "lastName", "phone", "company", "address", "city", "state", "shipping"].map((k) => [k, field(formData, k).trim()])
  );
  const errors = validateDelivery(values);
  if (Object.keys(errors).length) return { errors, values };

  let items = [];
  try {
    items = JSON.parse(field(formData, "items"));
  } catch {
    /* treated as an empty cart below */
  }
  if (!Array.isArray(items) || items.length > 30) items = [];
  const lines = resolveLines(items, await getProducts());
  if (lines.length === 0) return { errors: { form: "Your cart is empty. Add something before paying." }, values };
  const soldOut = lines.find((l) => l.soldOut);
  if (soldOut) return { errors: { form: `${soldOut.name} is out of stock. Please remove it from your cart.` }, values };

  const totals = computeTotals(lines, values.shipping, field(formData, "discountCode"));

  const order = await saveOrder({
    userId: user.id,
    email: user.email,
    status: "pending",
    paymentStatus: "pending",
    items: lines.map(({ id, name, spec, color, unitPrice, qty, lineTotal }) => ({ id, name, spec, color, unitPrice, qty, lineTotal })),
    delivery: values,
    subtotal: totals.subtotal,
    discountCode: totals.discount?.code ?? null,
    discountAmount: totals.discountAmount,
    deliveryFee: totals.delivery,
    total: totals.total,
  });

  // Online payment: units leave stock once Paystack confirms the payment (see payments.js).
  if (paystackEnabled()) {
    const pay = await startPayment(order, await requestOrigin());
    redirect(pay.url ?? `/order/${order.id}?payment=error`);
  }

  // No payment service set up: the order is saved unpaid and its units leave stock straight away.
  if (await claimStock(order.id)) await takeStockForOrder(lines, order.id);
  redirect(`/order/${order.id}`);
}

// "Pay now" / "Try again" on the order page, for an order that isn't paid yet.
export async function payOrderAction(_prev, formData) {
  const session = await getSession();
  const orderId = field(formData, "orderId");
  if (!session) redirect(`/signin?next=/order/${encodeURIComponent(orderId)}`);
  const order = await findOrder(orderId);
  if (!order || order.userId !== session.userId) return { error: "We couldn't find that order." };
  if (!paystackEnabled()) return { error: "Online payment isn't available right now. Please contact us." };
  const pay = await startPayment(order, await requestOrigin());
  if (pay.error) return { error: pay.error };
  redirect(pay.url);
}

// The address the customer is using, so Paystack sends them back to the same place (still signed in).
async function requestOrigin() {
  const h = await headers();
  const host = h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") || /^\d+\.\d+\.\d+\.\d+/.test(host ?? "") ? "http" : "https");
  return host ? `${proto}://${host}` : null;
}
