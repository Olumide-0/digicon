"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { adminWith, getAdmin, can } from "@/lib/admin/auth";
import { findUserById } from "@/lib/auth/users";
import { getProducts } from "@/lib/catalog/store";
import { findDiscount } from "@/data/discounts";
import { sendOrderPaidEmail } from "@/lib/email";
import { findOrder, listOrders, saveOrder, updateOrders } from "./orders";
import { fulfilManualPayment } from "./payments";
import { computeTotals, resolveLines } from "./pricing";
import { validateDelivery } from "./validate";
import { ORDER_STATUSES, PAYMENT_STATUSES, canShip } from "./orderStatus";

// Admin → Orders. Status changes need "orders.status"; other details need "orders.edit".
const NOPE = { error: "You don't have permission to do this. Ask a Super Admin." };
const refresh = () => {
  revalidatePath("/admin", "layout");
  revalidatePath("/account");
  revalidatePath("/order/[id]", "page");
};
const ids = (list) => [...new Set(Array.isArray(list) ? list.filter((x) => typeof x === "string") : [])];
const text = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const stamp = (status) => (status === "shipping" ? { shippedAt: new Date().toISOString() } : status === "delivered" ? { deliveredAt: new Date().toISOString() } : {});

// ── Create New Order (phone, WhatsApp and in-store sales) ────────────────────
const PAY_METHODS = ["cash", "bank_transfer", "pos", "other"];
const SOURCES = { phone: "Phone order", whatsapp: "WhatsApp order", store: "In-store sale", other: "Order recorded by admin" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const letters = (s) => (s.match(/\p{L}/gu) ?? []).length;

// input: { customerId?, customer: { firstName, lastName, phone, email }, items: [{ id, color, qty }],
//   shipping: "pickup" | "delivery", address: { country, company, address, city, state }, discountCode,
//   paid, paymentMethod, source, note }.  Returns { id } or { error } / { errors }.
// Prices always come from the catalogue, never from the browser. A paid order's units leave stock now;
// an unpaid one keeps them until it is paid (online by the customer, or by hand in Update Order).
export async function createOrderAction(input) {
  const admin = await adminWith("orders.process");
  if (!admin) return NOPE;
  const errors = {};

  // Customer: an existing account, or a walk-in with just a name and phone.
  let user = null;
  let c = {};
  if (input?.customerId) {
    user = await findUserById(String(input.customerId));
    if (!user) return { error: "That customer account no longer exists. Choose the customer again." };
    c = { firstName: user.firstName, lastName: user.lastName, phone: user.phone || "", email: user.email };
    if (user.customerStatus === "inactive") return { error: `${user.firstName}'s account is deactivated, so it can't be given an order.` };
  } else {
    const raw = input?.customer ?? {};
    c = { firstName: text(raw.firstName, 60), lastName: text(raw.lastName, 60), phone: text(raw.phone, 20), email: text(raw.email, 254).toLowerCase() };
    if (letters(c.firstName) < 2) errors.firstName = "Enter the customer's first name";
    if (letters(c.lastName) < 2) errors.lastName = "Enter the customer's last name";
    const digits = c.phone.replace(/\D/g, "");
    if (!/^\+?[0-9\s-]+$/.test(c.phone) || digits.length < 10 || digits.length > 15) errors.phone = "Enter a valid phone number, like 0815 445 2310";
    if (c.email && !EMAIL_RE.test(c.email)) errors.email = "That email address doesn't look right";
  }

  // Items, priced from the catalogue.
  const products = await getProducts();
  const merged = new Map();
  for (const it of Array.isArray(input?.items) ? input.items.slice(0, 40) : []) {
    const key = `${it?.id}|${it?.color ?? ""}`;
    merged.set(key, { id: String(it?.id ?? ""), color: String(it?.color ?? ""), qty: (merged.get(key)?.qty ?? 0) + Math.max(0, Math.floor(Number(it?.qty)) || 0) });
  }
  const lines = [];
  for (const it of merged.values()) {
    const product = products.find((p) => p.id === it.id);
    if (!product) return { error: "One of the products is no longer in the shop. Remove it and try again." };
    if (it.qty < 1) continue;
    if (typeof product.stock === "number" && it.qty > product.stock) {
      return { error: product.stock === 0 ? `${product.name} is out of stock.` : `Only ${product.stock} of ${product.name} in stock.` };
    }
    const [base] = resolveLines([{ id: it.id, color: it.color, qty: 1 }], products);
    lines.push({ ...base, qty: it.qty, lineTotal: base.unitPrice * it.qty });
  }
  if (!lines.length) errors.items = "Add at least one product";

  // Delivery.
  const shipping = input?.shipping === "delivery" ? "delivery" : "pickup";
  const a = input?.address ?? {};
  const where = { country: text(a.country, 60) || "Nigeria", company: text(a.company, 100), address: text(a.address, 200), city: text(a.city, 80), state: text(a.state, 80) };
  if (shipping === "delivery") {
    const e = validateDelivery({ ...where, ...c, shipping });
    for (const k of ["country", "address", "city", "state"]) if (e[k]) errors[k] = e[k];
  } else {
    // Collected in store: the store's own address stands in for the delivery address.
    Object.assign(where, { address: where.address || "Collected in store", city: where.city || "Ikeja", state: where.state || "Lagos" });
  }

  const code = text(input?.discountCode, 40);
  if (code && !findDiscount(code)) errors.discountCode = "That discount code isn't valid";
  const paid = Boolean(input?.paid);
  if (paid && !PAY_METHODS.includes(input?.paymentMethod)) errors.paymentMethod = "Choose how the customer paid";

  if (Object.keys(errors).length) return { errors };

  const totals = computeTotals(lines, shipping, code);
  const source = SOURCES[input?.source] ?? SOURCES.other;
  const note = text(input?.note, 300);
  const order = await saveOrder({
    userId: user?.id,
    email: c.email || "",
    status: paid ? "processing" : "pending",
    paymentStatus: paid ? "paid" : "pending",
    paymentChannel: paid ? input.paymentMethod : null,
    paidAt: paid ? new Date().toISOString() : null,
    items: lines.map(({ id, name, spec, color, unitPrice, qty, lineTotal }) => ({ id, name, spec, color, unitPrice, qty, lineTotal })),
    delivery: { ...where, firstName: c.firstName, lastName: c.lastName, phone: c.phone, shipping },
    subtotal: totals.subtotal,
    discountCode: totals.discount?.code ?? null,
    discountAmount: totals.discountAmount,
    deliveryFee: totals.delivery,
    total: totals.total,
    adminNote: `${source}${note ? `: ${note}` : ""} · created by ${admin.firstName} ${admin.lastName}`.trim().slice(0, 500),
  });

  if (paid) {
    await fulfilManualPayment(order.id); // takes the units out of stock, once
    if (order.email) after(async () => sendOrderPaidEmail(await findOrder(order.id)));
  }
  refresh();
  return { id: order.id };
}

// "Start Shipment" / "Start New Shipment": pending or processing orders → Shipping.
export async function startShipmentAction(orderIds, details) {
  if (!(await adminWith("orders.status"))) return NOPE;
  const list = ids(orderIds);
  if (!list.length) return { error: "Tick at least one order to ship." };
  const courier = text(details?.carrier ?? details?.courier, 60);
  const tracking = text(details?.tracking, 60);
  // Expected delivery date (YYYY-MM-DD), today or later.
  const deliveryDate = String(details?.deliveryDate ?? "");
  if (deliveryDate && (!/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate) || deliveryDate < new Date(Date.now() - 864e5).toISOString().slice(0, 10)))
    return { error: "Choose a delivery date from today onwards." };
  const skipped = [];
  const changed = await updateOrders(list, (o) => {
    if (!canShip(o)) {
      skipped.push(o.id);
      return null;
    }
    return { status: "shipping", ...stamp("shipping"), ...(courier && { courier }), ...(tracking && { trackingNumber: tracking }), ...(deliveryDate && { expectedDelivery: deliveryDate }) };
  });
  refresh();
  if (!changed.length) return { error: "None of those orders can be shipped (they're already shipping, delivered or cancelled)." };
  return { message: `${changed.length} ${changed.length === 1 ? "order is" : "orders are"} now shipping${skipped.length ? ` · ${skipped.length} skipped` : ""}.` };
}

