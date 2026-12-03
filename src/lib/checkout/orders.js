// Order store (server only), backed by PostgreSQL: tables orders and order_items
// (db/migrations/003_orders.sql). Returns the same plain objects as before:
//   { id, createdAt, userId, email, status, paymentStatus, items: [{ id, name, spec, color, unitPrice,
//     qty, lineTotal }], delivery, subtotal, discountCode, discountAmount, deliveryFee, total,
//     courier?, trackingNumber?, expectedDelivery? ("YYYY-MM-DD"), adminNote?, updatedAt?,
//     shippedAt?, deliveredAt?, paymentReference?, paymentChannel?, paidAt?, stockTaken }
import { randomBytes } from "node:crypto";
import { query, transaction } from "@/lib/db";
import { normalizeOrder } from "./orderStatus";

const iso = (d) => (d instanceof Date ? d.toISOString() : undefined);

// JS field -> column, for fields an admin can change with updateOrders().
const COLUMNS = {
  status: "status",
  paymentStatus: "payment_status",
  courier: "courier",
  trackingNumber: "tracking_number",
  expectedDelivery: "expected_delivery",
  adminNote: "admin_note",
  shippedAt: "shipped_at",
  deliveredAt: "delivered_at",
};

const SELECT = `SELECT o.*, to_char(o.expected_delivery, 'YYYY-MM-DD') AS expected,
  COALESCE((SELECT json_agg(json_build_object('id', i.product_id, 'name', i.name, 'spec', i.spec, 'color', i.color,
             'unitPrice', i.unit_price, 'qty', i.qty, 'lineTotal', i.line_total) ORDER BY i.position)
            FROM order_items i WHERE i.order_id = o.id), '[]') AS items
  FROM orders o`;

function toOrder(r) {
  const o = {
    id: r.id,
    createdAt: iso(r.created_at),
    userId: r.user_id ?? undefined,
    email: r.email,
    status: r.status,
    paymentStatus: r.payment_status,
    items: r.items.map((i) => Object.fromEntries(Object.entries(i).filter(([, v]) => v !== null))),
    delivery: r.delivery,
    subtotal: r.subtotal,
    discountCode: r.discount_code,
    discountAmount: r.discount_amount,
    deliveryFee: r.delivery_fee,
    total: r.total,
  };
  if (r.courier !== null) o.courier = r.courier;
  if (r.tracking_number !== null) o.trackingNumber = r.tracking_number;
  if (r.expected) o.expectedDelivery = r.expected;
  if (r.admin_note !== null) o.adminNote = r.admin_note;
  if (r.updated_at) o.updatedAt = iso(r.updated_at);
  if (r.shipped_at) o.shippedAt = iso(r.shipped_at);
  if (r.delivered_at) o.deliveredAt = iso(r.delivered_at);
  if (r.payment_reference) o.paymentReference = r.payment_reference;
  if (r.payment_channel) o.paymentChannel = r.payment_channel;
  if (r.paid_at) o.paidAt = iso(r.paid_at);
  o.stockTaken = r.stock_taken;
  return normalizeOrder(o);
}

