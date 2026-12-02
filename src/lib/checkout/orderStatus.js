// Order, payment and shipping status (shared by server and browser code).
//
// order.status:        pending → processing → shipping → delivered   (or cancelled)
// order.paymentStatus: pending | paid | failed | refunded
// Shipping status is worked out from the order status and the delivery method.

export const ORDER_STATUSES = {
  pending: { label: "Pending", tone: "text-red-600", customer: "Pending" },
  processing: { label: "Processing", tone: "text-purple-600", customer: "Processing" },
  shipping: { label: "Shipping", tone: "text-brand", customer: "On its way" },
  delivered: { label: "Delivered", tone: "text-green-600", customer: "Delivered" },
  cancelled: { label: "Cancelled", tone: "text-neutral-500", customer: "Cancelled" },
};
export const PAYMENT_STATUSES = {
  pending: "Pending",
  paid: "Approved",
  failed: "Failed",
  refunded: "Refunded",
};

// Only orders that haven't left yet can start a shipment.
export const canShip = (o) => o.status === "pending" || o.status === "processing";

export function shippingLabel(o) {
  const pickup = o.delivery?.shipping === "pickup";
  switch (o.status) {
    case "shipping":
      return "In Transit";
    case "delivered":
      return pickup ? "Picked Up" : "Delivered";
    case "cancelled":
      return "Cancelled";
    default:
      return pickup ? "Awaiting Pickup" : "To be Shipped";
  }
}

// Orders saved before these statuses existed ("awaiting_payment", "paid", "shipped").
export function normalizeOrder(o) {
  if (ORDER_STATUSES[o.status] && o.paymentStatus) return o;
  const legacy = {
    awaiting_payment: ["pending", "pending"],
    paid: ["pending", "paid"],
    processing: ["processing", "paid"],
    shipped: ["shipping", "paid"],
    delivered: ["delivered", "paid"],
  }[o.status];
  return {
    ...o,
    status: legacy?.[0] ?? (ORDER_STATUSES[o.status] ? o.status : "pending"),
    paymentStatus: o.paymentStatus ?? legacy?.[1] ?? "pending",
  };
}

// "Carrier" choices in Start New Shipment.
export const CARRIERS = ["GIG Logistics", "DHL", "UPS", "FedEx", "Gokada", "Kwik Delivery", "Own rider"];