// "Bulk Update Status".
export async function bulkUpdateStatusAction(orderIds, status) {
  if (!(await adminWith("orders.status"))) return NOPE;
  if (!ORDER_STATUSES[status]) return { error: "Choose a status." };
  const list = ids(orderIds);
  if (!list.length) return { error: "Tick at least one order." };
  const changed = await updateOrders(list, (o) => (o.status === status ? null : { status, ...stamp(status) }));
  refresh();
  return { message: `${changed.length} ${changed.length === 1 ? "order" : "orders"} set to ${ORDER_STATUSES[status].label}.` };
}

// "Update Order": status, payment, courier/tracking and an internal note.
export async function updateOrderAction(orderId, input) {
  const admin = await getAdmin();
  if (!admin || (!can(admin, "orders.status") && !can(admin, "orders.edit"))) return NOPE;
  const order = (await listOrders()).find((o) => o.id === orderId);
  if (!order) return { error: "That order no longer exists." };

  const patch = {};
  if (input?.status && input.status !== order.status) {
    if (!can(admin, "orders.status")) return { error: "You can't change order status." };
    if (!ORDER_STATUSES[input.status]) return { error: "Choose a status." };
    Object.assign(patch, { status: input.status }, stamp(input.status));
  }
  const details = { paymentStatus: input?.paymentStatus, courier: text(input?.courier, 60), trackingNumber: text(input?.tracking, 60), adminNote: text(input?.note, 500) };
  const detailsChanged =
    (details.paymentStatus && details.paymentStatus !== order.paymentStatus) ||
    details.courier !== (order.courier ?? "") ||
    details.trackingNumber !== (order.trackingNumber ?? "") ||
    details.adminNote !== (order.adminNote ?? "");
  if (detailsChanged) {
    if (!can(admin, "orders.edit")) return { error: "You can't change order details." };
    if (details.paymentStatus && !PAYMENT_STATUSES[details.paymentStatus]) return { error: "Choose a payment status." };
    Object.assign(patch, details.paymentStatus ? { paymentStatus: details.paymentStatus } : {}, { courier: details.courier, trackingNumber: details.trackingNumber, adminNote: details.adminNote });
  }
  if (!Object.keys(patch).length) return { message: "Nothing changed." };
  await updateOrders([orderId], () => patch);
  // Marked paid by hand (e.g. a bank transfer): its units now leave stock, once.
  if (patch.paymentStatus === "paid") await fulfilManualPayment(orderId);
  refresh();
  return { message: `Order #${orderId} updated.` };
}
