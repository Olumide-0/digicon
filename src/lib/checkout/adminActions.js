"use server";

import { revalidatePath } from "next/cache";
import { adminWith, getAdmin, can } from "@/lib/admin/auth";
import { listOrders, updateOrders } from "./orders";
import { fulfilManualPayment } from "./payments";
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
