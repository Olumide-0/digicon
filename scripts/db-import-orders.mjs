// Copies .data/orders.json into the database:  npm run db:import-orders
// Read-only on the JSON file (it stays as a backup). Orders already in the database (same id) are
// skipped, so it's safe to run more than once.
import { readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

// Orders saved before today's statuses existed ("awaiting_payment", "paid", "shipped"…).
const STATUSES = ["pending", "processing", "shipping", "delivered", "cancelled"];
const LEGACY = { awaiting_payment: ["pending", "pending"], paid: ["pending", "paid"], processing: ["processing", "paid"], shipped: ["shipping", "paid"], delivered: ["delivered", "paid"] };
function normalize(o) {
  if (STATUSES.includes(o.status) && o.paymentStatus) return o;
  const legacy = LEGACY[o.status];
  return { ...o, status: legacy?.[0] ?? (STATUSES.includes(o.status) ? o.status : "pending"), paymentStatus: o.paymentStatus ?? legacy?.[1] ?? "pending" };
}

let orders;
try {
  orders = JSON.parse(await readFile(path.join(process.cwd(), ".data", "orders.json"), "utf8"));
} catch (err) {
  if (err.code === "ENOENT") {
    console.log("No .data/orders.json — nothing to import.");
    process.exit(0);
  }
  throw err;
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
let added = 0;
let skipped = 0;
try {
  await client.query("BEGIN");
  const users = new Set((await client.query("SELECT id FROM users")).rows.map((r) => r.id));
  for (const raw of orders) {
    const o = normalize(raw);
    const { rowCount } = await client.query(
      `INSERT INTO orders (id, user_id, email, status, payment_status, delivery, subtotal, discount_code, discount_amount, delivery_fee, total,
         courier, tracking_number, expected_delivery, admin_note, created_at, updated_at, shipped_at, delivered_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       ON CONFLICT (id) DO NOTHING`,
      [
        o.id, users.has(o.userId) ? o.userId : null, o.email, o.status, o.paymentStatus, o.delivery ?? {},
        Math.round(o.subtotal ?? 0), o.discountCode ?? null, Math.round(o.discountAmount ?? 0), Math.round(o.deliveryFee ?? 0), Math.round(o.total ?? 0),
        o.courier ?? null, o.trackingNumber ?? null, o.expectedDelivery || null, o.adminNote ?? null,
        o.createdAt, o.updatedAt ?? null, o.shippedAt ?? null, o.deliveredAt ?? null,
      ]
    );
    if (!rowCount) {
      skipped++;
      continue;
    }
    for (const [position, i] of (o.items ?? []).entries()) {
      await client.query(
        `INSERT INTO order_items (order_id, position, product_id, name, spec, color, unit_price, qty, line_total)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [o.id, position, i.id, i.name, i.spec ?? null, i.color ?? null, Math.round(i.unitPrice), i.qty, Math.round(i.lineTotal)]
      );
    }
    added++;
  }
  await client.query("COMMIT");
  console.log(`Imported ${added} order(s); ${skipped} already in the database.`);
} catch (err) {
  await client.query("ROLLBACK");
  console.error("Import failed, nothing was changed:", err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