// New order from checkout. Returns the saved order.
export async function saveOrder(order) {
  return transaction(async (db) => {
    // Random, short and hard to guess; try again on the (very unlikely) chance it's taken.
    let id;
    for (;;) {
      id = `DGC-${randomBytes(4).toString("hex").toUpperCase()}`;
      const taken = await db.query("SELECT 1 FROM orders WHERE id = $1", [id]);
      if (!taken.rows.length) break;
    }
    // paymentChannel / paidAt / adminNote are only set for orders an admin creates by hand.
    const { rows } = await db.query(
      `INSERT INTO orders (id, user_id, email, status, payment_status, delivery, subtotal, discount_code, discount_amount, delivery_fee, total,
         payment_channel, paid_at, admin_note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING created_at`,
      [id, order.userId ?? null, order.email, order.status ?? "pending", order.paymentStatus ?? "pending", order.delivery,
        order.subtotal, order.discountCode ?? null, order.discountAmount ?? 0, order.deliveryFee ?? 0, order.total,
        order.paymentChannel ?? null, order.paidAt ?? null, order.adminNote ?? null]
    );
    for (const [position, i] of (order.items ?? []).entries()) {
      await db.query(
        `INSERT INTO order_items (order_id, position, product_id, name, spec, color, unit_price, qty, line_total)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [id, position, i.id, i.name, i.spec ?? null, i.color ?? null, i.unitPrice, i.qty, i.lineTotal]
      );
    }
    return { id, createdAt: rows[0].created_at.toISOString(), ...order };
  });
}

export async function findOrder(id) {
  const [row] = await query(`${SELECT} WHERE o.id = $1`, [String(id ?? "")]);
  return row ? toOrder(row) : null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Newest first.
export async function findOrdersByUser(userId) {
  if (!UUID_RE.test(String(userId ?? ""))) return [];
  return (await query(`${SELECT} WHERE o.user_id = $1 ORDER BY o.created_at DESC`, [userId])).map(toOrder);
}

// Every order, newest first (admin).
export async function listOrders() {
  return (await query(`${SELECT} ORDER BY o.created_at DESC`)).map(toOrder);
}

// ── Payments ─────────────────────────────────────────────────────────────────
// The order a Paystack reference belongs to (references look like "DGC-0EC60BEF-7F3A2C").
export async function findOrderByReference(reference) {
  const [row] = await query(`${SELECT} WHERE o.payment_reference = $1`, [String(reference ?? "")]);
  return row ? toOrder(row) : null;
}

// A new payment attempt: remember its reference and show the payment as pending again.
export async function startPaymentAttempt(orderId, reference) {
  await query("UPDATE orders SET payment_reference = $2, payment_status = 'pending', updated_at = now() WHERE id = $1 AND payment_status <> 'paid'", [orderId, reference]);
}

// Marks an order paid online. A paid order that was still "Pending" moves to "Processing" (ready to
// prepare). Only the first call does anything (Paystack's redirect and webhook can both arrive), and
// returns true; later calls return false.
export async function markOrderPaid(orderId, { channel = null, paidAt = null } = {}) {
  const rows = await query(
    `UPDATE orders SET payment_status = 'paid', payment_channel = COALESCE($2, payment_channel), paid_at = COALESCE($3, now()),
       status = CASE WHEN status = 'pending' THEN 'processing' ELSE status END, updated_at = now()
     WHERE id = $1 AND payment_status <> 'paid' RETURNING id`,
    [orderId, channel, paidAt]
  );
  return rows.length > 0;
}

export async function markPaymentFailed(orderId) {
  await query("UPDATE orders SET payment_status = 'failed', updated_at = now() WHERE id = $1 AND payment_status = 'pending'", [orderId]);
}

// Claims the right to take this order's units out of stock. True exactly once per order.
export async function claimStock(orderId) {
  return (await query("UPDATE orders SET stock_taken = true WHERE id = $1 AND NOT stock_taken RETURNING id", [orderId])).length > 0;
}

// Admin: change several orders at once. change(order) returns the fields to update, or null to
// leave that order alone. Returns the ids that changed.
export async function updateOrders(ids, change) {
  const list = (Array.isArray(ids) ? ids : []).map(String);
  if (!list.length) return [];
  return transaction(async (db) => {
    const { rows } = await db.query(`${SELECT} WHERE o.id = ANY($1) ORDER BY o.created_at FOR UPDATE OF o`, [list]);
    const changed = [];
    for (const row of rows) {
      const patch = change(toOrder(row));
      if (!patch) continue;
      const sets = [];
      const values = [row.id];
      for (const [key, value] of Object.entries(patch)) {
        const column = COLUMNS[key];
        if (!column) throw new Error(`updateOrders: unknown field "${key}"`);
        values.push(value === undefined || (key === "expectedDelivery" && !value) ? null : value);
        sets.push(`${column} = $${values.length}`);
      }
      await db.query(`UPDATE orders SET ${[...sets, "updated_at = now()"].join(", ")} WHERE id = $1`, values);
      changed.push(row.id);
    }
    return changed;
  });
}
